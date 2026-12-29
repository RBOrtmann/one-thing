import {
  addDevice, chooseTrack, completeWithProof, getThisWeek, letItGo, letItRest, pickUp, removeObjective, renameTrack, restLonger, sendNudges, startTrack, uploadFile,
  type Nudge, type ProofDependencies, type RestDependencies, type RestError, type Result, type TrackDependencies,
} from "@one-thing/domain";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import {
  CompletionIdText, DeviceAddressText, FakeClock, listArchive, ObjectiveIdText, OwnerIdText, randomIds, RestIdText, seedRoadmap, TimeZoneText, TrackIdText,
} from "../src/index.ts";
import { LocalProofStorage, SqliteRepository } from "../src/local.ts";
import { bytes } from "./proof-storage-contract.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const folder = mkdtempSync(join(tmpdir(), "one-thing-rest-"));
let clock: FakeClock;
let deps: ProofDependencies & TrackDependencies & RestDependencies;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z"); // a Tuesday, at 10 in the morning
  deps = {
    repository, clock, listArchive, ids: randomIds, storage: new LocalProofStorage(folder),
    timeZone: TimeZoneText.parse("America/New_York"),
  };
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const look = async () => must(await getThisWeek(deps, owner));
const code = (result: Result<null, RestError>) => (result.ok ? null : result.error.code);
const complete = async (objective: string) => {
  const file = must(await uploadFile(deps, owner, { name: "a.mp3", size: 3, content: bytes("ID3") }));
  must(await completeWithProof(deps, owner, {
    objectiveId: ObjectiveIdText.parse(objective), note: "", proofs: [{ type: "upload", file: file.file, waveform: null }],
  }));
  const made = (await deps.repository.read(owner)).completions.at(-1);
  if (made === undefined) throw new Error("expected a completion");
  return made.id;
};
const restSketch = async (title = "Rain loop", weeks: 1 | 2 = 1, note = "") => {
  await look();
  const completion = await complete("new-idea");
  const result = await letItRest(deps, owner, { song: { type: "completion", completion, title }, weeks, note });
  return { completion, result };
};
const startNight = async () => {
  must(await startTrack(deps, owner, { title: "Night Drive", kind: "remix", from: "arrange" }));
  const track = (await deps.repository.read(owner)).tracks.at(-1);
  if (track === undefined) throw new Error("expected a track");
  return track.id;
};
const only = async () => {
  const [first, ...others] = (await look()).rests;
  if (first === undefined || others.length > 0) throw new Error("expected one rest");
  return first;
};

