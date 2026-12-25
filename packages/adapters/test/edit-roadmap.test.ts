import { tmpdir } from "node:os";
import {
  addObjective, completeWithProof, editObjective, getHistory, getRoadmap, getThisWeek, menuProblems, offerableObjectives, removeObjective,
  reorderObjectives, restoreObjective, startTrack, swapObjective, type MilestoneId, type Objective, type ObjectiveDetails, type ObjectivePlace, type ProofDependencies,
  type TrackDependencies,
} from "@one-thing/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  FakeClock, listArchive, MilestoneIdText, ObjectiveIdText, OwnerIdText, randomIds, seedRoadmap, TimeZoneText,
} from "../src/index.ts";
import { LocalProofStorage, SqliteRepository } from "../src/local.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const id = (text: string) => ObjectiveIdText.parse(text);
const stageId = (text: string) => MilestoneIdText.parse(text);
const setupStage = stageId("become-releasable");

let clock: FakeClock;
let deps: ProofDependencies & TrackDependencies;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z"); // Tuesday of W01, the first of four weeks in January
  deps = {
    repository, clock, listArchive, ids: randomIds, timeZone: TimeZoneText.parse("America/New_York"),
    storage: new LocalProofStorage(tmpdir()), // these tests store no files
  };
});

type StagePlace = Extract<ObjectivePlace, { type: "stage" }>;
const inStage = (changes: Partial<StagePlace> = {}): StagePlace => ({
  type: "stage", milestoneId: setupStage, kind: "release_setup", optional: false, prerequisites: [], ...changes,
});
const details = (changes: Partial<ObjectiveDetails> = {}): ObjectiveDetails => ({
  title: "Print stickers", size: "normal", acceptedProofs: ["note"], place: inStage(), ...changes,
});
/** What the form would send for an objective nobody changed. */
const same = ({ title, size, acceptedProofs, milestoneId, kind, optional, prerequisites }: Objective): ObjectiveDetails => ({
  title, size, acceptedProofs,
  place: milestoneId === null ? { type: "any_week" } : { type: "stage", milestoneId, kind, optional, prerequisites },
});

const read = () => deps.repository.read(owner);
const find = async (text: string): Promise<Objective> => {
  const found = (await read()).objectives.find((each) => each.id === text);
  if (found === undefined) throw new Error(`No objective ${text}`);
  return found;
};
const add = async (changes: Partial<ObjectiveDetails> = {}) => must(await addObjective(deps, owner, details(changes)));
const edit = (text: string, changes: ObjectiveDetails) => editObjective(deps, owner, id(text), changes);
const remove = (text: string) => removeObjective(deps, owner, id(text));
const restore = (text: string) => restoreObjective(deps, owner, id(text));
const stepsOf = async (stage: MilestoneId): Promise<string[]> => {
  const { stages } = await getRoadmap(deps, owner);
  return stages.find((each) => each.milestone.id === stage)?.steps.map((each) => each.objective.id) ?? [];
};
const look = async () => must(await getThisWeek(deps, owner));
const menu = async (): Promise<string[]> => (await look()).menu.map((each) => each.objective.id);
/** The menu's problems, judged the way the app judges a swap. */
const problems = async () => {
  const { objectives, tracks } = await read();
  const { menu: entries, standing } = await look();
  return menuProblems(entries.map((each) => each.objective), standing.mode, offerableObjectives(objectives, tracks));
};
const setMenu = async (...items: string[]) => {
  const { week } = await look();
  await deps.repository.save(owner, (await read()).version, { weeks: [{ ...week, menu: items.map(id) }] });
};
/** Without a completion, as when finishing a track's step finishes a step of the roadmap too. */
const markDone = async (text: string) => {
  const done: Objective = { ...(await find(text)), progress: "done" };
  await deps.repository.save(owner, (await read()).version, { objectives: [done] });
};
const complete = async (text: string) =>
  must(await completeWithProof(deps, owner, { objectiveId: id(text), note: "", proofs: [{ type: "note", text: "Done" }] }));
