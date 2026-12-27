import {
  completeObjective, getSwapOptions, getThisWeek, ok, renameObjective, swapObjective, updateWeek, type Dependencies, type Proof,
} from "@one-thing/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { CompletionIdText, FakeClock, FileRefText, ObjectiveIdText, OwnerIdText, seedRoadmap, TimeZoneText } from "../src/index.ts";
import { SqliteRepository } from "../src/local.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const id = (text: string) => ObjectiveIdText.parse(text);
const sound: Proof = { type: "audio", waveform: null, file: FileRefText.parse("f1"), originalName: "a.mp3", size: 1 };
const page: Proof = { type: "document", file: FileRefText.parse("f2"), originalName: "a.png", size: 1 };

let clock: FakeClock;
let deps: Dependencies;
let count = 0;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z"); // Tuesday of W01, the first of four weeks in January
  deps = { repository, clock, timeZone: TimeZoneText.parse("America/New_York") };
});

const look = async () => must(await getThisWeek(deps, owner));
const menuIds = async () => (await look()).menu.map((each) => each.objective.id);

async function finish(objectiveId: string, proof: Proof): Promise<void> {
  count += 1;
  const completionId = CompletionIdText.parse(`c${count}`);
  must(
    await updateWeek(deps, owner, (state) => {
      const done = completeObjective({
        week: state.week, currentWeek: state.week.id, mode: state.standing.mode, objectiveId: id(objectiveId),
        objectives: state.objectives, completionId, completedAt: clock.now(), note: null, proofs: [proof],
      });
      if (!done.ok) return done;
      const { week, objective, completion } = done.value;
      return ok({ value: null, changes: { weeks: [week], objectives: [objective], completion } });
    }),
  );
}

describe("this week", () => {
  test("starts the week on the first visit, and shows the same menu on the next", async () => {
    const first = await look();
    expect(first.week).toMatchObject({ status: "open", id: "2027-W01" });
    expect(first.days).toEqual({ monday: "2027-01-04", sunday: "2027-01-10" });
    expect(first.standing).toEqual({ month: "2027-01", required: 2, won: 0, mode: "mixed" });
    expect(await menuIds()).toEqual(["new-idea", "short-original", "bounce-old-project", "check-spotify-names"]);
    clock.set("2027-01-11T04:59:59Z"); // Sunday night in New York
    expect((await look()).menu).toEqual(first.menu);
  });

  test("two visits at the same moment start one week", async () => {
    const [one, two] = await Promise.all([look(), look()]);
    expect(one).toEqual(two);
    expect((await deps.repository.read(owner)).weeks).toHaveLength(1);
  });

  test("marks unvisited weeks as missed, and the next week starts fresh", async () => {
    await look();
    clock.set("2027-01-19T15:00:00Z"); // W03
    const now = await look();
    expect(now.week).toMatchObject({ status: "open", id: "2027-W03" });
    expect(now.year.weeks.slice(0, 4).map((each) => each.status)).toEqual(["missed", "missed", "open", null]);
    expect(now.year.weeks).toHaveLength(52);
  });

  test("doesn't count weeks from before the first use as missed", async () => {
    clock.set("2027-01-19T15:00:00Z");
    expect((await look()).year.weeks.slice(0, 3).map((each) => each.status)).toEqual([null, null, "open"]);
  });

  test("a setup win followed by Ableton work lights an Ableton lamp", async () => {
    await look();
    await finish("check-spotify-names", page);
    expect(await look()).toMatchObject({ week: { status: "won", wonBy: `c${count}` }, standing: { won: 0 } });
    await finish("new-idea", sound);
    expect(await look()).toMatchObject({ week: { status: "won", wonBy: `c${count - 1}` }, standing: { won: 1 } });
  });

  test("offers only Ableton objectives once every week left is needed", async () => {
    await look();
    clock.set("2027-01-19T15:00:00Z");
    const now = await look();
    expect(now.standing).toMatchObject({ mode: "ableton_only", won: 0 });
    expect(now.menu.every((each) => each.objective.countsAsAbleton)).toBe(true);
    await finish("compare-distributors", page); // recorded, but doesn't win
    expect((await look()).week.status).toBe("open");
  });

  test("a completed objective stays on the menu, marked as completed", async () => {
    await look();
    await finish("check-spotify-names", page);
    expect((await look()).menu.map((each) => each.completed)).toEqual([false, false, false, true]);
  });

  test("a completed objective comes with what was added to it, and an open one with nothing", async () => {
    await finish("check-spotify-names", page);
    expect((await look()).menu.map((each) => each.completion?.proofs ?? null)).toEqual([null, null, null, [page]]);
  });

  test("a completed objective keeps its wording on this week's menu when it is renamed", async () => {
    await finish("new-idea", sound);
    must(await renameObjective(deps, owner, id("new-idea"), "Start a 16-bar idea"));
    expect((await look()).menu[0]).toMatchObject({ title: "Start a new 8-bar idea", completed: true });
  });

  test("an objective completed last week isn't marked as completed this week", async () => {
    await finish("new-idea", sound);
    clock.set("2027-01-12T15:00:00Z");
    const [replaced] = await menuIds();
    if (replaced === undefined) throw new Error("expected a menu");
    must(await swapObjective(deps, owner, { replaced: id(replaced), replacement: id("new-idea") }));
    expect((await look()).menu[0]).toMatchObject({ objective: { id: "new-idea" }, completed: false, completion: null });
  });
});