describe("letting a sketch rest", () => {
  test("lists it with its days, its sound and its note until it is ready", async () => {
    const { completion, result } = await restSketch("  Rain   loop ", 1, " Try it slower ");
    must(result);
    expect(await only()).toMatchObject({
      title: "Rain loop", isReady: false, rested: 0, days: 7, latest: { id: completion }, objective: { id: "new-idea" },
      rest: { setDownOn: "2027-01-05", backOn: "2027-01-12", note: "Try it slower" },
    });
    clock.set("2027-01-12T04:00:00Z"); // still Monday evening here
    expect(await only()).toMatchObject({ isReady: false, rested: 6 });
    clock.set("2027-01-12T06:00:00Z");
    expect(await only()).toMatchObject({ isReady: true, rested: 7 });
    clock.set("2027-01-04T15:00:00Z"); // as if the clock had been wrong
    expect(await only()).toMatchObject({ isReady: false, rested: 0 });
    clock.set("2027-02-12T06:00:00Z");
    expect(await only()).toMatchObject({ isReady: true, rested: 7, days: 7 });
  });

  test("is offered on what I finished this week, once there is a sound to come back to", async () => {
    await look();
    const option = async () => (await look()).menu.find((each) => each.objective.id === "new-idea")?.rest;
    expect(await option()).toBeNull();
    const completion = await complete("new-idea");
    expect(await option()).toEqual({ type: "can_rest", track: null });
    must(await letItRest(deps, owner, { song: { type: "completion", completion, title: "Rain" }, weeks: 2, note: "" }));
    expect(await option()).toMatchObject({ type: "resting", rest: { backOn: "2027-01-19" } });
  });

  test("stays listed after its objective is taken off the roadmap", async () => {
    await restSketch();
    must(await removeObjective(deps, owner, ObjectiveIdText.parse("new-idea")));
    expect(await only()).toMatchObject({ title: "Rain loop", objective: { id: "new-idea" } });
  });

  test("puts the ones that are ready first, then whichever is back soonest", async () => {
    for (const [title, weeks] of [["Two", 2], ["One", 1]] as const) must((await restSketch(title, weeks)).result);
    expect((await look()).rests.map((each) => each.title)).toEqual(["One", "Two"]);
  });

  test("refuses what can't rest", async () => {
    const { completion, result } = await restSketch(" ");
    expect(code(result)).toBe("title_required");
    const rest = (title: string, note = "") => letItRest(deps, owner, { song: { type: "completion", completion, title }, weeks: 1, note });
    expect(code(await rest("a".repeat(81)))).toBe("title_too_long");
    expect(code(await rest("Rain", "a".repeat(5001)))).toBe("note_too_long");
    must(await rest("Rain"));
    expect(code(await rest("Rain again"))).toBe("already_resting");
    const unknown = { type: "completion", completion: CompletionIdText.parse("nope"), title: "A" } as const;
    expect(code(await letItRest(deps, owner, { song: unknown, weeks: 1, note: "" }))).toBe("completion_unknown");
    const track = { type: "track", track: TrackIdText.parse("nope") } as const;
    expect(code(await letItRest(deps, owner, { song: track, weeks: 1, note: "" }))).toBe("track_unknown");
  });

  test("refuses something without a sound", async () => {
    const { week } = await look();
    const { version } = await deps.repository.read(owner);
    const completion = CompletionIdText.parse("c1");
    await deps.repository.save(owner, version, { completion: {
      id: completion, ownerId: owner, weekId: week.id, objectiveId: ObjectiveIdText.parse("new-idea"), title: "A", kind: "ableton",
      countsAsAbleton: true, completedAt: clock.now(), note: null, proofs: [{ type: "note", text: "Did it" }],
    } });
    expect(code(await letItRest(deps, owner, { song: { type: "completion", completion, title: "A" }, weeks: 1, note: "" }))).toBe("nothing_to_rest");
    expect((await look()).menu.find((each) => each.completion?.id === completion)?.rest).toBeNull();
  });
});