/** Lets a note prove it, because these tests store no files. */
const acceptNotes = async (text: string) => must(await edit(text, { ...same(await find(text)), acceptedProofs: ["note"] }));

describe("adding", () => {
  test("puts a step at the end of its stage", async () => {
    const added = await add({ title: "  Print   stickers ", size: "tiny", place: inStage({ optional: true, prerequisites: [id("text-logo"), id("text-logo")] }) });
    expect((await stepsOf(setupStage)).at(-1)).toBe(added);
    expect(await find(added)).toMatchObject({
      title: "Print stickers", size: "tiny", kind: "release_setup", countsAsAbleton: false, progress: "to_do", optional: true,
      acceptedProofs: ["note"], milestoneId: setupStage, prerequisites: ["text-logo"], trackId: null, trackStep: null,
    });
  });

  test("an objective for any week is repeatable Ableton work", async () => {
    const added = await add({ acceptedProofs: ["audio"], place: { type: "any_week" } });
    expect((await getRoadmap(deps, owner)).anyWeek.at(-1)?.id).toBe(added);
    expect(await find(added)).toMatchObject({ kind: "ableton", countsAsAbleton: true, progress: "repeatable", milestoneId: null });
  });

  test("publishing always takes a link", async () => {
    const added = await add({ acceptedProofs: ["audio"], place: inStage({ kind: "publish" }) });
    expect(await find(added)).toMatchObject({ kind: "publish", acceptedProofs: ["link"], countsAsAbleton: false });
  });

  test("reopens a stage that was done", async () => {
    const { objectives } = await read();
    const stage = stageId("publish-on-soundcloud");
    const done = objectives.filter((each) => each.milestoneId === stage).map((each): Objective => ({ ...each, progress: "done" }));
    await deps.repository.save(owner, (await read()).version, { objectives: done });
    expect((await getRoadmap(deps, owner)).stages[0]?.status).toBe("done");
    await add({ place: inStage({ milestoneId: stage }) });
    expect((await getRoadmap(deps, owner)).stages[0]?.status).toBe("current");
  });

  test("refuses an empty title, an unknown stage, and waiting for something that isn't a step", async () => {
    const before = await read();
    const refusal = (changes: Partial<ObjectiveDetails>) => addObjective(deps, owner, details(changes));
    expect(await refusal({ title: " " })).toMatchObject({ error: { code: "title_required" } });
    expect(await refusal({ title: "a".repeat(201) })).toMatchObject({ error: { code: "title_too_long" } });
    expect(await refusal({ place: inStage({ milestoneId: stageId("nowhere") }) })).toMatchObject({ error: { code: "stage_unknown" } });
    for (const prerequisite of ["nothing", "new-idea"]) {
      expect(await refusal({ place: inStage({ prerequisites: [id(prerequisite)] }) })).toMatchObject({ error: { code: "objective_unknown" } });
    }
    expect(await read()).toEqual(before);
  });
});

