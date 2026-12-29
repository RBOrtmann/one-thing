import { beforeEach, describe, expect, test } from "vitest";
import {
  editSpinner, entryLimit, getSpinners, listLimit, localDateAt, spin, starterLists, type Changes, type Records, type Repository, type SpinnerLists,
  type SpinnerType,
} from "../src/index.ts";
import { must, owner, zone } from "./build.ts";

let records: Records;
let now: Date;
/** What the next picks are, as a place from 0 to 1 in whatever there is to choose from. */
let picks: number[];
const repository: Repository = {
  read: () => Promise.resolve(records),
  readShared: () => Promise.resolve(null),
  addRoadmap: () => Promise.resolve(false),
  save: (_owner, _version, { spinners = [] }: Changes) => {
    const kept = records.spinners.filter((each) => !spinners.some((one) => one.type === each.type));
    records = { ...records, version: records.version + 1, spinners: [...kept, ...spinners] };
    return Promise.resolve("saved");
  },
};
const deps = {
  repository,
  clock: { now: () => now },
  timeZone: zone("America/New_York"),
  random: { below: (count: number) => Math.min(count - 1, Math.floor((picks.shift() ?? 0) * count)) },
};

beforeEach(() => {
  records = {
    version: 1, milestones: [], objectives: [], removed: [], weeks: [], completions: [], tracks: [], uploads: [], spinners: [], shares: [], rests: [], devices: [], remindedOn: null,
  };
  now = new Date("2027-01-05T15:00:00Z");
  picks = [];
});

const edit = async (type: SpinnerType, ideas: readonly string[], twists: readonly string[]) =>
  editSpinner(deps, owner, type, { ideas, twists }, (await look(type)).lists);
const saved = (type: SpinnerType) => records.spinners.find((each) => each.type === type)?.lists;
const look = async (type: SpinnerType) => {
  const found = (await getSpinners(deps, owner)).find((each) => each.type === type);
  if (found === undefined) throw new Error("No spinner");
  return found;
};

describe("spinning", () => {
  test("picks an idea, a tempo from its range and a twist, and remembers them", async () => {
    must(await edit("loop", ["Deep house, 120-124", "Trap, 130-150"], ["No hi-hats", "One sample only"]));
    picks = [0.9, 0.5, 0.9];
    const first = must(await spin(deps, owner, "loop"));
    expect(first).toEqual({ day: localDateAt(now, deps.timeZone), idea: "Trap", tempo: 140, twist: "One sample only", isRespin: false });
    expect(await look("loop")).toMatchObject({ spin: first, left: 1 });
  });

  test("can land on both ends of a range", async () => {
    must(await edit("loop", ["Deep house, 120-124", "House, 120-124"], ["a", "b"]));
    picks = [0, 0, 0, 0, 0.999, 0];
    expect(must(await spin(deps, owner, "loop")).tempo).toBe(120);
    expect(must(await spin(deps, owner, "loop")).tempo).toBe(124);
  });

  test("has no tempo when the idea has none", async () => {
    expect(must(await spin(deps, owner, "sound")).tempo).toBeNull();
  });

  test("allows one more spin a day, which never repeats the first, then refuses", async () => {
    must(await edit("loop", ["Trap", "House"], ["No hi-hats", "One sample only"]));
    expect(must(await spin(deps, owner, "loop"))).toMatchObject({ idea: "Trap", twist: "No hi-hats", isRespin: false });
    const second = must(await spin(deps, owner, "loop"));
    expect(second).toMatchObject({ idea: "House", twist: "One sample only", isRespin: true });
    expect(await spin(deps, owner, "loop")).toEqual({ ok: false, error: { code: "no_spins_left" } });
    expect(await look("loop")).toMatchObject({ spin: second, left: 0 });
  });

  test("a second spin doesn't repeat the first after only its capitals changed", async () => {
    must(await edit("loop", ["Trap", "House"], ["Mono", "No hi-hats"]));
    expect(must(await spin(deps, owner, "loop"))).toMatchObject({ idea: "Trap", twist: "Mono" });
    must(await edit("loop", ["trap", "House"], ["mono", "No hi-hats"]));
    expect(must(await spin(deps, owner, "loop"))).toMatchObject({ idea: "House", twist: "No hi-hats" });
  });

  test("the two spinners don't use up each other's spins", async () => {
    await spin(deps, owner, "loop");
    await spin(deps, owner, "loop");
    expect((await look("sound")).left).toBe(2);
    expect((await spin(deps, owner, "sound")).ok).toBe(true);
  });

  test("starts over at midnight in my time zone, and keeps showing the last spin until then", async () => {
    await spin(deps, owner, "loop");
    await spin(deps, owner, "loop");
    now = new Date("2027-01-06T04:59:00Z"); // 11:59 PM
    expect((await look("loop")).left).toBe(0);
    now = new Date("2027-01-06T05:01:00Z");
    const next = await look("loop");
    expect(next.left).toBe(2);
    expect(next.spin?.day).toBe("2027-01-05");
    const today = must(await spin(deps, owner, "loop"));
    expect(today).toMatchObject({ day: "2027-01-06", isRespin: false });
    expect(today.idea).not.toBe(next.spin?.idea);
  });

  test("editing the lists doesn't give another spin or change the last one", async () => {
    const first = must(await spin(deps, owner, "loop"));
    must(await edit("loop", ["Trap", "House"], ["a", "b"]));
    expect(await look("loop")).toMatchObject({ spin: first, left: 1 });
  });
});

