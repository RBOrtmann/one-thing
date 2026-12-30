import { expect, test } from "vitest";
import {
  editNote, noteLimit, noteOf, type Changes, type Completion, type Proof, type Records, type Repository,
} from "../src/index.ts";
import { audio, completionId, objective, owner, week, zone } from "./build.ts";

const idea = objective("new-idea");
const id = completionId("c1");
const written = (text: string): Proof => ({ type: "note", text });

/** One completion from a week that is long over. */
function setUp(note: string | null, proofs: Completion["proofs"]) {
  let completion: Completion = {
    id, ownerId: owner, weekId: week("2026-W40"), objectiveId: idea.id, title: "What it was called then", kind: "ableton",
    countsAsAbleton: true, completedAt: new Date("2026-10-01T15:00:00Z"), note, proofs,
  };
  let saves = 0;
  const repository: Repository = {
    read: () => Promise.resolve({
      version: 1, milestones: [], objectives: [idea], removed: [], weeks: [], completions: [completion], tracks: [], uploads: [], spinners: [], shares: [], rests: [], devices: [], remindedOn: null,
    } satisfies Records),
    addRoadmap: () => Promise.resolve(false),
    save: (_owner, _version, { noted }: Changes) => {
      saves += 1;
      if (noted !== undefined) completion = noted;
      return Promise.resolve("saved");
    },
    readShared: () => Promise.resolve(null),
  };
  const deps = { repository, clock: { now: () => new Date("2027-01-05T15:00:00Z") }, timeZone: zone("America/New_York") };
  const edit = (text: string, before: string) => editNote(deps, owner, id, { text, before });
  return { deps, edit, completion: () => completion, saves: () => saves };
}
const saved = { ok: true, value: null };
const refused = (code: string) => ({ ok: false, error: { code } });

test("changes a note, adds one and removes it, and leaves everything else as it was", async () => {
  const { edit, completion } = setUp("Mostly bass.", [audio]);
  const first = completion();
  expect(await edit("  Mostly bass.\nToo loud. ", "Mostly bass.")).toEqual(saved);
  expect(completion()).toEqual({ ...first, note: "Mostly bass.\nToo loud." });
  expect(await edit(" ", "Mostly bass.\nToo loud.")).toEqual(saved);
  expect(completion()).toEqual({ ...first, note: null });
  expect(await edit("Back again", "")).toEqual(saved);
  expect(completion()).toEqual({ ...first, note: "Back again" });
});

test("changes a note that is the proof, which can't be emptied unless other proof is left", async () => {
  const alone = setUp(null, [written("Two are quiet.")]);
  expect(await alone.edit("Three are quiet.", "Two are quiet.")).toEqual(saved);
  expect(alone.completion()).toMatchObject({ note: null, proofs: [written("Three are quiet.")] });
  expect(await alone.edit("", "Three are quiet.")).toEqual(refused("note_required"));
  expect(alone.completion().proofs).toEqual([written("Three are quiet.")]);

  const among = setUp(null, [audio, written("One"), written("Two")]);
  expect(await among.edit("First", "One")).toEqual(saved);
  expect(among.completion().proofs).toEqual([audio, written("First"), written("Two")]);
  expect(await among.edit("", "First")).toEqual(saved);
  expect(among.completion().proofs).toEqual([audio, written("Two")]);
});

test("a note of its own comes before one that is proof", async () => {
  const { edit, completion } = setUp("Mine", [written("Proof")]);
  expect(noteOf(completion())).toBe("Mine");
  expect(await edit("Changed", "Mine")).toEqual(saved);
  expect(completion()).toMatchObject({ note: "Changed", proofs: [written("Proof")] });
});

test("doesn't overwrite what was written elsewhere, and saving twice comes to the same", async () => {
  const { edit, completion, saves } = setUp("From the Mac", [audio]);
  expect(await edit("From the phone", "Older")).toEqual(refused("changed_elsewhere"));
  expect(completion().note).toBe("From the Mac");
  expect(await edit("From the Mac", "Older")).toEqual(saved);
  expect(saves()).toBe(0);
});

test("refuses a note that is too long, and a completion that doesn't exist", async () => {
  const { deps, edit } = setUp(null, [audio]);
  expect(await edit("a".repeat(noteLimit + 1), "")).toEqual(refused("note_too_long"));
  expect(await edit("a".repeat(noteLimit), "")).toEqual(saved);
  expect(await editNote(deps, owner, completionId("c2"), { text: "a", before: "" })).toEqual(refused("completion_unknown"));
});