describe("letting a track rest", () => {
  test("sets it aside, and picking it up makes it current again", async () => {
    const track = await startNight();
    expect((await look()).menu[0]?.objective.trackId).toBe(track);
    must(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }));
    expect((await look()).menu.some((each) => each.objective.trackId === track)).toBe(false);
    expect((await look()).tracks[0]?.track.status).toBe("set_aside");
    const { rest, title, latest, objective } = await only();
    expect({ title, latest, step: objective.trackStep }).toEqual({ title: "Night Drive", latest: null, step: "arrange" });

    must(await startTrack(deps, owner, { title: "Other", kind: "original", from: "mix" }));
    must(await pickUp(deps, owner, rest.id, null));
    const after = await look();
    expect(after.rests).toEqual([]);
    expect(after.tracks.map((each) => [each.track.title, each.track.status])).toEqual([["Night Drive", "current"], ["Other", "set_aside"]]);
    expect(after.menu[0]?.objective.trackId).toBe(track);
  });

  test("happens from a finished step too, and shows that step's sound", async () => {
    const track = await startNight();
    const step = (await look()).menu[0]?.objective.id ?? "";
    const completion = await complete(step);
    must(await letItRest(deps, owner, { song: { type: "completion", completion, title: "" }, weeks: 1, note: "" }));
    expect(await only()).toMatchObject({ title: "Night Drive", latest: { id: completion }, rest: { subject: { type: "track", track } } });
    expect(code(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }))).toBe("already_resting");
    must(await renameTrack(deps, owner, track, "Day Drive"));
    expect((await only()).title).toBe("Day Drive");
  });

  test("isn't offered on a finished step once the track is released", async () => {
    const track = await startNight();
    const step = (await look()).menu[0]?.objective.id ?? "";
    const completion = await complete(step);
    const option = async () => (await look()).menu.find((each) => each.completion?.id === completion)?.rest;
    expect(await option()).toMatchObject({ type: "can_rest", track: { id: track } });
    const { version, tracks } = await deps.repository.read(owner);
    await deps.repository.save(owner, version, { tracks: tracks.map((each) => ({ ...each, status: "released" })) });
    expect(await option()).toBeNull();
    expect(code(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }))).toBe("track_unknown");
  });

  test("leaves the track I'm finishing alone when another one rests", async () => {
    await startNight();
    const completion = await complete((await look()).menu[0]?.objective.id ?? "");
    must(await startTrack(deps, owner, { title: "Other", kind: "original", from: "mix" }));
    must(await letItRest(deps, owner, { song: { type: "completion", completion, title: "" }, weeks: 1, note: "" }));
    const { tracks, menu, rests } = await look();
    expect(tracks.map((each) => [each.track.title, each.track.status])).toEqual([["Night Drive", "set_aside"], ["Other", "current"]]);
    expect(menu.some((each) => each.title.includes("“Other”"))).toBe(true);
    expect(rests.map((each) => each.title)).toEqual(["Night Drive"]);
  });

  test("shows the latest sound of several finished steps", async () => {
    const track = await startNight();
    await complete((await look()).menu[0]?.objective.id ?? "");
    clock.set("2027-01-12T15:00:00Z");
    const latest = await complete((await look()).menu[0]?.objective.id ?? "");
    must(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }));
    expect(await only()).toMatchObject({ latest: { id: latest }, objective: { trackStep: "mix" } });
  });

  test("skips a finished step without a sound, and names the step it needs next when there is no sound at all", async () => {
    const track = await startNight();
    must(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }));
    const { version, objectives } = await deps.repository.read(owner);
    const arrange = objectives.find((each) => each.trackId === track);
    if (arrange === undefined) throw new Error("expected a step");
    await deps.repository.save(owner, version, {
      objectives: [{ ...arrange, progress: "done" }],
      completion: {
        id: CompletionIdText.parse("c1"), ownerId: owner, weekId: (await look()).week.id, objectiveId: arrange.id, title: "A", kind: "ableton",
        countsAsAbleton: true, completedAt: clock.now(), note: null, proofs: [{ type: "note", text: "Did it" }],
      },
    });
    expect(await only()).toMatchObject({ latest: null, objective: { trackStep: "mix" } });
  });

  test("isn't something to come back to once the track is released", async () => {
    const track = await startNight();
    must(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }));
    const { rest } = await only();
    const { version, tracks } = await deps.repository.read(owner);
    await deps.repository.save(owner, version, { tracks: tracks.map((each) => ({ ...each, status: "released" })) });
    expect((await look()).rests).toEqual([]);
    expect(code(await pickUp(deps, owner, rest.id, null))).toBe("track_unknown");
  });

  test("goes on when I choose a different track", async () => {
    const track = await startNight();
    must(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }));
    must(await startTrack(deps, owner, { title: "Other", kind: "original", from: "mix" }));
    const other = (await deps.repository.read(owner)).tracks.at(-1)?.id ?? null;
    must(await chooseTrack(deps, owner, null));
    must(await chooseTrack(deps, owner, other));
    expect((await only()).title).toBe("Night Drive");
  });

  test("ends when I choose the track myself", async () => {
    const track = await startNight();
    must(await letItRest(deps, owner, { song: { type: "track", track }, weeks: 1, note: "" }));
    must(await chooseTrack(deps, owner, track));
    expect((await look()).rests).toEqual([]);
  });
});

