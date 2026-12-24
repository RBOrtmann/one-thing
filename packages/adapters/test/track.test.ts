import {
  chooseTrack, completeWithProof, getHistory, getSwapOptions, getThisWeek, menuProblems, offerableObjectives, renameObjective, renameTrack, startTrack, swapObjective,
  uploadFile, type ProofDependencies, type TrackDependencies, type TrackKind, type TrackStep,
} from "@one-thing/domain";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { FakeClock, listArchive, ObjectiveIdText, OwnerIdText, randomIds, seedRoadmap, TimeZoneText, TrackIdText } from "../src/index.ts";
import { LocalProofStorage, SqliteRepository } from "../src/local.ts";
import { bytes } from "./proof-storage-contract.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const id = (text: string) => ObjectiveIdText.parse(text);
const folder = mkdtempSync(join(tmpdir(), "one-thing-track-"));
let clock: FakeClock;
let deps: ProofDependencies & TrackDependencies;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z"); // W01, the first of four weeks in January
  deps = {
    repository, clock, listArchive, ids: randomIds, storage: new LocalProofStorage(folder),
    timeZone: TimeZoneText.parse("America/New_York"),
  };
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const look = async () => must(await getThisWeek(deps, owner));
const titles = async () => (await look()).menu.map((each) => each.title);
const start = async (title: string, from: TrackStep = "arrange", kind: TrackKind = "original") => {
  must(await startTrack(deps, owner, { title, kind, from }));
  const found = (await deps.repository.read(owner)).tracks.at(-1);
  if (found === undefined) throw new Error("expected a track");
  return found.id;
};
const find = async (title: string) => {
  const found = (await look()).menu.find((each) => each.title === title);
  if (found === undefined) throw new Error(`${title} isn't on the menu`);
  return found;
};
const finishSound = async (title: string) => {
  const file = must(await uploadFile(deps, owner, { name: "a.mp3", content: bytes("ID3 and then", " some sound") }));
  const { objective } = await find(title);
  return must(await completeWithProof(deps, owner, {
    objectiveId: objective.id, note: "", proofs: [{ type: "upload", file: file.file, waveform: null }],
  }));
};
const progressOf = async (objective: string) =>
  (await deps.repository.read(owner)).objectives.find((each) => each.id === objective)?.progress;

describe("starting a track", () => {
  test("takes the place of the same work from the roadmap on this week's menu", async () => {
    expect(await titles()).toContain("Make a short original from scratch, rough edges allowed");
    await start("  Night   Drive ");
    expect(await titles()).toEqual([
      "Arrange “Night Drive” from start to end", "Start a new 8-bar idea", "Open an old project and bounce it",
      "Open each artist with my name on Spotify, and note their genre and whether they are still releasing",
    ]);
  });

  test("joins the menu when there is room, and replaces another track's step", async () => {
    await start("Bootleg", "mix", "remix");
    const first = await titles();
    expect(first).toHaveLength(5);
    expect(first[0]).toBe("Mix “Bootleg”, and compare it with two reference tracks");
    await start("Other bootleg", "arrange", "remix");
    const second = await titles();
    expect(second).toHaveLength(5);
    expect(second).not.toContain(first[0]);
    expect((await look()).tracks.map(({ track }) => [track.title, track.status])).toEqual([
      ["Bootleg", "set_aside"], ["Other bootleg", "current"],
    ]);
  });

  test("shows the steps that are behind it", async () => {
    await start("Night Drive", "master");
    expect((await look()).tracks[0]?.steps).toEqual([
      { step: "arrange", done: true }, { step: "mix", done: true }, { step: "master", done: false }, { step: "publish", done: false },
    ]);
  });

  test("leaves an Ableton-only menu alone when the next step is publishing", async () => {
    await look();
    clock.set("2027-01-19T15:00:00Z");
    const before = await titles();
    await start("Night Drive", "publish");
    expect(await titles()).toEqual(before);
    clock.set("2027-02-02T15:00:00Z");
    expect(await titles()).toContain("Publish “Night Drive”");
  });

  test("refuses an empty or very long title", async () => {
    const code = async (title: string) => {
      const result = await startTrack(deps, owner, { title, kind: "original", from: "mix" });
      return result.ok ? null : result.error.code;
    };
    expect(await code("  ")).toBe("title_required");
    expect(await code("a".repeat(81))).toBe("title_too_long");
    expect(await code("a".repeat(80))).toBeNull();
  });
});

describe("finishing a track", () => {
  test("goes from step to step, finishes the roadmap's steps too, and ends released", async () => {
    const track = await start("Night Drive", "master");
    const master = "Export the final master of “Night Drive”";
    expect((await find(master)).alsoFinishes.map((each) => each.id)).toEqual(["short-original"]);
    await finishSound(master);
    expect(await progressOf("short-original")).toBe("done");
    expect(await progressOf("publish-short-original")).toBe("to_do");

    clock.set("2027-01-12T15:00:00Z");
    const publish = "Publish “Night Drive”";
    const { objective } = await find(publish);
    must(await completeWithProof(deps, owner, {
      objectiveId: objective.id, note: "", proofs: [{ type: "link", url: "https://soundcloud.com/example-artist/night-drive" }],
    }));
    expect(await progressOf("publish-short-original")).toBe("done");
    const now = await look();
    expect(now.tracks).toEqual([]);
    expect(now.releases).toEqual({
      last: { title: "Night Drive", on: "2027-01-12", url: "https://soundcloud.com/example-artist/night-drive" }, onSoundCloudThisMonth: true,
    });
    expect(await chooseTrack(deps, owner, track)).toEqual({ ok: false, error: { code: "track_unknown" } });

    const steps = must(await getHistory(deps, owner)).flatMap((each) => each.completions.map((one) => [one.step?.track.title, one.step?.step]));
    expect(steps).toEqual([["Night Drive", "publish"], ["Night Drive", "master"]]);
  });

  test("a roadmap step that is on the same menu shows as completed", async () => {
    await start("Night Drive");
    must(await swapObjective(deps, owner, { replaced: id("new-idea"), replacement: id("short-original") }));
    await finishSound("Arrange “Night Drive” from start to end");
    expect(await find("Make a short original from scratch, rough edges allowed")).toMatchObject({ completed: true });
  });

  test("history says nothing about a track for other objectives", async () => {
    await finishSound("Start a new 8-bar idea");
    expect(must(await getHistory(deps, owner))[0]?.completions[0]?.step).toBeNull();
  });
});

