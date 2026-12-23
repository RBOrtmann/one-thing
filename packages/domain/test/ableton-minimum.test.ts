import { describe, expect, test } from "vitest";
import { abletonStanding, type MenuMode } from "../src/index.ts";
import { week } from "./build.ts";

const standing = (current: string, ...abletonWeeks: string[]) =>
  abletonStanding(week(current), new Set(abletonWeeks.map(week)));

// January 2027 has four weeks, W01 to W04.
describe("a four-week month", () => {
  test.each<[string, string, string[], MenuMode]>([
    ["starts open to anything", "2027-W01", [], "mixed"],
    ["stays mixed while there is slack", "2027-W02", [], "mixed"],
    ["needs both of the last two weeks", "2027-W03", [], "ableton_only"],
    ["has slack with one won", "2027-W03", ["2027-W01"], "mixed"],
    ["needs the last week with one won", "2027-W04", ["2027-W01"], "ableton_only"],
    ["is mixed once two are won", "2027-W04", ["2027-W01", "2027-W02"], "mixed"],
    ["is short when two are needed and one week is left", "2027-W04", [], "short"],
  ])("%s", (_name, current, won, mode) => {
    expect(standing(current, ...won).mode).toBe(mode);
  });
});

// April 2027 has five weeks, W13 to W17.
describe("a five-week month", () => {
  test.each<[string, string, string[], MenuMode]>([
    ["has one more week of slack", "2027-W15", [], "mixed"],
    ["needs both of the last two weeks", "2027-W16", [], "ableton_only"],
    ["needs the last week with one won", "2027-W17", ["2027-W13"], "ableton_only"],
    ["is short when it can't be reached", "2027-W17", [], "short"],
  ])("%s", (_name, current, won, mode) => {
    expect(standing(current, ...won).mode).toBe(mode);
  });
});

test("nothing carries over from the month before", () => {
  expect(standing("2027-W05", "2027-W02", "2027-W03", "2027-W04")).toEqual({
    month: "2027-02",
    required: 2,
    won: 0,
    mode: "mixed",
  });
});

test("winning the current week moves the count, but not the week's own mode", () => {
  expect(standing("2027-W03")).toMatchObject({ won: 0, mode: "ableton_only" });
  expect(standing("2027-W03", "2027-W03")).toMatchObject({ won: 1, mode: "ableton_only" });
});

test("a week that spans New Year counts toward December", () => {
  expect(standing("2026-W53", "2026-W52")).toMatchObject({ month: "2026-12", won: 1, mode: "ableton_only" });
  expect(standing("2027-W01", "2026-W53")).toMatchObject({ month: "2027-01", won: 0 });
});