describe("when it's back", () => {
  test("a sketch becomes the track I'm finishing, and what grew from it rests as that track", async () => {
    const { completion } = await restSketch();
    const { rest } = await only();
    expect(code(await pickUp(deps, owner, rest.id, null))).toBe("step_required");
    must(await pickUp(deps, owner, rest.id, { kind: "remix", from: "mix" }));
    const { tracks, rests, menu } = await look();
    expect(rests).toEqual([]);
    expect(tracks).toMatchObject([{ track: { title: "Rain loop", kind: "remix", status: "current", startedFrom: completion } }]);
    expect(menu.find((each) => each.completion?.id === completion)?.rest).toMatchObject({ type: "can_rest", track: { title: "Rain loop" } });
    must(await letItRest(deps, owner, { song: { type: "completion", completion, title: "" }, weeks: 1, note: "" }));
    expect((await only()).rest.subject.type).toBe("track");
  });

  test("resting longer starts again from today, with the note as it is now", async () => {
    must((await restSketch("Rain", 1, "Old")).result);
    clock.set("2027-01-13T15:00:00Z");
    const { rest } = await only();
    must(await restLonger(deps, owner, rest.id, { weeks: 2, note: "New" }));
    expect(await only()).toMatchObject({ isReady: false, rested: 0, days: 14, rest: { id: rest.id, backOn: "2027-01-27", note: "New" } });
  });

  test("a day ends at midnight here, so an evening counts as today", async () => {
    clock.set("2027-01-06T02:00:00Z"); // 9 PM on January 5
    must((await restSketch()).result);
    const { rest } = await only();
    expect([rest.setDownOn, rest.backOn]).toEqual(["2027-01-05", "2027-01-12"]);
    clock.set("2027-01-13T02:00:00Z"); // 9 PM on January 12
    must(await restLonger(deps, owner, rest.id, { weeks: 1, note: "" }));
    expect((await only()).rest).toMatchObject({ setDownOn: "2027-01-12", backOn: "2027-01-19" });
  });

  test("letting it go only ends the rest", async () => {
    const { completion } = await restSketch();
    const { rest } = await only();
    must(await letItGo(deps, owner, rest.id));
    expect((await look()).rests).toEqual([]);
    expect((await deps.repository.read(owner)).completions.map((each) => each.id)).toEqual([completion]);
    const gone = RestIdText.parse(rest.id);
    for (const result of [
      await letItGo(deps, owner, gone), await pickUp(deps, owner, gone, null), await restLonger(deps, owner, gone, { weeks: 1, note: "" }),
    ]) expect(code(result)).toBe("rest_unknown");
  });
});

