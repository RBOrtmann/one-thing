import { OwnerIdText, seedRoadmap } from "@one-thing/adapters";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { hasOwnDrawing, printFor, printsFor, usualGround } from "../src/prints.ts";

const { objectives } = seedRoadmap(OwnerIdText.parse("me"));
const sheet = readFileSync(join(import.meta.dirname, "../../web/src/prints.svg"), "utf8");

describe("prints", () => {
  test("every starter objective has a drawing chosen for it, and it is on the sheet", () => {
    expect(objectives.length).toBeGreaterThan(0);
    expect(objectives.filter(({ id }) => !hasOwnDrawing(id)).map(({ id }) => id)).toEqual([]);
    for (const objective of objectives) expect(sheet).toContain(`<symbol id="${printFor({ ...objective, step: objective.trackStep }).drawing}"`);
  });

  test("every drawing has a picture for the preview of a shared link", () => {
    for (const name of Object.keys(usualGround)) {
      expect(existsSync(join(import.meta.dirname, `../../web/public/share/art/${name}.png`)), name).toBe(true);
    }
  });

  test("the app's mark and the things that turn are on the sheet too", () => {
    for (const name of ["mark", "disc", "wheel"]) expect(sheet).toContain(`<symbol id="${name}"`);
  });

  test("an objective added later gets a drawing for its kind", () => {
    expect(printFor({ id: "added-later", kind: "ableton", step: null }).drawing).toBe("cassette");
    expect(printFor({ id: "added-later", kind: "release_setup", step: null }).drawing).toBe("pen");
    expect(printFor({ id: "added-later", kind: "publish", step: null }).drawing).toBe("megaphone");
  });

  test("each step of a track gets a drawing of its own", () => {
    const steps = (["arrange", "mix", "master", "publish"] as const).map(
      (step) => printFor({ id: "added-later", kind: step === "publish" ? "publish" : "ableton", step }).drawing,
    );
    expect(steps).toEqual(["scissors", "faders", "record", "megaphone"]);
  });

  test("four objectives never share a color, even if their drawings usually do", () => {
    const alike = ["new-idea", "one-patch", "mix-pass", "join-pro"].map((id) => ({ id, kind: "ableton" as const, step: null }));
    expect(new Set(alike.map((each) => printFor(each).ground)).size).toBe(1);
    const colors = [...printsFor(alike).values()].map(({ ground }) => ground);
    expect(new Set(colors).size).toBe(4);
    expect(colors[0]).toBe("pink");
  });

  test("a fifth objective starts the colors again", () => {
    const five = ["new-idea", "one-patch", "mix-pass", "join-pro", "one-plugin"].map((id) => ({ id, kind: "ableton" as const, step: null }));
    expect(printsFor(five).get("one-plugin")).toEqual({ drawing: "plug", ground: "marigold" });
  });
});
