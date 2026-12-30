import {
  parseCompletionId, parseDeviceAddress, parseFileRef, parseLocalDate, parseObjectiveId, parseOwnerId, parseRestId, parseShareId, parseTrackId, parseWebLink, parseWeekId, type Completion, type Device, type FileProof, type Objective, type Repository,
  type Rest, type Result, type Share, type Spinner, type SpinnerLists, type Track, type Week,
} from "@one-thing/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { seedRoadmap } from "../src/index.ts";

export function must<T>(result: Result<T, unknown>): T {
  if (!result.ok) throw new Error(`Expected a value, got ${JSON.stringify(result.error)}`);
  return result.value;
}

const owner = must(parseOwnerId("me"));
const stranger = must(parseOwnerId("someone-else"));
const roadmap = seedRoadmap(owner);
const find = (id: string): Objective => {
  const found = roadmap.objectives.find((each) => each.id === id);
  if (found === undefined) throw new Error(`No objective ${id}`);
  return found;
};
const idea = find("new-idea");
const bounce = find("bounce-old-project");
const distributor = find("compare-distributors");

const open = (id: string): Week => ({
  status: "open",
  id: must(parseWeekId(id)),
  ownerId: owner,
  menu: [idea.id, distributor.id],
  offered: [idea.id, distributor.id, bounce.id],
});
const week = open("2027-W01");
const completionId = (id: string) => must(parseCompletionId(id));
const won: Week = { ...week, status: "won", wonBy: completionId("c1") };
const file = must(parseFileRef("file-1"));
const completion = (id: string, completedAt = "2027-01-06T20:00:00.123Z"): Completion => ({
  id: completionId(id),
  ownerId: owner,
  weekId: week.id,
  objectiveId: distributor.id,
  title: distributor.title,
  kind: distributor.kind,
  countsAsAbleton: false,
  completedAt: new Date(completedAt),
  note: "Felt good",
  proofs: [
    { type: "audio", file, originalName: "Night drive.mp3", size: 1234, waveform: [0, 50, 100] },
    { type: "archive", file, originalName: "racks.zip", size: 99, entries: ["Bass.adg", "Lead/Öne.adv"] },
    { type: "document", file, originalName: "cover.png", size: 1 },
    { type: "link", url: must(parseWebLink("https://soundcloud.com/example-artist/one")) },
    { type: "note", text: "Went with the second one" },
  ],
});
const track = (id: string, status: Track["status"]): Track => ({
  id: must(parseTrackId(id)), ownerId: owner, title: `Track ${id}`, kind: "original", status, startedFrom: null,
});
const done: Objective = { ...distributor, progress: "done" };

