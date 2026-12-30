import { expect, test } from "vitest";
import {
  getShared, parseFileRef, parseShareId, parseWebLink, shareableProofs, shareCompletion, sharingOf, stopSharing, type Changes, type Completion,
  type Proof, type Records, type Repository, type Share,
} from "../src/index.ts";
import { audio, completionId, must, objective, owner, screenshot, week, zone } from "./build.ts";

const idea = objective("new-idea");
const link: Proof = { type: "link", url: must(parseWebLink("https://example.com/song")) };
const file = (originalName: string): Proof => ({ type: "document", file: must(parseFileRef("f9")), originalName, size: 10 });
const zip: Proof = { type: "archive", file: must(parseFileRef("f8")), originalName: "a.zip", size: 10, entries: ["a.wav"] };
const note: Proof = { type: "note", text: "Only for me" };
const shareId = (id: string) => must(parseShareId(id));

const completed = (id: string, proofs: Completion["proofs"]): Completion => ({
  id: completionId(id), ownerId: owner, weekId: week("2026-W53"), objectiveId: idea.id, title: "What it was called then", kind: "ableton",
  countsAsAbleton: true, completedAt: new Date("2027-01-02T15:00:00Z"), note: "Only for me", proofs,
});

/** Remembers only links, and makes them in order: s1, s2 and so on. */
function setUp(...completions: readonly Completion[]) {
  let shares: readonly Share[] = [];
  let made = 0;
  let saves = 0;
  const repository: Repository = {
    read: () => Promise.resolve({
      version: 1, milestones: [], objectives: [idea], removed: [], weeks: [], completions, tracks: [], uploads: [], spinners: [], shares, rests: [], devices: [], remindedOn: null,
    } satisfies Records),
    addRoadmap: () => Promise.resolve(false),
    save: (_owner, _version, { share, unshared }: Changes) => {
      saves += 1;
      shares = [...shares.filter((each) => each.completionId !== unshared), ...(share === undefined ? [] : [share])];
      return Promise.resolve("saved");
    },
    readShared: (id) => {
      const completion = completions.find((each) => each.id === shares.find((share) => share.id === id)?.completionId);
      return Promise.resolve(completion === undefined ? null : { completion, step: null });
    },
  };
  const ids = { share: () => shareId(`s${(made += 1)}`) };
  const deps = { repository, ids, clock: { now: () => new Date("2027-01-05T15:00:00Z") }, timeZone: zone("America/New_York") };
  return { deps, saves: () => saves };
}

test("a friend may see sounds, pictures and links, and never notes, PDFs or ZIPs", () => {
  expect(shareableProofs([audio, zip, screenshot, file("contract.pdf"), file("photo.JPEG"), link, note])).toEqual([
    audio, screenshot, file("photo.JPEG"), link,
  ]);
});

test("a completion with something to show can be shared, and knows its own link", () => {
  const shared: Share = { id: shareId("s1"), ownerId: owner, completionId: completionId("c1") };
  expect(sharingOf(completed("c1", [note, audio]), [shared])).toEqual({ canShare: true, share: "s1" });
  expect(sharingOf(completed("c2", [link]), [shared])).toEqual({ canShare: true, share: null });
  expect(sharingOf(completed("c3", [note, zip]), [shared])).toEqual({ canShare: false, share: null });
});

test("shows the objective as it was called, its week and what may be seen, without the note", async () => {
  const { deps } = setUp(completed("c1", [note, audio]));
  const id = must(await shareCompletion(deps, owner, completionId("c1")));
  const shared = await getShared(deps, id);
  expect(shared).toEqual({
    objectiveId: idea.id, title: "What it was called then", kind: "ableton", step: null,
    days: { monday: "2026-12-28", sunday: "2027-01-03" }, proofs: [audio],
  });
  expect(JSON.stringify(shared)).not.toContain("Only for me");
});

test("sharing again gives the same link", async () => {
  const { deps, saves } = setUp(completed("c1", [audio]));
  expect(await shareCompletion(deps, owner, completionId("c1"))).toEqual({ ok: true, value: "s1" });
  expect(await shareCompletion(deps, owner, completionId("c1"))).toEqual({ ok: true, value: "s1" });
  expect(saves()).toBe(1);
});

test("a link that was turned off never works again, and sharing again makes a new one", async () => {
  const { deps } = setUp(completed("c1", [audio]), completed("c2", [link]));
  await shareCompletion(deps, owner, completionId("c1"));
  await shareCompletion(deps, owner, completionId("c2"));
  expect(await stopSharing(deps, owner, completionId("c1"))).toEqual({ ok: true, value: null });
  expect(await stopSharing(deps, owner, completionId("c1"))).toEqual({ ok: true, value: null });
  expect(await shareCompletion(deps, owner, completionId("c1"))).toEqual({ ok: true, value: "s3" });
  expect(await getShared(deps, shareId("s1"))).toBeNull();
  expect(await getShared(deps, shareId("s2"))).not.toBeNull();
});

test("refuses a completion with nothing a friend may see, and one that doesn't exist", async () => {
  const { deps, saves } = setUp(completed("c1", [note, zip]));
  expect(await shareCompletion(deps, owner, completionId("c1"))).toEqual({ ok: false, error: { code: "nothing_to_share" } });
  expect(await shareCompletion(deps, owner, completionId("c2"))).toEqual({ ok: false, error: { code: "completion_unknown" } });
  expect(await stopSharing(deps, owner, completionId("c2"))).toEqual({ ok: false, error: { code: "completion_unknown" } });
  expect(saves()).toBe(0);
});
