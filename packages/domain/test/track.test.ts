import { describe, expect, test } from "vitest";
import {
  offerableObjectives, parseTrackId, parseWebLink, proposeMenu, releases, roadmapStepsCovered, roadmapStepsFinishedBy, stepObjectives,
  type Completion, type MenuRequest, type MonthId, type Objective, type Track, type TrackStep,
} from "../src/index.ts";
import { completionId, milestone, must, objective, objectiveId, owner, setup, week, zone } from "./build.ts";

const track = (id: string, changes: Partial<Track> = {}): Track => ({
  id: must(parseTrackId(id)), ownerId: owner, title: "Night Drive", kind: "original", status: "current", startedFrom: null, ...changes,
});
const night = track("night");
const steps = (of: Track, from: TrackStep = "arrange") => stepObjectives(of, from, 100, (step) => objectiveId(`${of.id}-${step}`));
const finish = (objectives: readonly Objective[], ...ids: string[]) =>
  objectives.map((each): Objective => (ids.includes(each.id) ? { ...each, progress: "done" } : each));
const ids = (objectives: Iterable<Objective>) => [...objectives].map((each) => each.id);

const first = milestone("first", 1);
const second = milestone("second", 2);
const milestones = [first, second];
const short = objective("short", { progress: "to_do", milestoneId: first.id, trackStep: "arrange", position: 1 });
const post = objective("post", {
  kind: "publish", progress: "to_do", milestoneId: first.id, trackStep: "publish", position: 2, prerequisites: [short.id],
});
const start = objective("start", { progress: "to_do", milestoneId: second.id, position: 3 });
const arrange = objective("arrange", {
  progress: "to_do", milestoneId: second.id, trackStep: "arrange", position: 4, prerequisites: [start.id],
});
const master = objective("master", {
  progress: "to_do", milestoneId: second.id, trackStep: "master", position: 5, prerequisites: [arrange.id],
});
const roadmap = [short, post, start, arrange, master];
const idea = objective("idea", { position: 10 });
const sounds = objective("sounds", { position: 11 });
const bounce = objective("bounce", { size: "tiny", position: 12 });
const handles = setup("handles", { milestoneId: second.id, position: 13 });
const everything = [...roadmap, idea, sounds, bounce, handles];

describe("the steps of a track", () => {
  test("go in order from where the track is, and only publishing takes a link", () => {
    const made = steps(night, "master");
    expect(made.map((each) => [each.title, each.kind, each.countsAsAbleton, each.acceptedProofs])).toEqual([
      ["Export the final master of “Night Drive”", "ableton", true, ["audio"]],
      ["Publish “Night Drive”", "publish", false, ["link"]],
    ]);
    expect(ids(offerableObjectives(made, [night]))).toEqual(["night-master"]);
    expect(ids(offerableObjectives(finish(made, "night-master"), [night]))).toEqual(["night-publish"]);
  });

  test("are offered only while the track is current", () => {
    const all = [idea, ...steps(night)];
    expect(ids(offerableObjectives(all, [{ ...night, status: "set_aside" }]))).toEqual(["idea"]);
    expect(ids(offerableObjectives(all, [{ ...night, status: "set_aside" }, track("other")]))).toEqual(["idea"]);
  });
});

describe("the menu with a current track", () => {
  const propose = (changes: Partial<MenuRequest> = {}) =>
    ids(must(proposeMenu({
      mode: "mixed", objectives: [...everything, ...steps(night)], milestones, tracks: [night], lastOffered: new Map(), ...changes,
    })));

  test("starts with its next step, instead of a new idea or the same work from the roadmap", () => {
    expect(propose()).toEqual(["night-arrange", "idea", "bounce", "handles"]);
  });

  test("keeps offering the same step until it is done", () => {
    const lastOffered = new Map([[objectiveId("night-arrange"), week("2027-W01")]]);
    expect(propose({ lastOffered })).toContain("night-arrange");
    expect(propose({ objectives: finish([...everything, ...steps(night)], "night-arrange") })[0]).toBe("night-mix");
  });

  test("still offers the roadmap's step beside a remix, which can't finish it", () => {
    expect(propose({ tracks: [{ ...night, kind: "remix" }] })).toEqual(["night-arrange", "short", "bounce", "handles"]);
  });

  test("offers publishing in any week but an Ableton-only one", () => {
    const objectives = [...everything, ...steps(night, "publish")];
    expect(propose({ objectives })).toContain("night-publish");
    expect(propose({ objectives, mode: "short" })).toContain("night-publish");
    expect(propose({ objectives, mode: "ableton_only" })).not.toContain("night-publish");
  });
});

