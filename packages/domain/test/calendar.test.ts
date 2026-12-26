import { describe, expect, test } from "vitest";
import {
  daysLeftIn, localDateAt, monthOf, nextWeek, parseLocalDate, parseTimeZone, parseWeekId, weekAt, weekDays, weeksBetween, weeksInMonth, weeksInYear,
  type CompletionId, type WeekId,
} from "../src/index.ts";
import { completionId, week, zone } from "./build.ts";

const newYork = zone("America/New_York");

describe("week boundaries in my time zone", () => {
  test.each([
    ["Sunday just before midnight", "2027-01-18T04:59:59Z", "2027-W02"],
    ["Monday at midnight", "2027-01-18T05:00:00Z", "2027-W03"],
    ["before midnight on the day clocks go forward", "2027-03-15T03:59:59Z", "2027-W10"],
    ["midnight after clocks go forward", "2027-03-15T04:00:00Z", "2027-W11"],
    ["before midnight on the day clocks go back", "2027-11-08T04:59:59Z", "2027-W44"],
    ["midnight after clocks go back", "2027-11-08T05:00:00Z", "2027-W45"],
    ["New Year's Eve", "2027-01-01T04:59:59Z", "2026-W53"],
    ["New Year's Day, still in the old year's last week", "2027-01-01T05:00:00Z", "2026-W53"],
    ["the end of December, already in the new year's first week", "2024-12-30T05:00:00Z", "2025-W01"],
    ["the last Sunday of 2024", "2024-12-30T04:59:59Z", "2024-W52"],
    ["the first Monday of 2027", "2027-01-04T05:00:00Z", "2027-W01"],
  ])("%s", (_name, instant, expected) => {
    expect(weekAt(new Date(instant), newYork)).toBe(expected);
  });

  test("the same moment can be in different weeks in different zones", () => {
    const instant = new Date("2027-01-17T16:00:00Z");
    expect(weekAt(instant, zone("Asia/Tokyo"))).toBe("2027-W03");
    expect(weekAt(instant, newYork)).toBe("2027-W02");
  });

  test("a zone that skips midnight still gets the right day", () => {
    // Santiago's clocks jump from midnight to 01:00 on Sunday, September 5, 2027.
    expect(localDateAt(new Date("2027-09-05T04:00:00Z"), zone("America/Santiago"))).toBe("2027-09-05");
  });
});

test("a week runs from Monday to Sunday, across New Year too", () => {
  expect(weekDays(week("2027-W02"))).toEqual({ monday: "2027-01-11", sunday: "2027-01-17" });
  expect(weekDays(week("2026-W53"))).toEqual({ monday: "2026-12-28", sunday: "2027-01-03" });
  expect(weekDays(week("2025-W01"))).toEqual({ monday: "2024-12-30", sunday: "2025-01-05" });
});

test("counts the days left with today as one of them, by the calendar in my time zone", () => {
  const left = (instant: string) => daysLeftIn(week("2027-W10"), new Date(instant), zone("America/New_York"));
  expect(left("2027-03-08T05:00:00Z")).toBe(7);
  expect(left("2027-03-14T04:59:59Z")).toBe(2);
  // The clocks change on this Sunday, which makes it an hour shorter.
  expect(left("2027-03-14T05:00:00Z")).toBe(1);
  expect(left("2027-03-15T03:59:59Z")).toBe(1);
  expect(left("2027-03-15T04:00:00Z")).toBe(0);
  expect(left("2027-04-01T04:00:00Z")).toBe(0);
});

test("weeks follow each other across New Year", () => {
  expect(nextWeek(week("2026-W53"))).toBe("2027-W01");
  expect(nextWeek(week("2027-W52"))).toBe("2028-W01");
  expect(weeksBetween(week("2026-W52"), week("2027-W02"))).toEqual(["2026-W53", "2027-W01"]);
  expect(weeksBetween(week("2027-W01"), week("2027-W02"))).toEqual([]);
});

describe("months", () => {
  test("a week belongs to the month of its Thursday", () => {
    expect(monthOf(week("2026-W53"))).toBe("2026-12"); // Thursday, December 31
    expect(monthOf(week("2027-W13"))).toBe("2027-04"); // Monday, March 29 to Thursday, April 1
  });

  test("a four-week month", () => {
    expect(weeksInMonth(monthOf(week("2027-W01")))).toEqual(["2027-W01", "2027-W02", "2027-W03", "2027-W04"]);
  });

  test("a five-week month", () => {
    expect(weeksInMonth(monthOf(week("2027-W13")))).toEqual([
      "2027-W13", "2027-W14", "2027-W15", "2027-W16", "2027-W17",
    ]);
  });

  test("every week of a year is in exactly one month", () => {
    const weeks = weeksInYear(2026);
    const months = [...new Set(weeks.map(monthOf))];
    expect(months.flatMap(weeksInMonth)).toEqual(weeks);
  });
});

test("years have 52 or 53 weeks", () => {
  expect(weeksInYear(2026)).toHaveLength(53);
  expect(weeksInYear(2027)).toHaveLength(52);
});

test.each(["2027-W00", "2027-W53", "2027-W54", "2027-1", "2027-W1", "", " 2027-W01"])("rejects week %j", (input) => {
  expect(parseWeekId(input)).toEqual({ ok: false, error: { code: "invalid_week" } });
});

test("accepts week 53 in a year that has one", () => {
  expect(parseWeekId("2026-W53").ok).toBe(true);
});

test("rejects a time zone that doesn't exist", () => {
  expect(parseTimeZone("Mars/Olympus")).toEqual({ ok: false, error: { code: "invalid_time_zone" } });
});

test("a completion ID can't be used as a week ID", () => {
  const id: CompletionId = completionId("c1");
  // @ts-expect-error -- proves the two kinds of ID can't be mixed up
  const wrong: WeekId = id;
  expect(wrong).toBe("c1");
});

test.each([
  ["2027-01-05", true], ["2028-02-29", true], ["2027-02-29", false], ["2027-13-01", false], ["2027-1-5", false], ["today", false],
])("reads %s as a day: %s", (text, isDay) => {
  expect(parseLocalDate(text).ok).toBe(isDay);
});
