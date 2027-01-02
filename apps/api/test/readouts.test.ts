import { OwnerIdText, seedRoadmap } from "@one-thing/adapters";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { hasOwnDrawing, readoutFor, readoutsFor, usualFinish } from "../src/readouts.ts";

const { objectives } = seedRoadmap(OwnerIdText.parse("me"));
const sheet = readFileSync(join(import.meta.dirname, "../../web/src/readouts.svg"), "utf8");

describe("readouts", () => {
  test("every starter objective has a drawing chosen for it, and it is on the sheet", () => {
    expect(objectives.length).toBeGreaterThan(0);
    expect(objectives.filter(({ id }) => !hasOwnDrawing(id)).map(({ id }) => id)).toEqual([]);
    for (const objective of objectives) expect(sheet).toContain(`<symbol id="${readoutFor({ ...objective, step: objective.trackStep }).drawing}"`);
  });

  test("every drawing has a picture for the preview of a shared link", () => {
    for (const name of Object.keys(usualFinish)) {
      expect(existsSync(join(import.meta.dirname, `../../web/public/share/art/${name}.png`)), name).toBe(true);
    }
  });

  test("an objective added later gets a drawing for its kind", () => {
    expect(readoutFor({ id: "added-later", kind: "ableton", step: null }).drawing).toBe("tape");
    expect(readoutFor({ id: "added-later", kind: "release_setup", step: null }).drawing).toBe("form");
    expect(readoutFor({ id: "added-later", kind: "publish", step: null }).drawing).toBe("broadcast");
  });

  test("each step of a track gets a drawing of its own", () => {
    const steps = (["arrange", "mix", "master", "publish"] as const).map(
      (step) => readoutFor({ id: "added-later", kind: step === "publish" ? "publish" : "ableton", step }).drawing,
    );
    expect(steps).toEqual(["arrange", "mix", "master", "broadcast"]);
  });

  test("four objectives never share a finish, even if their drawings usually do", () => {
    const alike = ["search-name", "pick-colors", "soundcloud-profile", "join-pro"].map((id) => ({ id, kind: "ableton" as const, step: null }));
    expect(new Set(alike.map((each) => readoutFor(each).finish)).size).toBe(1);
    const materials = [...readoutsFor(alike).values()].map(({ finish }) => finish);
    expect(new Set(materials).size).toBe(4);
    expect(materials[0]).toBe("clay");
  });

  test("a fifth objective starts the finishes again", () => {
    const five = ["search-name", "pick-colors", "soundcloud-profile", "join-pro", "one-plugin"].map((id) => ({ id, kind: "ableton" as const, step: null }));
    expect(readoutsFor(five).get("one-plugin")).toEqual({ drawing: "plugin", finish: "case" });
  });
});
