import { expect, test } from "vitest";
import {
  filesPerPart, getExport, parseDeviceAddress, parseFileRef, parseLocalDate, parseRestId, parseShareId, type Completion, type NonEmpty, type Proof, type Records, type Repository, type Rest,
} from "../src/index.ts";
import { completionId, milestone, must, objective, openWeek, owner, week } from "./build.ts";

const idea = objective("new-idea");
const file = (id: string, originalName: string): Proof => ({ type: "document", file: must(parseFileRef(id)), originalName, size: 10 });

const rest: Rest = {
  id: must(parseRestId("r1")), ownerId: owner, subject: { type: "sketch", completion: completionId("c1"), title: "Rain loop" },
  setDownOn: must(parseLocalDate("2027-01-05")), backOn: must(parseLocalDate("2027-01-12")), note: "Lower bass", nudged: false,
};

function completed(id: string, weekId: string, proofs: NonEmpty<Proof>): Completion {
  return {
    id: completionId(id), ownerId: owner, weekId: week(weekId), objectiveId: idea.id, title: idea.title, kind: idea.kind,
    countsAsAbleton: true, completedAt: new Date("2027-01-05T15:00:00Z"), note: null, proofs,
  };
}

function exported(completions: readonly Completion[]) {
  const records: Records = {
    version: 7, milestones: [milestone("one", 0)], objectives: [idea], removed: [], tracks: [], spinners: [], shares: [{ id: must(parseShareId("s1")), ownerId: owner, completionId: completionId("c1") }],
    weeks: [openWeek("2027-W01", [idea])], completions,
    rests: [rest], devices: [{ ownerId: owner, address: must(parseDeviceAddress("https://web.push.apple.com/a")), publicKey: "p", secret: "s" }], remindedOn: null,
    uploads: [{ type: "document", file: must(parseFileRef("unused")), originalName: "Unused.png", size: 10 }],
  };
  const repository: Repository = {
    read: () => Promise.resolve(records),
    addRoadmap: () => Promise.reject(new Error("An export only reads")),
    save: () => Promise.reject(new Error("An export only reads")),
    readShared: () => Promise.reject(new Error("An export only reads its owner's records")),
  };
  return getExport({ repository }, owner);
}
const paths = async (...proofs: NonEmpty<Proof>) =>
  (await exported([completed("c1", "2027-W01", proofs)])).parts.flat().map((each) => each.path);

test("holds every record, and leaves out links for friends, devices and uploads that never became proof", async () => {
  const completion = completed("c1", "2027-W01", [file("f1", "Cover.png")]);
  const { records, parts } = await exported([completion]);
  expect(records).toEqual({
    milestones: [milestone("one", 0)], objectives: [idea], removed: [], tracks: [], spinners: [], rests: [rest],
    weeks: [openWeek("2027-W01", [idea])], completions: [completion],
  });
  expect(parts).toEqual([[{ file: "f1", path: "proof/2027-W01/Cover.png", size: 10 }]]);
});

test("is one download even without any proof files", async () => {
  expect((await exported([])).parts).toEqual([[]]);
  expect(await paths({ type: "note", text: "Compared three." })).toEqual([]);
});

test("puts files in a folder for their week, and numbers names a Mac would call the same", async () => {
  const { parts } = await exported([
    completed("c1", "2027-W01", [file("f1", "Loop.wav"), file("f2", "loop.wav"), file("f3", "Loop (2).wav"), file("f4", "Loop.wav")]),
    completed("c2", "2027-W02", [file("f5", "Loop.wav")]),
  ]);
  expect(parts.flat().map((each) => each.path)).toEqual([
    "proof/2027-W01/Loop.wav", "proof/2027-W01/loop (2).wav", "proof/2027-W01/Loop (2) (2).wav", "proof/2027-W01/Loop (3).wav",
    "proof/2027-W02/Loop.wav",
  ]);
  expect(await paths(file("f1", "N\u00e4chte.wav"), file("f2", "Na\u0308chte.wav"))).toEqual([
    "proof/2027-W01/N\u00e4chte.wav", "proof/2027-W01/Na\u0308chte (2).wav",
  ]);
});

test("keeps a numbered name within what a Mac allows, without cutting a letter in half", async () => {
  const long = `${"n".repeat(246)}\u{1f3b9}nnn.wav`;
  expect(long).toHaveLength(255);
  expect(await paths(file("f1", long), file("f2", long))).toEqual([
    `proof/2027-W01/${long}`, `proof/2027-W01/${"n".repeat(246)} (2).wav`,
  ]);
});

test("never lets a name lead to another folder", async () => {
  expect(await paths(file("f1", "../../a.png"), file("f2", "C:\\b\u0000\n.png"))).toEqual([
    "proof/2027-W01/.._.._a.png", "proof/2027-W01/C__b__.png",
  ]);
});

test("is divided into parts, and adding proof later doesn't change the full ones", async () => {
  const many = Array.from({ length: filesPerPart + 1 }, (_, index) =>
    completed(`c${index}`, "2027-W01", [file(`f${index}`, "Loop.wav")]));
  const { parts } = await exported(many);
  expect(parts.map((part) => part.length)).toEqual([filesPerPart, 1]);
  const later = await exported([...many, completed("later", "2027-W02", [file("later", "Loop.wav")])]);
  expect(later.parts.map((part) => part.length)).toEqual([filesPerPart, 2]);
  expect(later.parts[0]).toEqual(parts[0]);
  expect((await exported(many.slice(0, filesPerPart))).parts).toHaveLength(1);
});