describe("editing", () => {
  test("saving without a change changes nothing about it", async () => {
    await look();
    const { objectives, weeks } = await read();
    for (const each of objectives.filter((one) => one.progress !== "done")) must(await editObjective(deps, owner, each.id, same(each)));
    expect(await read()).toMatchObject({ objectives, weeks });
  });

  test("changes everything the form shows, and moves it to the end of another stage", async () => {
    const stage = stageId("collect-earnings");
    must(await edit("search-name", details({ size: "tiny", place: inStage({ milestoneId: stage, kind: "ableton" }) })));
    expect((await stepsOf(stage)).at(-1)).toBe("search-name");
    expect(await stepsOf(setupStage)).not.toContain("search-name");
    expect(await find("search-name")).toMatchObject({ title: "Print stickers", size: "tiny", kind: "ableton", countsAsAbleton: true });
  });

  test("a step of the roadmap keeps its link to a track's step only while it is the same kind of work", async () => {
    const before = await find("short-original");
    must(await edit("short-original", { ...same(before), title: "Finish a loop" }));
    expect((await find("short-original")).trackStep).toBe("arrange");
    must(await edit("short-original", details({ place: inStage({ milestoneId: stageId("publish-on-soundcloud") }) })));
    expect((await find("short-original")).trackStep).toBeNull();
  });

  test("refuses what is done, and the steps of a track", async () => {
    expect(await edit("artist-name", details())).toMatchObject({ error: { code: "objective_done" } });
    expect(await edit("nothing", details())).toMatchObject({ error: { code: "objective_unknown" } });
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "original", from: "mix" }));
    const step = (await read()).objectives.find((each) => each.trackId !== null);
    expect(await edit(step?.id ?? "", details())).toMatchObject({ error: { code: "objective_unknown" } });
    expect(await remove(step?.id ?? "")).toMatchObject({ error: { code: "objective_unknown" } });
  });

  test("refuses objectives that would wait for each other, however long the way round", async () => {
    // make-profile-images waits for pick-colors, which waits for save-covers.
    for (const prerequisite of ["save-covers", "pick-colors", "make-profile-images"]) {
      const place = inStage({ prerequisites: [id(prerequisite)] });
      expect(await edit("save-covers", details({ place }))).toMatchObject({ error: { code: "waits_in_circle" } });
    }
    expect(await edit("save-covers", details({ place: inStage({ prerequisites: [id("search-name")] }) }))).toMatchObject({ ok: true });
  });

  test("something done holds nothing up, so it can't make a circle", async () => {
    // It was finished while save-covers, which it waited for, was off the roadmap.
    await markDone("pick-colors");
    must(await edit("save-covers", details({ place: inStage({ prerequisites: [id("pick-colors")] }) })));
    expect((await find("save-covers")).prerequisites).toEqual(["pick-colors"]);
  });

  test("leaves the menu alone if it broke a rule already", async () => {
    await setMenu("new-idea", "bounce-old-project", "one-patch"); // no setup task
    must(await edit("new-idea", { ...same(await find("new-idea")), title: "Start a 16-bar idea" }));
    expect(await menu()).toEqual(["new-idea", "bounce-old-project", "one-patch"]);
  });

  test("gives its place on the menu to something else once it has to wait", async () => {
    expect(await menu()).toContain("check-spotify-names");
    must(await edit("check-spotify-names", details({ place: inStage({ prerequisites: [id("search-name")] }) })));
    expect(await menu()).toEqual(["new-idea", "short-original", "bounce-old-project", "search-name"]);
    expect(await problems()).toEqual([]);
  });

  test("gives its place to something else once it no longer fits, and stays if it does", async () => {
    must(await edit("bounce-old-project", { ...same(await find("bounce-old-project")), title: "Open two old projects" }));
    expect(await menu()).toContain("bounce-old-project");
    // It was the only tiny one.
    must(await edit("bounce-old-project", { ...same(await find("bounce-old-project")), size: "normal" }));
    expect(await menu()).toEqual(["new-idea", "short-original", "one-patch", "check-spotify-names"]);
    expect(await problems()).toEqual([]);
  });
});

