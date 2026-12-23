import { OwnerIdText, seedRoadmap } from "@one-thing/adapters";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { hasOwnDrawing, printFor, printsFor } from "../src/prints.ts";

const { objectives } = seedRoadmap(OwnerIdText.parse("me"));
const sheet = readFileSync(join(import.meta.dirname, "../src/prints.svg"), "utf8");

describe("prints", () => {
  test("every starter objective has a drawing chosen for it, and it is on the sheet", () => {
    expect(objectives.length).toBeGreaterThan(0);
    expect(objectives.filter(({ id }) => !hasOwnDrawing(id)).map(({ id }) => id)).toEqual([]);
    for (const objective of objectives) expect(sheet).toContain(`<symbol id="${printFor(objective).drawing}"`);
  });

  test("an objective added later gets a drawing for its kind", () => {
    expect(printFor({ id: "added-later", kind: "ableton" }).drawing).toBe("cassette");
    expect(printFor({ id: "added-later", kind: "release_setup" }).drawing).toBe("pen");
    expect(printFor({ id: "added-later", kind: "publish" }).drawing).toBe("megaphone");
  });

  test("four objectives never share a color, even if their drawings usually do", () => {
    const alike = ["new-idea", "one-patch", "mix-pass", "join-pro"].map((id) => ({ id, kind: "ableton" as const }));
    expect(new Set(alike.map((each) => printFor(each).ground)).size).toBe(1);
    const colors = [...printsFor(alike).values()].map(({ ground }) => ground);
    expect(new Set(colors).size).toBe(4);
    expect(colors[0]).toBe("pink");
  });

  test("a fifth objective starts the colors again", () => {
    const five = ["new-idea", "one-patch", "mix-pass", "join-pro", "one-plugin"].map((id) => ({ id, kind: "ableton" as const }));
    expect(printsFor(five).get("one-plugin")).toEqual({ drawing: "plug", ground: "marigold" });
  });
});