describe("roadmap steps a track finishes", () => {
  const finished = (step: TrackStep, objectives: readonly Objective[] = roadmap, of = night) =>
    ids(roadmapStepsFinishedBy(step, of, { objectives, milestones }));

  test("are the matching ones in the stage I have reached", () => {
    expect(finished("arrange")).toEqual(["short"]);
    expect(finished("mix", finish(roadmap, "short"))).toEqual([]);
    expect(finished("publish", finish(roadmap, "short"))).toEqual(["post"]);
  });

  test("include the earlier ones when the track started partway", () => {
    expect(finished("publish")).toEqual(["short", "post"]);
  });

  test("wait for what the roadmap asks for first", () => {
    const reached = finish(roadmap, "short", "post");
    expect(finished("master", reached)).toEqual([]);
    expect(finished("master", finish(reached, "start"))).toEqual(["arrange", "master"]);
  });

  test("are none for a remix", () => {
    expect(finished("publish", roadmap, { ...night, kind: "remix" })).toEqual([]);
  });

  test("are known ahead, for the current track only", () => {
    const covered = (tracks: readonly Track[]) => [...roadmapStepsCovered(tracks, { objectives: [...roadmap, ...steps(night)], milestones })];
    expect(covered([night])).toEqual(["short", "post"]);
    expect(covered([{ ...night, status: "set_aside" }])).toEqual([]);
    expect(covered([])).toEqual([]);
  });
});

describe("releases", () => {
  const zoned = zone("America/New_York");
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- a month written out by hand
  const january = "2027-01" as MonthId;
  const published = (id: string, inWeek: string, at: string, url: string, changes: Partial<Completion> = {}): Completion => ({
    id: completionId(id), ownerId: owner, weekId: week(inWeek), objectiveId: objectiveId("night-publish"), title: "Publish",
    kind: "publish", countsAsAbleton: false, completedAt: new Date(at), note: null,
    proofs: [{ type: "link", url: must(parseWebLink(url)) }], ...changes,
  });
  const look = (...completions: Completion[]) =>
    releases({ completions, objectives: [...steps(night), post], tracks: [night] }, january, zoned);

  test("start empty", () => {
    expect(look()).toEqual({ last: null, onSoundCloudThisMonth: false });
  });

  test("name the last one, on the day it was there", () => {
    const early = published("a", "2027-W01", "2027-01-05T15:00:00Z", "https://soundcloud.com/example-artist/one");
    const late = published("b", "2027-W02", "2027-01-15T03:00:00Z", "https://open.spotify.com/track/2");
    expect(look(early, late)).toEqual({
      last: { title: "Night Drive", on: "2027-01-14", url: "https://open.spotify.com/track/2" }, onSoundCloudThisMonth: true,
    });
    expect(look({ ...early, objectiveId: post.id }).last?.title).toBeNull();
  });

  test.each([
    ["https://soundcloud.com/example-artist/one", true],
    ["https://on.soundcloud.com/abc", true],
    ["HTTPS://SoundCloud.com", true],
    ["https://notsoundcloud.com/one", false],
    ["https://soundcloud.com.example.org/one", false],
    ["https://example.org/soundcloud.com/", false],
  ])("%s on SoundCloud: %s", (url, expected) => {
    expect(look(published("a", "2027-W01", "2027-01-05T15:00:00Z", url)).onSoundCloudThisMonth).toBe(expected);
  });

  test("count in the month their week belongs to, like Ableton weeks", () => {
    const url = "https://soundcloud.com/example-artist/one";
    // W53 of 2026 has its Thursday in December, and W04 of 2027 in January.
    expect(look(published("a", "2026-W53", "2027-01-02T15:00:00Z", url)).onSoundCloudThisMonth).toBe(false);
    expect(look(published("a", "2027-W04", "2027-01-31T15:00:00Z", url)).onSoundCloudThisMonth).toBe(true);
  });

  test("don't include links that prove something else", () => {
    const handle = published("a", "2027-W01", "2027-01-05T15:00:00Z", "https://soundcloud.com/example-artist", { kind: "release_setup" });
    expect(look(handle)).toEqual({ last: null, onSoundCloudThisMonth: false });
  });
});