describe("removing", () => {
  test("takes it off the roadmap, frees what waited for it, and puts it back where it was", async () => {
    const before = await stepsOf(setupStage);
    must(await remove("save-covers"));
    expect(await stepsOf(setupStage)).toEqual(before.filter((each) => each !== "save-covers"));
    const { stages, removed } = await getRoadmap(deps, owner);
    expect(removed.map((each) => each.id)).toEqual(["save-covers"]);
    const waiting = () => stages.flatMap((each) => each.steps).find((each) => each.objective.id === "pick-colors");
    expect(waiting()?.waitsFor).toEqual([]);

    must(await restore("save-covers"));
    expect(await stepsOf(setupStage)).toEqual(before);
    expect((await read()).removed).toEqual([]);
    expect((await find("pick-colors")).prerequisites).toEqual(["save-covers"]);
  });

  test("fills its place on this week's menu with the same kind of work", async () => {
    expect(await menu()).toEqual(["new-idea", "short-original", "bounce-old-project", "check-spotify-names"]);
    for (const [gone, instead] of [["check-spotify-names", "search-name"], ["bounce-old-project", "one-patch"], ["new-idea", "arrangement-sketch"]] as const) {
      must(await remove(gone));
      expect(await menu()).toContain(instead);
      expect(await menu()).not.toContain(gone);
      expect(await problems()).toEqual([]);
    }
  });

  test("brings in two when it was the menu's only tiny objective and its only setup task", async () => {
    must(await remove("texture-photos")); // the other tiny setup task
    await setMenu("new-idea", "arrangement-sketch", "text-logo");
    expect(await problems()).toEqual([]);
    must(await remove("text-logo"));
    expect(await menu()).toHaveLength(4);
    expect(await problems()).toEqual([]);
  });

  test("makes room for two on a full menu, but not by taking off the track's step or anything completed", async () => {
    must(await remove("texture-photos")); // the other tiny setup task
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "remix", from: "arrange" }));
    const step = (await read()).objectives.find((each) => each.trackId !== null)?.id ?? "";
    await acceptNotes("arrangement-sketch");
    await setMenu("new-idea", "short-original", "text-logo", "arrangement-sketch", step);
    await complete("arrangement-sketch");
    must(await remove("text-logo"));
    expect(await menu()).toHaveLength(5);
    expect(await menu()).toEqual(expect.arrayContaining([step, "new-idea", "arrangement-sketch"]));
    expect(await menu()).not.toContain("short-original");
    expect(await problems()).toEqual([]);
  });

  test("makes room without taking off a roadmap step that a track finished", async () => {
    must(await remove("texture-photos"));
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "remix", from: "arrange" }));
    const step = (await read()).objectives.find((each) => each.trackId !== null)?.id ?? "";
    await setMenu("new-idea", "arrangement-sketch", "text-logo", "short-original", step);
    await markDone("short-original"); // done, with no completion of its own
    must(await remove("text-logo"));
    expect(await menu()).toHaveLength(5);
    expect(await menu()).toEqual(expect.arrayContaining([step, "new-idea", "short-original"]));
    expect(await menu()).not.toContain("arrangement-sketch");
    expect(await problems()).toEqual([]);
  });

  test("prefers something this week hasn't offered yet", async () => {
    must(await swapObjective(deps, owner, { replaced: id("check-spotify-names"), replacement: id("search-name") }));
    must(await remove("search-name"));
    expect(await menu()).toContain("claim-handles"); // and not check-spotify-names again
  });

  test("prefers the same kind of work, even from a later stage", async () => {
    must(await swapObjective(deps, owner, { replaced: id("short-original"), replacement: id("search-name") }));
    must(await remove("search-name"));
    expect(await menu()).toEqual(["new-idea", "claim-handles", "bounce-old-project", "check-spotify-names"]);
  });

  test("prefers an earlier stage, even for something added to it later", async () => {
    const later = await add({ place: inStage({ milestoneId: stageId("release-an-original") }) });
    const sooner = await add();
    for (const each of (await read()).objectives) {
      const isOther = each.kind === "release_setup" && ![later, sooner, "check-spotify-names"].includes(each.id);
      if (isOther && each.progress !== "done") await markDone(each.id);
    }
    await setMenu("new-idea", "bounce-old-project", "check-spotify-names");
    must(await remove("check-spotify-names"));
    expect(await menu()).toEqual(["new-idea", "bounce-old-project", sooner]);
  });

  test("doesn't bring in a step that the current track will finish", async () => {
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "original", from: "arrange" }));
    clock.set("2027-01-12T15:00:00Z"); // a week that hasn't offered it yet
    await setMenu("new-idea", "bounce-old-project", "check-spotify-names");
    must(await remove("new-idea"));
    const now = await menu();
    expect(now).toHaveLength(3);
    expect(now).not.toContain("short-original");
  });

  test("counts what comes in as offered, so later menus rotate", async () => {
    must(await remove("new-idea"));
    expect((await look()).week.offered).toContain("arrangement-sketch");
    clock.set("2027-01-12T15:00:00Z");
    expect(await menu()).not.toContain("arrangement-sketch");
  });

  test("shares no place with something added while it was gone", async () => {
    const first = await add({ title: "First" });
    must(await remove(first));
    const second = await add({ title: "Second" });
    must(await restore(first));
    expect((await find(first)).position).not.toBe((await find(second)).position);
    expect((await stepsOf(setupStage)).slice(-2)).toEqual([first, second]);
  });

  test("something put back that the menu was waiting for takes the waiting one off", async () => {
    must(await remove("save-covers"));
    must(await remove("check-spotify-names"));
    await setMenu("new-idea", "bounce-old-project", "pick-colors");
    must(await restore("save-covers"));
    expect(await menu()).not.toContain("pick-colors");
    expect(await problems()).toEqual([]);
  });

  test("something put back that two on a full menu wait for takes nothing else off", async () => {
    must(await remove("texture-photos"));
    const waiting = await find("text-logo");
    must(await edit("text-logo", { ...same(waiting), place: inStage({ prerequisites: [id("short-original")] }) }));
    must(await remove("short-original"));
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "remix", from: "arrange" }));
    const step = (await read()).objectives.find((each) => each.trackId !== null)?.id ?? "";
    await acceptNotes("arrangement-sketch");
    await setMenu("new-idea", "arrangement-sketch", "text-logo", "publish-short-original", step);
    await complete("arrangement-sketch");
    must(await restore("short-original"));
    expect(await menu()).toHaveLength(5);
    expect(await menu()).toEqual(expect.arrayContaining(["new-idea", "arrangement-sketch", step]));
    expect(await problems()).toEqual([]);
  });

  test("a step that a track finished stays on the menu when another is removed", async () => {
    await look();
    await markDone("short-original");
    must(await remove("new-idea"));
    expect(await menu()).toEqual(["arrangement-sketch", "short-original", "bounce-old-project", "check-spotify-names"]);
  });

  test("something completed this week stays on the menu and in history", async () => {
    await look();
    await acceptNotes("new-idea");
    await complete("new-idea");
    must(await remove("new-idea"));
    expect((await look()).menu[0]).toMatchObject({ title: "Start a new 8-bar idea", completed: true });
    expect((await look()).week.status).toBe("won");
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "original", from: "mix" }));
    expect(await menu()).toContain("new-idea");
    clock.set("2027-01-12T15:00:00Z");
    expect(await menu()).not.toContain("new-idea");
    expect(must(await getHistory(deps, owner))[0]?.completions[0]?.completion.title).toBe("Start a new 8-bar idea");
  });

  test("refuses what is done, and doing it twice comes to the same", async () => {
    expect(await remove("artist-name")).toMatchObject({ error: { code: "objective_done" } });
    expect(await remove("nothing")).toMatchObject({ error: { code: "objective_unknown" } });
    expect(await restore("nothing")).toMatchObject({ error: { code: "objective_unknown" } });
    for (const change of [remove, remove, restore, restore]) must(await change("search-name"));
    expect((await find("search-name")).title).toContain("Search the name");
  });

  test("putting it back never makes two wait for each other", async () => {
    must(await remove("pick-colors")); // waits for save-covers
    must(await edit("save-covers", details({ place: inStage({ prerequisites: [id("make-profile-images")] }) }))); // which waited for pick-colors
    must(await restore("pick-colors"));
    expect((await find("pick-colors")).prerequisites).toEqual([]);
  });

  test("always leaves enough for a menu, even after everything else is gone", async () => {
    await look();
    const kept: string[] = [];
    for (const each of (await read()).objectives.filter((one) => one.progress !== "done")) {
      const result = await removeObjective(deps, owner, each.id);
      if (result.ok) continue;
      expect(result.error.code).toBe("needed_for_menus");
      kept.push(each.id);
    }
    expect(kept).toHaveLength(3);
    expect(await problems()).toEqual([]);
    for (const day of ["2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02"]) {
      clock.set(`${day}T15:00:00Z`);
      expect((await menu()).toSorted()).toEqual(kept.toSorted()); // the third and fourth are Ableton-only
      expect(await problems()).toEqual([]);
    }
  });

  test("allows any change when there is already too little", async () => {
    await look();
    const { objectives, version } = await read();
    const always = objectives.filter((each) => each.progress === "repeatable");
    await deps.repository.save(owner, version, { removed: always.slice(2) });
    expect(await remove("new-idea")).toMatchObject({ ok: true });
  });

  test("an edit can't leave too little either", async () => {
    const { objectives } = await read();
    const tiny = objectives.filter((each) => each.progress === "repeatable" && each.size === "tiny");
    const results = [];
    for (const each of tiny) results.push((await editObjective(deps, owner, each.id, { ...same(each), size: "normal" })).ok);
    expect(results).toEqual([true, true, false]);
  });
});

