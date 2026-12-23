import { describe, expect, test } from "vitest";
import {
  availableObjectives, menuProblems, milestoneStatuses, proposeMenu, type MenuRequest, type Objective,
} from "../src/index.ts";
import { milestone, must, objective, objectiveId, setup, week } from "./build.ts";

const first = milestone("first", 1);
const second = milestone("second", 2);
const idea = objective("idea", { position: 1 });
const sounds = objective("sounds", { position: 2 });
const remix = objective("remix", { position: 3 });
const bounce = objective("bounce", { size: "tiny", position: 4 });
const patch = objective("patch", { size: "tiny", position: 5 });
const distributor = setup("distributor", { milestoneId: first.id, position: 10 });
const handles = setup("handles", { milestoneId: first.id, position: 11 });
const joinPro = setup("join-pro", { milestoneId: second.id, position: 20 });
const publish = objective("publish", { kind: "publish", progress: "to_do", milestoneId: second.id, position: 21 });
const everything = [idea, sounds, remix, bounce, patch, distributor, handles, joinPro, publish];

const propose = (changes: Partial<MenuRequest> = {}): string[] =>
  must(
    proposeMenu({ mode: "mixed", objectives: everything, milestones: [first, second], tracks: [], lastOffered: new Map(), ...changes }),
  ).map((each) => each.id);
const done = (...finished: Objective[]) =>
  everything.map((each): Objective => (finished.includes(each) ? { ...each, progress: "done" } : each));

describe("proposing a menu", () => {
  test("offers Ableton, tiny and release setup objectives", () => {
    expect(propose()).toEqual(["idea", "sounds", "bounce", "distributor"]);
  });

  test("offers only Ableton objectives in an Ableton-only week", () => {
    expect(propose({ mode: "ableton_only" })).toEqual(["idea", "sounds", "remix", "bounce"]);
  });

  test("keeps offering Ableton and setup objectives when the month is short", () => {
    expect(propose({ mode: "short" })).toEqual(propose());
  });

  test("rotates to what was offered longest ago", () => {
    const lastOffered = new Map([
      [idea.id, week("2027-W02")],
      [sounds.id, week("2027-W01")],
      [bounce.id, week("2027-W02")],
      [distributor.id, week("2027-W02")],
    ]);
    expect(propose({ lastOffered })).toEqual(["remix", "sounds", "patch", "handles"]);
  });

  test("offers the current stage's next step, but not a later stage's", () => {
    const original = objective("original", { progress: "to_do", milestoneId: second.id, position: 0 });
    for (const mode of ["mixed", "ableton_only", "short"] as const) {
      const menu = propose({ mode, objectives: [original, ...everything] });
      expect(menu).toHaveLength(4);
      expect(menu).not.toContain("original");
      expect(menu).not.toContain("publish");
    }
    expect(propose({ objectives: done(distributor, handles) })).toEqual(["idea", "publish", "bounce", "join-pro"]);
  });

  test("leaves out setup once none remain", () => {
    expect(propose({ objectives: done(distributor, handles, joinPro, publish) })).toEqual(["idea", "sounds", "remix", "bounce"]);
  });

  test("offers an optional objective after the required ones", () => {
    const optional = setup("optional", { milestoneId: first.id, optional: true, position: 0 });
    expect(propose({ objectives: [optional, ...everything] })).toContain("distributor");
  });

  test("offers setup from the earliest stage first, even if a later stage's was offered longer ago", () => {
    const lastOffered = new Map([[distributor.id, week("2027-W02")], [handles.id, week("2027-W01")]]);
    expect(propose({ lastOffered })).toContain("handles");
    expect(propose({ lastOffered })).not.toContain("join-pro");
  });

  test("a later stage's optional setup waits for the current stage", () => {
    const optional = setup("optional", { milestoneId: second.id, optional: true, position: 0 });
    const lastOffered = new Map([[distributor.id, week("2027-W01")], [handles.id, week("2027-W02")]]);
    expect(propose({ objectives: [optional, ...everything], lastOffered })).toContain("distributor");
  });

  test("a skipped optional task takes turns with later setup instead of blocking it", () => {
    const optional = setup("optional", { milestoneId: first.id, optional: true, position: 12 });
    const objectives = [optional, ...done(distributor, handles)];
    expect(propose({ objectives })).toContain("join-pro");
    expect(propose({ objectives, lastOffered: new Map([[joinPro.id, week("2027-W01")]]) })).toContain("optional");
    const lastOffered = new Map([[joinPro.id, week("2027-W01")], [optional.id, week("2027-W02")]]);
    expect(propose({ objectives, lastOffered })).toContain("join-pro");
  });

  test("skipped optional tasks in different stages take turns", () => {
    const one = setup("one", { milestoneId: first.id, optional: true, position: 12 });
    const two = setup("two", { milestoneId: second.id, optional: true, position: 22 });
    const objectives = [one, two, ...done(distributor, handles, joinPro, publish)];
    expect(propose({ objectives })).toContain("one");
    expect(propose({ objectives, lastOffered: new Map([[one.id, week("2027-W01")]]) })).toContain("two");
  });

  test("offers a one-time Ableton objective that has no stage", () => {
    const extra = objective("extra", { progress: "to_do", position: 0 });
    expect(propose({ objectives: [extra, ...everything] })).toContain("extra");
  });

  test("a later stage's tiny setup doesn't replace the current stage's setup", () => {
    const laterTiny = setup("later-tiny", { size: "tiny", milestoneId: second.id, position: 0 });
    expect(propose({ objectives: [idea, sounds, remix, laterTiny, distributor] })).toEqual([
      "idea", "sounds", "distributor", "later-tiny",
    ]);
  });

  test("prefers the current stage's Ableton work to a later stage's when nothing else counts", () => {
    const now = objective("now", { progress: "to_do", milestoneId: first.id, position: 9 });
    const later = objective("later", { progress: "to_do", milestoneId: second.id, position: 0 });
    const tiny = setup("tiny", { size: "tiny", milestoneId: first.id });
    const menu = propose({ objectives: [later, now, tiny, distributor] });
    expect(menu).toContain("now");
    expect(menu).not.toContain("later");
  });

  test("follows the roadmap's order when nothing has been offered yet", () => {
    expect(propose({ objectives: everything.toReversed() })).toEqual(propose());
  });

  test("offers only one tiny objective when there are enough others", () => {
    const earlyTiny = objective("early-tiny", { size: "tiny", position: 0 });
    expect(propose({ objectives: [earlyTiny, ...everything] })).toEqual(["idea", "sounds", "early-tiny", "distributor"]);
  });

  test("finds a menu whenever a valid one exists", () => {
    const candidates = [
      idea, bounce, distributor, joinPro, publish,
      objective("later-ableton", { progress: "to_do", milestoneId: second.id }),
      setup("tiny-setup", { size: "tiny", milestoneId: first.id }),
      setup("optional", { optional: true, milestoneId: second.id }),
      objective("loose", { progress: "to_do" }),
    ];
    const subsets = candidates.reduce<Objective[][]>((sets, each) => [...sets, ...sets.map((set) => [...set, each])], [[]]);
    let found = 0;
    for (const mode of ["mixed", "ableton_only", "short"] as const) {
      for (const objectives of subsets) {
        const available = availableObjectives(objectives);
        const exists = subsets.some(
          (menu) => menu.every((each) => objectives.includes(each)) && menuProblems(menu, mode, available).length === 0,
        );
        const result = proposeMenu({ mode, objectives, milestones: [first, second], tracks: [], lastOffered: new Map() });
        expect(result.ok, `${mode}: ${objectives.map((each) => each.id).join(", ")}`).toBe(exists);
        if (result.ok) found += 1;
      }
    }
    expect(found).toBeGreaterThan(100);
  });

  test("reports when there aren't enough objectives", () => {
    const result = proposeMenu({ mode: "mixed", objectives: [idea], milestones: [], tracks: [], lastOffered: new Map() });
    expect(result).toEqual({
      ok: false,
      error: { code: "not_enough_objectives", problems: ["too_few", "needs_tiny"] },
    });
  });
});