describe("the menu rotates", () => {
  test("offers other objectives the next week, but keeps the next roadmap step until it is done", async () => {
    const first = await menuIds();
    clock.set("2027-01-12T15:00:00Z");
    expect((await menuIds()).filter((each) => first.includes(each))).toEqual(["short-original"]);
  });

  test("doesn't bring back something that was swapped out or in", async () => {
    await look();
    must(await swapObjective(deps, owner, { replaced: id("check-spotify-names"), replacement: id("search-name") }));
    clock.set("2027-01-12T15:00:00Z");
    const next = await menuIds();
    expect(next).not.toContain("check-spotify-names");
    expect(next).not.toContain("search-name");
    expect(next).toContain("claim-handles");
  });

  test("offers the next one-time step of the stage I have reached", async () => {
    const { version, objectives, milestones } = await deps.repository.read(owner);
    const reached = milestones.slice(0, 2).map((each) => each.id);
    const finished = objectives
      .filter((each) => each.milestoneId !== null && reached.includes(each.milestoneId) && !each.optional)
      .map((each) => ({ ...each, progress: "done" as const }));
    await deps.repository.save(owner, version, { objectives: finished });
    expect(await menuIds()).toContain("start-original");
  });
});

describe("two things at the same moment", () => {
  test("a swap can't remove an objective that is being completed", async () => {
    await finish("bounce-old-project", sound); // the week is already won, so its status won't change again
    const [, swapped] = await Promise.all([
      finish("new-idea", sound),
      swapObjective(deps, owner, { replaced: id("new-idea"), replacement: id("mix-pass") }),
    ]);
    expect(swapped).toEqual({ ok: false, error: { code: "already_completed" } });
    expect(await menuIds()).toContain("new-idea");
  });

  test("a completion uses the title from a rename that got in first", async () => {
    await look();
    await Promise.all([renameObjective(deps, owner, id("new-idea"), "Start a 16-bar idea"), finish("new-idea", sound)]);
    expect((await deps.repository.read(owner)).completions[0]?.title).toBe("Start a 16-bar idea");
  });

  test("gives up with an explanation if something keeps changing", async () => {
    await look();
    const { repository } = deps;
    const busy: Dependencies = {
      ...deps,
      repository: {
        read: (each) => repository.read(each),
        readShared: (share) => repository.readShared(share),
        addRoadmap: (each, roadmap) => repository.addRoadmap(each, roadmap),
        save: () => Promise.resolve("changed_elsewhere"),
      },
    };
    const failed = { ok: false, error: { code: "changed_elsewhere" } };
    expect(await swapObjective(busy, owner, { replaced: id("new-idea"), replacement: id("mix-pass") })).toEqual(failed);
    expect(await renameObjective(busy, owner, id("new-idea"), "New")).toEqual(failed);
  });
});

