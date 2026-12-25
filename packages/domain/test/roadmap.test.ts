import { expect, test } from "vitest";
import { roadmapOf as overview, type Milestone, type Objective } from "../src/index.ts";
import { milestone, objective, objectiveId, setup } from "./build.ts";

const roadmapOf = (roadmap: { milestones: readonly Milestone[]; objectives: readonly Objective[] }) =>
  overview({ removed: [], ...roadmap });
const first = milestone("first", 1);
const second = milestone("second", 2);
const third = milestone("third", 3);
const step = (id: string, stage: typeof first, position: number, changes: Partial<Objective> = {}) =>
  setup(id, { milestoneId: stage.id, position, ...changes });

const done = step("done", first, 1, { progress: "done" });
const open = step("open", second, 2);
const waiting = step("waiting", second, 3, { prerequisites: [objectiveId("done"), objectiveId("open")] });
const later = step("later", third, 4, { prerequisites: [objectiveId("waiting")] });

test("shows every stage in order, with its steps in order", () => {
  const { stages } = roadmapOf({ milestones: [third, first, second], objectives: [later, waiting, open, done] });
  expect(stages.map(({ milestone: { id }, status, steps }) => [id, status, steps.map((each) => each.objective.id)])).toEqual([
    ["first", "done", ["done"]],
    ["second", "current", ["open", "waiting"]],
    ["third", "later", ["later"]],
  ]);
});

test("says what a step still waits for, and nothing once that is done", () => {
  const waitsFor = (objectives: readonly Objective[]) =>
    new Map(
      roadmapOf({ milestones: [first, second, third], objectives }).stages.flatMap(({ steps }) =>
        steps.map((each) => [each.objective.id, each.waitsFor.map(({ id }) => id)] as const),
      ),
    );
  const before = waitsFor([done, open, waiting, later]);
  expect(before.get(open.id)).toEqual([]);
  expect(before.get(waiting.id)).toEqual(["open"]);
  expect(before.get(later.id)).toEqual(["waiting"]);
  expect(waitsFor([done, { ...open, progress: "done" }, waiting, later]).get(waiting.id)).toEqual([]);
});

test("a finished step waits for nothing, even if something before it was never done", () => {
  const { stages } = roadmapOf({ milestones: [second], objectives: [open, { ...waiting, progress: "done" }] });
  expect(stages[0]?.steps.map((each) => each.waitsFor)).toEqual([[], []]);
});

test("lists what can be done any week apart, and leaves out the steps of a track", () => {
  const anytime = objective("anytime", { progress: "repeatable", milestoneId: null, position: 9 });
  const sooner = objective("sooner", { progress: "repeatable", milestoneId: null, position: 8 });
  const mix = objective("mix", { progress: "to_do", milestoneId: null, trackStep: "mix" });
  const { stages, anyWeek } = roadmapOf({ milestones: [first], objectives: [anytime, mix, done, sooner] });
  expect(anyWeek.map((each) => each.id)).toEqual(["sooner", "anytime"]);
  expect(stages.flatMap((each) => each.steps.map(({ objective: { id } }) => id))).toEqual(["done"]);
});

test("names the steps something was set to wait for, without what is no longer a step", () => {
  const anytime = objective("anytime", { progress: "repeatable" });
  const last = step("last", second, 9, { prerequisites: [done.id, open.id, anytime.id, objectiveId("removed")] });
  const { stages, removed } = overview({ milestones: [first, second], objectives: [done, open, anytime, last], removed: [later] });
  expect(stages[1]?.steps.at(-1)?.prerequisites).toEqual(["done", "open"]);
  expect(removed).toEqual([later]);
});