describe("checking a menu", () => {
  const available = availableObjectives(everything);

  test("accepts a valid one", () => {
    expect(menuProblems([idea, bounce, distributor], "mixed", available)).toEqual([]);
    expect(menuProblems([idea, sounds, bounce, patch, distributor], "short", available)).toEqual([]);
    expect(menuProblems([idea, sounds, bounce], "ableton_only", available)).toEqual([]);
  });

  test("one objective can fill two roles", () => {
    expect(menuProblems([bounce, distributor, handles], "mixed", available)).toEqual([]);
  });

  test("finds each problem", () => {
    expect(menuProblems([bounce, distributor], "mixed", available)).toEqual(["too_few"]);
    expect(menuProblems([idea, sounds, remix, bounce, patch, distributor], "mixed", available)).toEqual(["too_many"]);
    expect(menuProblems([bounce, bounce, distributor], "mixed", available)).toEqual(["repeated"]);
    expect(menuProblems([distributor, handles, setup("logo", { size: "tiny" })], "mixed", available)).toEqual(["needs_ableton"]);
    expect(menuProblems([idea, sounds, distributor], "mixed", available)).toEqual(["needs_tiny"]);
    expect(menuProblems([idea, sounds, bounce], "mixed", available)).toEqual(["needs_release_setup"]);
    expect(menuProblems([idea, bounce, distributor], "ableton_only", available)).toEqual(["only_ableton_allowed"]);
  });

  test("setup isn't needed once none remain", () => {
    expect(menuProblems([idea, sounds, bounce], "mixed", [idea, sounds, bounce])).toEqual([]);
  });
});

test("an objective waits for its prerequisites", () => {
  const upload = setup("upload", { prerequisites: [objectiveId("distributor")] });
  expect(availableObjectives([distributor, upload])).toEqual([distributor]);
  const finished: Objective = { ...distributor, progress: "done" };
  expect(availableObjectives([finished, upload])).toEqual([upload]);
});

test("milestones are done, current or later, and optional work doesn't hold them up", () => {
  const optional = setup("optional", { milestoneId: first.id, optional: true });
  const status = (objectives: Objective[]) => [...milestoneStatuses([second, first], objectives)];
  expect(status(everything)).toEqual([["first", "current"], ["second", "later"]]);
  expect(status([optional, ...done(distributor, handles)])).toEqual([["first", "done"], ["second", "current"]]);
  expect(status(done(distributor, handles, joinPro, publish))).toEqual([["first", "done"], ["second", "done"]]);
});