test("a won week stays won after it ends", async () => {
  await finish("new-idea", sound);
  clock.set("2027-01-12T15:00:00Z");
  expect((await look()).year.weeks.slice(0, 2).map((each) => each.status)).toEqual(["won", "open"]);
  expect((await deps.repository.read(owner)).weeks[0]).toMatchObject({ status: "won", wonBy: `c${count}` });
});

describe("swapping", () => {
  test("offers only what keeps the menu valid", async () => {
    await look();
    const setupOptions = must(await getSwapOptions(deps, owner, id("check-spotify-names")));
    expect(setupOptions.length).toBeGreaterThan(0);
    expect(setupOptions.every((each) => each.kind === "release_setup")).toBe(true);
    const tinyOptions = must(await getSwapOptions(deps, owner, id("bounce-old-project")));
    expect(tinyOptions.every((each) => each.size === "tiny")).toBe(true);
    expect(must(await getSwapOptions(deps, owner, id("new-idea"))).map((each) => each.id)).toContain("compare-distributors");
  });

  test("every option it offers works", async () => {
    await look();
    for (const option of must(await getSwapOptions(deps, owner, id("check-spotify-names")))) {
      const [last] = (await menuIds()).slice(-1);
      if (last === undefined) throw new Error("expected a menu");
      expect(await swapObjective(deps, owner, { replaced: last, replacement: option.id })).toEqual({ ok: true, value: null });
      expect((await menuIds()).at(-1)).toBe(option.id);
    }
  });

  test("still works after a completion unlocks the first setup task", async () => {
    const { version, objectives } = await deps.repository.read(owner);
    const without = objectives.map((each) =>
      each.kind !== "release_setup" ? each
      : each.id === "list-samples" ? { ...each, prerequisites: [id("new-idea-once")] }
      : { ...each, progress: "done" as const },
    );
    const once = objectives.find((each) => each.id === "start-original");
    if (once === undefined) throw new Error("expected the seed roadmap");
    await deps.repository.save(owner, version, {
      objectives: [...without, { ...once, id: id("new-idea-once"), milestoneId: null, position: 0 }],
    });
    expect((await look()).menu.some((each) => each.objective.kind === "release_setup")).toBe(false);
    await finish("new-idea-once", sound);
    const other = (await menuIds()).find((each) => each !== "new-idea-once" && !each.startsWith("bounce"));
    if (other === undefined) throw new Error("expected another objective");
    const options = must(await getSwapOptions(deps, owner, id(other))).map((each) => each.id);
    expect(options).toContain("mix-pass");
    expect(options).toContain("list-samples");
  });

  test("explains why a swap isn't possible", async () => {
    await look();
    const swap = (replaced: string, replacement: string) =>
      swapObjective(deps, owner, { replaced: id(replaced), replacement: id(replacement) });
    expect(await swap("bounce-old-project", "mix-pass")).toEqual({
      ok: false, error: { code: "breaks_menu_rules", problems: ["needs_tiny"] },
    });
    expect(await swap("new-idea", "bounce-old-project")).toEqual({
      ok: false, error: { code: "breaks_menu_rules", problems: ["repeated"] },
    });
    expect(await swap("mix-pass", "one-plugin")).toEqual({ ok: false, error: { code: "not_on_menu" } });
    expect(await swap("new-idea", "register-track")).toEqual({ ok: false, error: { code: "objective_unavailable" } });
    await finish("new-idea", sound);
    expect(await swap("new-idea", "mix-pass")).toEqual({ ok: false, error: { code: "already_completed" } });
  });
});

describe("renaming", () => {
  test("changes the objective everywhere", async () => {
    await look();
    expect(await renameObjective(deps, owner, id("new-idea"), "  Start a\n16-bar  idea ")).toEqual({ ok: true, value: null });
    expect((await look()).menu[0]?.objective.title).toBe("Start a 16-bar idea");
  });

  test("rejects an empty or very long title, and an unknown objective", async () => {
    const code = async (objective: string, title: string) => {
      const result = await renameObjective(deps, owner, id(objective), title);
      return result.ok ? null : result.error.code;
    };
    expect(await code("new-idea", "   ")).toBe("title_required");
    expect(await code("new-idea", "a".repeat(201))).toBe("title_too_long");
    expect(await code("new-idea", "a".repeat(200))).toBeNull();
    expect(await code("nope", "Title")).toBe("objective_unknown");
  });
});