describe("the lists", () => {
  test("start with the app's own, for as long as I haven't changed them", async () => {
    await spin(deps, owner, "loop");
    expect((await look("loop")).lists.twists).toEqual(starterLists.loop.twists);
    expect(records.spinners[0]?.lists).toBeNull();
  });

  test("are tidied: spaces, blank lines and repeats go", async () => {
    must(await edit("loop", ["  Deep   house , 120 - 124 ", "", "deep house, 100", "Trap,140", "Rap"], ["No hats", "no hats", "Mono"]));
    expect(saved("loop")).toEqual({
      ideas: [
        { name: "Deep house", tempo: { slowest: 120, fastest: 124 } },
        { name: "Trap", tempo: { slowest: 140, fastest: 140 } },
        { name: "Rap", tempo: null },
      ],
      twists: ["No hats", "Mono"],
    } satisfies SpinnerLists);
  });

  test("only read a tempo after a comma, so names can hold numbers", async () => {
    must(await edit("sound", ["Pad from a Juno 106", "Sub, like an 808", "Chord, short", "Kick – 90–95", "Bell, 90–95 bpm"], ["a", "b"]));
    expect(saved("sound")?.ideas.map((each) => [each.name, each.tempo?.fastest ?? null])).toEqual([
      ["Pad from a Juno 106", null], ["Sub, like an 808", null], ["Chord, short", null], ["Kick – 90–95", null], ["Bell", 95],
    ]);
  });

  test.each([
    ["a list with one entry, because a second spin needs another", ["Trap", "trap"], ["a", "b"], "list_too_short"],
    ["an empty list of twists", ["Trap", "House"], [" "], "list_too_short"],
    ["a range that runs backward", ["Trap, 150-130", "House"], ["a", "b"], "invalid_tempo"],
    ["a tempo nobody works at", ["Trap, 5", "House"], ["a", "b"], "invalid_tempo"],
    ["a tempo with no name", [", 120", "House", "Trap"], ["a", "b"], "invalid_tempo"],
    ["a long entry", ["x".repeat(entryLimit + 1), "House", "Trap"], ["a", "b"], "entry_too_long"],
    ["a long list", Array.from({ length: listLimit + 1 }, (_, index) => `Idea ${index}`), ["a", "b"], "list_too_long"],
  ])("refuse %s", async (_name, ideas, twists, code) => {
    expect(await edit("loop", ideas, twists)).toEqual({ ok: false, error: { code } });
    expect(records.spinners).toEqual([]);
  });

  test("refuse an entry that would be too long once it is shown again", async () => {
    expect(await edit("loop", [`${"x".repeat(entryLimit - 4)},140`, "House"], ["a", "b"])).toEqual({ ok: false, error: { code: "entry_too_long" } });
    must(await edit("loop", [`${"x".repeat(entryLimit - 5)},140`, "House"], ["a", "b"]));
    must(await edit("loop", [...(await look("loop")).lists.ideas, "Trap"], ["a", "b"]));
  });

  test("aren't replaced if they changed elsewhere in the meantime, but saving the same twice is fine", async () => {
    const before = (await look("loop")).lists;
    const mine = { ideas: ["Trap", "House"], twists: ["a", "b"] };
    must(await editSpinner(deps, owner, "loop", mine, before));
    must(await editSpinner(deps, owner, "loop", mine, before));
    expect(await editSpinner(deps, owner, "loop", { ...mine, twists: ["c", "d"] }, before)).toEqual({ ok: false, error: { code: "changed_elsewhere" } });
    expect((await look("loop")).lists).toEqual(mine);
  });

  test.each(["loop", "sound"] as const)("the app's own for %s pass the same checks", async (type) => {
    const { ideas, twists } = starterLists[type];
    const lines = ideas.map(({ name, tempo }) => (tempo === null ? name : `${name}, ${tempo.slowest}-${tempo.fastest}`));
    expect((await look(type)).lists).toEqual({ ideas: lines, twists });
    must(await edit(type, [...lines, "One more"], twists));
    expect(saved(type)).toEqual({ ideas: [...ideas, { name: "One more", tempo: null }], twists });
    expect(ideas.every((each) => (each.tempo === null) === (type === "sound"))).toBe(true);
  });
});