/** Every Repository adapter must pass these. */
export function repositoryContract(name: string, create: () => Promise<Repository>): void {
  describe(`${name} repository`, () => {
    let repository: Repository;
    let version: number;
    beforeEach(async () => {
      repository = await create();
      await repository.addRoadmap(owner, roadmap);
      ({ version } = await repository.read(owner));
    });

    test("returns the roadmap it was given, in order", async () => {
      const other = await create();
      await other.addRoadmap(owner, {
        milestones: roadmap.milestones.toReversed(),
        objectives: roadmap.objectives.toReversed(),
      });
      expect(await other.read(owner)).toEqual({ ...roadmap, version, weeks: [], completions: [], tracks: [], uploads: [], removed: [], spinners: [], shares: [], rests: [], devices: [], remindedOn: null });
    });

    test("adds a roadmap once, so a restart doesn't undo edits", async () => {
      const renamed = { ...idea, title: "Start a 16-bar idea" };
      await repository.save(owner, version, { objectives: [renamed] });
      expect(await repository.addRoadmap(owner, roadmap)).toBe(false);
      expect((await repository.read(owner)).objectives).toContainEqual(renamed);
    });

    test("keeps owners apart", async () => {
      await repository.save(owner, version, { weeks: [week] });
      expect(await repository.read(stranger)).toMatchObject({ milestones: [], objectives: [], weeks: [], completions: [], tracks: [], uploads: [], removed: [], spinners: [], shares: [], rests: [], devices: [], remindedOn: null });
      const theirs = { ...idea, ownerId: stranger, title: "Theirs" };
      await repository.addRoadmap(stranger, { milestones: [], objectives: [theirs] });
      expect((await repository.read(stranger)).objectives).toEqual([theirs]);
      expect((await repository.read(owner)).objectives).toEqual(roadmap.objectives);
    });

    test("saves a completion with every kind of proof, the won week and the used-up objective together", async () => {
      expect(await repository.save(owner, version, { weeks: [won], objectives: [done], completion: completion("c1") })).toBe("saved");
      const saved = await repository.read(owner);
      expect(saved.completions).toEqual([completion("c1")]);
      expect(saved.weeks).toEqual([won]);
      expect(saved.objectives).toEqual(roadmap.objectives.map((each) => (each.id === done.id ? done : each)));
    });

    test("changes the notes of one completion, and nothing else about it", async () => {
      await repository.save(owner, version, { weeks: [won], completion: completion("c1") });
      await repository.save(owner, version + 1, { completion: completion("c2") });
      const noted: Completion = { ...completion("c1"), note: null, proofs: [{ type: "note", text: "Went with the first one" }] };
      await repository.save(owner, version + 2, { noted: { ...noted, title: "Another title" } });
      expect((await repository.read(owner)).completions).toEqual([noted, completion("c2")]);
    });

    test("keeps an upload until a completion uses it", async () => {
      const other: FileProof = { type: "audio", file: must(parseFileRef("file-2")), originalName: "b.wav", size: 5, waveform: null };
      const used: FileProof = { ...other, file, originalName: "a.wav" };
      await repository.save(owner, version, { upload: used });
      await repository.save(owner, version + 1, { upload: other });
      expect((await repository.read(owner)).uploads).toEqual([used, other]);
      await repository.save(owner, version + 2, { weeks: [won], completion: completion("c1") });
      expect((await repository.read(owner)).uploads).toEqual([other]);
    });

    test("saves tracks and their steps, in the order they were started", async () => {
      const step: Objective = { ...bounce, id: must(parseObjectiveId("step")), position: 99, trackId: track("b", "current").id, trackStep: "mix" };
      await repository.save(owner, version, { tracks: [track("b", "current")], objectives: [step] });
      await repository.save(owner, version + 1, { tracks: [track("b", "set_aside"), track("a", "current")] });
      const saved = await repository.read(owner);
      expect(saved.tracks).toEqual([track("b", "set_aside"), track("a", "current")]);
      expect(saved.objectives.at(-1)).toEqual(step);
      expect((await repository.read(stranger)).tracks).toEqual([]);
    });

    test("saves a spinner's lists and latest spin, each of which can be missing", async () => {
      const day = must(parseLocalDate("2027-01-05"));
      const spin = { day, idea: "Trap", tempo: 140, twist: "No hi-hats", isRespin: false };
      const lists: SpinnerLists = { ideas: [{ name: "Trap", tempo: { slowest: 130, fastest: 150 } }, { name: "Rap", tempo: null }], twists: ["Mono"] };
      const loop: Spinner = { type: "loop", ownerId: owner, lists: null, spin };
      const sound: Spinner = { type: "sound", ownerId: owner, lists, spin: null };
      await repository.save(owner, version, { spinners: [sound, loop] });
      expect((await repository.read(owner)).spinners).toEqual([loop, sound]);
      expect((await repository.read(stranger)).spinners).toEqual([]);
      const changed: Spinner = { ...loop, lists, spin: { ...spin, tempo: null, isRespin: true } };
      await repository.save(owner, version + 1, { spinners: [changed] });
      expect((await repository.read(owner)).spinners).toEqual([changed, sound]);
    });

    test("finds a shared completion by its link alone, until sharing stops", async () => {
      const share = (id: string): Share => ({ id: must(parseShareId(id)), ownerId: owner, completionId: completionId("c1") });
      const step: Objective = { ...distributor, trackStep: "mix" };
      await repository.save(owner, version, { weeks: [won], objectives: [step], completion: completion("c1") });
      expect(await repository.readShared(share("s1").id)).toBeNull();
      await repository.save(owner, version + 1, { share: share("s1") });
      expect((await repository.read(owner)).shares).toEqual([share("s1")]);
      expect((await repository.read(stranger)).shares).toEqual([]);
      expect(await repository.readShared(share("s1").id)).toEqual({ completion: completion("c1"), step: "mix" });
      expect(await repository.readShared(share("s2").id)).toBeNull();

      // A removed objective keeps its history, so its links keep working too.
      await repository.save(owner, version + 2, { removed: [step] });
      expect(await repository.readShared(share("s1").id)).not.toBeNull();
      await expect(repository.save(owner, version + 3, { share: share("s2") })).rejects.toThrow();
      await repository.save(owner, version + 3, { unshared: completionId("c1") });
      expect(await repository.readShared(share("s1").id)).toBeNull();
      expect((await repository.read(owner)).shares).toEqual([]);
    });

    test("keeps rests of tracks and sketches until they end, one for each song", async () => {
      const day = (text: string) => must(parseLocalDate(text));
      const rest = (id: string, subject: Rest["subject"]): Rest => ({
        id: must(parseRestId(id)), ownerId: owner, subject, setDownOn: day("2027-01-05"), backOn: day("2027-01-12"), note: null, nudged: false,
      });
      const song = track("a", "set_aside");
      const ofTrack = rest("r1", { type: "track", track: song.id });
      const ofSketch = rest("r2", { type: "sketch", completion: completionId("c1"), title: "Rain loop" });
      await repository.save(owner, version, { weeks: [won], completion: completion("c1"), tracks: [song], rests: [ofTrack, ofSketch] });
      expect((await repository.read(owner)).rests).toEqual([ofTrack, ofSketch]);
      expect((await repository.read(stranger)).rests).toEqual([]);

      const longer: Rest = { ...ofTrack, backOn: day("2027-01-26"), note: "Drop", nudged: true };
      await repository.save(owner, version + 1, { rests: [longer] });
      expect((await repository.read(owner)).rests).toEqual([longer, ofSketch]);
      await expect(repository.save(owner, version + 2, { rests: [{ ...ofSketch, id: must(parseRestId("r3")) }] })).rejects.toThrow();

      const grown: Track = { ...track("b", "current"), startedFrom: completionId("c1") };
      await repository.save(owner, version + 2, { tracks: [grown], ended: [ofSketch.id] });
      expect(await repository.read(owner)).toMatchObject({ rests: [longer], tracks: [song, grown] });
    });

    test("keeps devices with their latest keys until they are gone", async () => {
      const device = (path: string, secret = "s"): Device => ({
        ownerId: owner, address: must(parseDeviceAddress(`https://web.push.apple.com/${path}`)), publicKey: "p", secret,
      });
      await repository.save(owner, version, { device: device("a") });
      await repository.save(owner, version + 1, { device: device("b") });
      await repository.save(owner, version + 2, { device: device("a", "new") });
      expect((await repository.read(owner)).devices).toEqual([device("a", "new"), device("b")]);
      expect((await repository.read(stranger)).devices).toEqual([]);
      await repository.save(owner, version + 3, { goneDevices: [device("a").address] });
      expect((await repository.read(owner)).devices).toEqual([device("b")]);
    });

    test("remembers the last reminder, through other saves and for this owner only", async () => {
      await repository.save(owner, version, { remindedOn: must(parseLocalDate("2027-01-07")) });
      await repository.save(owner, version + 1, { weeks: [week] });
      expect((await repository.read(owner)).remindedOn).toBe("2027-01-07");
      expect((await repository.read(stranger)).remindedOn).toBeNull();
      await repository.save(owner, version + 2, { remindedOn: must(parseLocalDate("2027-01-10")) });
      expect((await repository.read(owner)).remindedOn).toBe("2027-01-10");
    });

    test("refuses a second current track", async () => {
      await repository.save(owner, version, { tracks: [track("a", "current")] });
      await expect(repository.save(owner, version + 1, { tracks: [track("b", "current")] })).rejects.toThrow();
      expect((await repository.read(owner)).tracks).toEqual([track("a", "current")]);
    });

    test("keeps a removed objective apart, with its history, until it is put back", async () => {
      await repository.save(owner, version, { weeks: [won], completion: completion("c1") });
      await repository.save(owner, version + 1, { removed: [distributor] });
      const saved = await repository.read(owner);
      expect(saved.removed).toEqual([distributor]);
      expect(saved.objectives).toEqual(roadmap.objectives.filter((each) => each.id !== distributor.id));
      expect(saved.completions).toEqual([completion("c1")]);
      expect((await repository.read(stranger)).removed).toEqual([]);
      await repository.save(owner, version + 2, { objectives: [distributor] });
      expect(await repository.read(owner)).toMatchObject({ removed: [], objectives: roadmap.objectives });
    });

    test("replaces a week's status, menu and what it offered", async () => {
      await repository.save(owner, version, { weeks: [week] });
      const changed: Week = { ...week, status: "missed", menu: [bounce.id], offered: [bounce.id] };
      await repository.save(owner, version + 1, { weeks: [changed] });
      expect((await repository.read(owner)).weeks).toEqual([changed]);
    });

    test("the last of two versions of a week in one save wins", async () => {
      await repository.save(owner, version, { weeks: [week, { ...week, menu: [bounce.id] }] });
      expect((await repository.read(owner)).weeks).toEqual([{ ...week, menu: [bounce.id] }]);
    });

    test("every save changes the version, whatever it saves", async () => {
      const versions = [version];
      for (const changes of [{ weeks: [week] }, { objectives: [done] }, { completion: completion("c1") }]) {
        await repository.save(owner, versions.at(-1) ?? 0, changes);
        versions.push((await repository.read(owner)).version);
      }
      expect(new Set(versions).size).toBe(4);
    });

    test("saves nothing if something else was saved first", async () => {
      await repository.save(owner, version, { objectives: [{ ...idea, title: "Changed" }] });
      const before = await repository.read(owner);
      const late = { weeks: [won], objectives: [done], completion: completion("c1") };
      expect(await repository.save(owner, version, late)).toBe("changed_elsewhere");
      expect(await repository.read(owner)).toEqual(before);
    });

    test("only one of two saves at the same moment succeeds", async () => {
      const results = await Promise.all([
        repository.save(owner, version, { weeks: [week] }),
        repository.save(owner, version, { weeks: [{ ...week, menu: [bounce.id] }] }),
      ]);
      expect(results.toSorted()).toEqual(["changed_elsewhere", "saved"]);
    });

    test("saves nothing if part of it fails, and still works afterwards", async () => {
      await repository.save(owner, version, { weeks: [won], completion: completion("c1") });
      const before = await repository.read(owner);
      const repeated = { weeks: [open("2027-W02")], objectives: [done], completion: completion("c1") };
      await expect(repository.save(owner, before.version, repeated)).rejects.toThrow();
      expect(await repository.read(owner)).toEqual(before);
      expect(await repository.save(owner, before.version, { weeks: [open("2027-W02")] })).toBe("saved");
    });

    test("returns weeks in time order, and completions in the order they were completed", async () => {
      await repository.save(owner, version, { weeks: [open("2027-W10"), open("2027-W02"), open("2026-W53"), week] });
      await repository.save(owner, version + 1, { completion: completion("b", "2027-01-07T00:00:00Z") });
      await repository.save(owner, version + 2, { completion: completion("a", "2027-01-08T00:00:00Z") });
      await repository.save(owner, version + 3, { completion: completion("c", "2027-01-06T00:00:00Z") });
      const saved = await repository.read(owner);
      expect(saved.weeks.map((each) => each.id)).toEqual(["2026-W53", "2027-W01", "2027-W02", "2027-W10"]);
      expect(saved.completions.map((each) => each.id)).toEqual(["c", "b", "a"]);
    });
  });
}
