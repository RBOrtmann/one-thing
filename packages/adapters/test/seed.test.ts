import { availableObjectives, milestoneStatuses, proposeMenu } from "@one-thing/domain";
import { expect, test } from "vitest";
import { OwnerIdText, seedRoadmap } from "../src/index.ts";

const { milestones, objectives } = seedRoadmap(OwnerIdText.parse("me"));

test("every ID is used once, and every prerequisite is an earlier one-time objective", () => {
  expect(new Set(objectives.map((each) => each.id)).size).toBe(objectives.length);
  for (const each of objectives) {
    for (const required of each.prerequisites) {
      const found = objectives.find((other) => other.id === required);
      expect(found, `${each.id} needs ${required}`).toBeDefined();
      expect(found?.progress).not.toBe("repeatable");
      expect(found?.position).toBeLessThan(each.position);
    }
  }
});

test("what is already done is loaded as done, and the first stage is current", () => {
  expect(objectives.filter((each) => each.progress === "done").map((each) => each.id)).toEqual([
    "artist-name", "soundcloud-profile", "artist-email",
  ]);
  expect([...milestoneStatuses(milestones, objectives).values()]).toEqual(["current", "later", "later", "later", "later"]);
});

test("the whole roadmap can be finished", () => {
  let current = objectives;
  for (;;) {
    const next = availableObjectives(current).filter((each) => each.progress === "to_do");
    if (next.length === 0) break;
    current = current.map((each) => (next.includes(each) ? { ...each, progress: "done" } : each));
  }
  expect(current.filter((each) => each.progress === "to_do")).toEqual([]);
});

test.each(["mixed", "ableton_only", "short"] as const)("gives a valid first menu in a %s week", (mode) => {
  expect(proposeMenu({ mode, objectives, milestones, lastOffered: new Map() }).ok).toBe(true);
});
