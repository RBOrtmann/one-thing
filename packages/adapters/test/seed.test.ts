import { availableObjectives, milestoneStatuses, proposeMenu, type ObjectiveId, type WeekId } from "@one-thing/domain";
import { expect, test } from "vitest";
import { OwnerIdText, seedRoadmap, WeekIdText } from "../src/index.ts";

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
  expect(proposeMenu({ mode, objectives, milestones, tracks: [], lastOffered: new Map() }).ok).toBe(true);
});

test("the first SoundCloud post can go out in the second week, before any setup, unless that week is Ableton-only", () => {
  let current = objectives;
  const lastOffered = new Map<ObjectiveId, WeekId>();
  const finish = (week: string, id: string) => {
    const menu = proposeMenu({ mode: "mixed", objectives: current, milestones, tracks: [], lastOffered });
    if (!menu.ok) throw new Error("expected a menu");
    expect(menu.value.map((each) => each.id)).toContain(id);
    for (const each of menu.value) lastOffered.set(each.id, WeekIdText.parse(week));
    current = current.map((each) => (each.id === id ? { ...each, progress: "done" } : each));
  };
  finish("2027-W01", "short-original");
  const abletonOnly = proposeMenu({ mode: "ableton_only", objectives: current, milestones, tracks: [], lastOffered });
  expect(abletonOnly.ok && abletonOnly.value.every((each) => each.id !== "publish-short-original")).toBe(true);
  finish("2027-W02", "publish-short-original");
  expect([...milestoneStatuses(milestones, current).values()].slice(0, 2)).toEqual(["done", "current"]);
});