describe("choosing a track", () => {
  test("goes back to one that was set aside, where it was left", async () => {
    const first = await start("Bootleg", "mix", "remix");
    await start("Night Drive", "arrange", "remix");
    must(await chooseTrack(deps, owner, first));
    expect(await titles()).toContain("Mix “Bootleg”, and compare it with two reference tracks");
    expect(await titles()).not.toContain("Arrange “Night Drive” from start to end");
    const before = await deps.repository.read(owner);
    must(await chooseTrack(deps, owner, first));
    expect(await deps.repository.read(owner)).toEqual(before);
  });

  test("setting the current one aside takes its step off the menu, and out of the swaps", async () => {
    await start("Bootleg", "mix", "remix");
    must(await chooseTrack(deps, owner, null));
    expect(await titles()).toHaveLength(4);
    const options = must(await getSwapOptions(deps, owner, id("new-idea"))).map((each) => each.title);
    expect(options.length).toBeGreaterThan(0);
    expect(options.some((each) => each.includes("Bootleg"))).toBe(false);
  });

  test("brings other Ableton work when the step that leaves was the only one", async () => {
    const swap = async (replaced: string, replacement: string) =>
      must(await swapObjective(deps, owner, { replaced: id(replaced), replacement: id(replacement) }));
    const isValid = async () => {
      const { menu, standing } = await look();
      const { objectives, tracks } = await deps.repository.read(owner);
      return menuProblems(menu.map((each) => each.objective), standing.mode, offerableObjectives(objectives, tracks));
    };
    await start("X", "mix");
    await swap("new-idea", "search-name");
    await swap("bounce-old-project", "text-logo");
    expect((await look()).menu.filter((each) => each.objective.countsAsAbleton)).toHaveLength(1);
    await start("Y", "publish");
    expect(await titles()).toContain("Publish “Y”");
    expect((await titles()).some((each) => each.includes("“X”"))).toBe(false);
    expect(await isValid()).toEqual([]);

    must(await chooseTrack(deps, owner, null));
    expect((await titles()).some((each) => each.includes("“Y”"))).toBe(false);
    expect(await isValid()).toEqual([]);
  });

  test("leaves no step behind when the only Ableton work is set aside", async () => {
    await start("X", "mix");
    must(await swapObjective(deps, owner, { replaced: id("new-idea"), replacement: id("search-name") }));
    must(await swapObjective(deps, owner, { replaced: id("bounce-old-project"), replacement: id("text-logo") }));
    must(await chooseTrack(deps, owner, null));
    expect((await titles()).some((each) => each.includes("“X”"))).toBe(false);
    expect((await look()).menu.some((each) => each.objective.countsAsAbleton)).toBe(true);
  });

  test("a step completed this week stays on the menu", async () => {
    await start("Bootleg", "mix", "remix");
    await finishSound("Mix “Bootleg”, and compare it with two reference tracks");
    must(await chooseTrack(deps, owner, null));
    expect((await look()).menu[0]).toMatchObject({ title: "Mix “Bootleg”, and compare it with two reference tracks", completed: true });
  });

  test("refuses one it doesn't know", async () => {
    expect(await chooseTrack(deps, owner, TrackIdText.parse("nope"))).toEqual({ ok: false, error: { code: "track_unknown" } });
  });
});

test("renaming changes the remaining steps, but not completed ones or my own wording", async () => {
  const track = await start("Loop 3", "mix");
  await finishSound("Mix “Loop 3”, and compare it with two reference tracks");
  const master = (await deps.repository.read(owner)).objectives.find((each) => each.trackStep === "master" && each.trackId === track);
  if (master === undefined) throw new Error("expected a step");
  must(await renameObjective(deps, owner, master.id, "Master it loud"));
  must(await renameTrack(deps, owner, track, "Night Drive"));
  const { objectives, completions, tracks } = await deps.repository.read(owner);
  expect(tracks[0]?.title).toBe("Night Drive");
  expect(objectives.filter((each) => each.trackId === track).map((each) => each.title)).toEqual([
    "Mix “Loop 3”, and compare it with two reference tracks", "Master it loud", "Publish “Night Drive”",
  ]);
  expect(completions[0]?.title).toBe("Mix “Loop 3”, and compare it with two reference tracks");
  expect(await renameTrack(deps, owner, track, " ")).toEqual({ ok: false, error: { code: "title_required" } });
  expect(await renameTrack(deps, owner, TrackIdText.parse("nope"), "A")).toEqual({ ok: false, error: { code: "track_unknown" } });
});