describe("reordering", () => {
  test("an earlier stage comes first on the menu, even if its objective was added later", async () => {
    const optional = (milestoneId: MilestoneId) => add({ place: inStage({ milestoneId, optional: true }) });
    const later = await optional(stageId("release-an-original"));
    const sooner = await optional(setupStage);
    const { objectives, version } = await read();
    // Nothing else is left to set up, so only the two compete.
    const done = objectives.filter((each) => each.kind === "release_setup" && each.id !== later && each.id !== sooner);
    await deps.repository.save(owner, version, { objectives: done.map((each): Objective => ({ ...each, progress: "done" })) });
    expect(await menu()).toContain(sooner);
    expect(await menu()).not.toContain(later);
  });

  test("puts one stage in the new order, and nothing else moves", async () => {
    const before = (await read()).objectives;
    const order = (await stepsOf(setupStage)).toReversed();
    must(await reorderObjectives(deps, owner, setupStage, order.map(id)));
    expect(await stepsOf(setupStage)).toEqual(order);
    const others = (all: readonly Objective[]) => all.filter((each) => each.milestoneId !== setupStage);
    expect(others((await read()).objectives)).toEqual(others(before));
  });

  test("decides what the next menu offers first", async () => {
    const order = await stepsOf(setupStage);
    must(await reorderObjectives(deps, owner, setupStage, ["claim-handles", ...order.filter((each) => each !== "claim-handles")].map(id)));
    expect(await menu()).toContain("claim-handles");
  });

  test("reorders the ones for any week, without the steps of a track", async () => {
    must(await startTrack(deps, owner, { title: "Loop 3", kind: "original", from: "mix" }));
    const order = (await getRoadmap(deps, owner)).anyWeek.map((each) => each.id).toReversed();
    must(await reorderObjectives(deps, owner, null, order));
    expect((await getRoadmap(deps, owner)).anyWeek.map((each) => each.id)).toEqual(order);
  });

  test("refuses an order that doesn't match what is there now", async () => {
    const order = (await stepsOf(setupStage)).map(id);
    const refused = { error: { code: "changed_elsewhere" } };
    const [first = id("none")] = order;
    for (const wrong of [order.slice(1), [...order, id("new-idea")], [...order, first], [first, first, ...order.slice(2)], []]) {
      expect(await reorderObjectives(deps, owner, setupStage, wrong)).toMatchObject(refused);
    }
    expect(await reorderObjectives(deps, owner, stageId("nowhere"), [])).toMatchObject({ error: { code: "stage_unknown" } });
    expect(await stepsOf(setupStage)).toEqual(order);
  });
});