describe("the nudge", () => {
  const phone = DeviceAddressText.parse("https://web.push.apple.com/phone");
  const mac = DeviceAddressText.parse("https://web.push.apple.com/mac");
  const signUp = async (...addresses: (typeof phone)[]) => {
    for (const address of addresses) {
      const { version } = await deps.repository.read(owner);
      await deps.repository.save(owner, version, { device: { ownerId: owner, address, publicKey: "key", secret: "secret" } });
    }
  };
  /** Runs the hourly check, with devices that answer as told. */
  const check = async (at: string, answer: (address: string) => "sent" | "gone" | "failed" = () => "sent", meanwhile = () => Promise.resolve()) => {
    clock.set(at);
    const sent: { to: string; nudge: Nudge }[] = [];
    await sendNudges({ ...deps, notifier: {
      send: async (device, nudge) => {
        sent.push({ to: device.address, nudge });
        await meanwhile();
        return answer(device.address);
      },
    } }, owner);
    return sent;
  };
  const due = "2027-01-12T23:00:00Z"; // 6 PM on the day it is back

  test("comes once, at 6 PM on the day, on every device", async () => {
    await signUp(phone, mac);
    await restSketch();
    expect(await check("2027-01-11T23:00:00Z")).toEqual([]);
    expect(await check("2027-01-12T22:59:00Z")).toEqual([]);
    const { rest } = await only();
    const sent = await check(due);
    expect(sent.map((each) => each.to).toSorted()).toEqual([mac, phone]);
    expect(sent[0]?.nudge).toEqual({
      rest: rest.id, title: "Rain loop is ready", body: "You set this down a week ago. Your ears are fresh, go have a listen.", hours: 24,
    });
    expect(await check("2027-01-13T00:00:00Z")).toEqual([]);
    expect(await check("2027-01-13T23:00:00Z")).toEqual([]);
  });

  test("keeps to 6 PM when the clocks change", async () => {
    await signUp(phone);
    clock.set("2027-03-10T15:00:00Z");
    await restSketch(); // back on March 17, after the change on March 14
    expect(await check("2027-03-17T21:00:00Z")).toEqual([]);
    expect(await check("2027-03-17T22:00:00Z")).toHaveLength(1);
  });

  test("is tried again until a device takes it, but not at night", async () => {
    await signUp(phone);
    await restSketch();
    expect(await check(due, () => "failed")).toHaveLength(1);
    expect(await check("2027-01-13T02:00:00Z", () => "failed")).toHaveLength(1);
    expect(await check("2027-01-13T03:00:00Z")).toEqual([]);
    expect(await check("2027-01-13T23:00:00Z")).toHaveLength(1);
    expect(await check("2027-01-14T00:00:00Z")).toEqual([]);
  });

  test("waits for a device, and forgets one that is gone", async () => {
    await restSketch();
    expect(await check(due)).toEqual([]);
    await signUp(phone, mac);
    expect(await check(due, (address) => (address === mac ? "gone" : "sent"))).toHaveLength(2);
    expect((await deps.repository.read(owner)).devices.map((each) => each.address)).toEqual([phone]);
  });

  test("comes again after more rest, even if I asked for it while the first was being sent", async () => {
    await signUp(phone);
    await restSketch();
    const { rest } = await only();
    expect(await check(due, () => "sent", async () => {
      must(await restLonger(deps, owner, rest.id, { weeks: 1, note: "" }));
    })).toHaveLength(1);
    expect(await check("2027-01-19T23:00:00Z")).toHaveLength(1);
  });

  test("says how long it has really been", async () => {
    await signUp(phone);
    await restSketch();
    await restSketch("Two", 2);
    const bodies = async (at: string) => (await check(at)).map((each) => each.nudge.body.split(".")[0]);
    expect(await bodies("2027-01-13T23:00:00Z")).toEqual(["You set this down 8 days ago"]);
    expect(await bodies("2027-01-19T23:00:00Z")).toEqual(["You set this down 2 weeks ago"]);
  });

  test("remembers a device once, with its newest keys", async () => {
    must(await addDevice(deps, owner, { address: phone, publicKey: "key", secret: "secret" }));
    const { version } = await deps.repository.read(owner);
    must(await addDevice(deps, owner, { address: phone, publicKey: "key", secret: "secret" }));
    expect((await deps.repository.read(owner)).version).toBe(version);
    must(await addDevice(deps, owner, { address: phone, publicKey: "key 2", secret: "secret 2" }));
    expect((await deps.repository.read(owner)).devices).toEqual([{ ownerId: owner, address: phone, publicKey: "key 2", secret: "secret 2" }]);
  });

  test("forgets the only device once it is gone", async () => {
    await signUp(phone);
    await restSketch();
    expect(await check(due, () => "gone")).toHaveLength(1);
    expect((await deps.repository.read(owner)).devices).toEqual([]);
    // The song wasn't announced, so the next device still hears of it.
    await signUp(mac);
    expect(await check(due)).toHaveLength(1);
  });

  test("comes once more when a song I was told about rests longer", async () => {
    await signUp(phone);
    await restSketch();
    expect(await check(due)).toHaveLength(1);
    must(await restLonger(deps, owner, (await only()).rest.id, { weeks: 1, note: "" }));
    expect(await check("2027-01-13T23:00:00Z")).toEqual([]);
    expect(await check("2027-01-19T23:00:00Z")).toHaveLength(1);
    expect(await check("2027-01-20T00:00:00Z")).toEqual([]);
  });

  test("doesn't come for a song I picked up", async () => {
    await signUp(phone);
    await restSketch();
    must(await pickUp(deps, owner, (await only()).rest.id, { kind: "original", from: "arrange" }));
    expect(await check(due)).toEqual([]);
  });
});
