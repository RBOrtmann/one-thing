import type { Brand } from "./ids.ts";
import { fail, ok, type Result } from "./result.ts";

/** A calendar day, such as `2027-01-14`. It has no time or time zone. */
export type LocalDate = Brand<string, "LocalDate">;
/** An ISO week, such as `2027-W02`. Week IDs sort in time order. */
export type WeekId = Brand<string, "WeekId">;
/** A calendar month, such as `2027-01`. */
export type MonthId = Brand<string, "MonthId">;
export type TimeZone = Brand<string, "TimeZone">;

const dayLength = 86_400_000;
const pad = (value: number, length = 2): string => String(value).padStart(length, "0");

// Days are counted from 1970-01-01, a Thursday, so no clock change can affect them.
const dayNumber = (year: number, month: number, day: number): number => Date.UTC(year, month - 1, day) / dayLength;
const mondayOf = (day: number): number => day - ((((day + 3) % 7) + 7) % 7);
const firstMonday = (year: number): number => mondayOf(dayNumber(year, 1, 4));

function dateFromDay(day: number): LocalDate {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- toISOString always starts with a valid date
  return new Date(day * dayLength).toISOString().slice(0, 10) as LocalDate;
}

function dayFromDate(date: LocalDate): number {
  return Date.parse(`${date}T00:00:00Z`) / dayLength;
}

function weekFromMonday(monday: number): WeekId {
  const year = new Date((monday + 3) * dayLength).getUTCFullYear();
  const week = (monday - firstMonday(year)) / 7 + 1;
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- built from a real Monday, so it is always a valid week
  return `${pad(year, 4)}-W${pad(week)}` as WeekId;
}

function mondayFromWeek(week: WeekId): number {
  return firstMonday(yearOf(week)) + (Number(week.slice(6)) - 1) * 7;
}

export function parseTimeZone(input: string): Result<TimeZone, { readonly code: "invalid_time_zone" }> {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: input });
  } catch {
    return fail({ code: "invalid_time_zone" });
  }
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the only place a TimeZone is made, after the check above
  return ok(input as TimeZone);
}

export function parseWeekId(input: string): Result<WeekId, { readonly code: "invalid_week" }> {
  const match = /^(\d{4})-W(\d{2})$/.exec(input);
  const year = Number(match?.[1]);
  const week = Number(match?.[2]);
  if (match === null || week < 1 || week > weekCount(year)) return fail({ code: "invalid_week" });
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- checked above, including whether the year has a week 53
  return ok(input as WeekId);
}

export function parseLocalDate(input: string): Result<LocalDate, { readonly code: "invalid_date" }> {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(input) ? Date.parse(`${input}T00:00:00Z`) : Number.NaN;
  // Comparing them catches a day that doesn't exist, such as February 30.
  const date = Number.isNaN(time) ? null : dateFromDay(time / dayLength);
  return date === input ? ok(date) : fail({ code: "invalid_date" });
}

/** The calendar day it is in `zone` at `instant`. */
export function localDateAt(instant: Date, zone: TimeZone): LocalDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(instant);
  const part = (type: "year" | "month" | "day"): number => Number(parts.find((each) => each.type === type)?.value);
  return dateFromDay(dayNumber(part("year"), part("month"), part("day")));
}

/** The hour of the day it is in `zone` at `instant`, from 0 to 23. */
export function hourAt(instant: Date, zone: TimeZone): number {
  const text = new Intl.DateTimeFormat("en-US", { timeZone: zone, numberingSystem: "latn", hour: "numeric", hourCycle: "h23" }).format(instant);
  return Number(text);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return dateFromDay(dayFromDate(date) + days);
}

/** How many days `to` is after `from`. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return dayFromDate(to) - dayFromDate(from);
}

export function weekOf(date: LocalDate): WeekId {
  return weekFromMonday(mondayOf(dayFromDate(date)));
}

export function weekAt(instant: Date, zone: TimeZone): WeekId {
  return weekOf(localDateAt(instant, zone));
}

export function weekDays(week: WeekId): { readonly monday: LocalDate; readonly sunday: LocalDate } {
  const monday = mondayFromWeek(week);
  return { monday: dateFromDay(monday), sunday: dateFromDay(monday + 6) };
}

/** The days left in a week at `instant`, with today as one of them. */
export function daysLeftIn(week: WeekId, instant: Date, zone: TimeZone): number {
  return Math.max(0, dayFromDate(weekDays(week).sunday) - dayFromDate(localDateAt(instant, zone)) + 1);
}

export function nextWeek(week: WeekId): WeekId {
  return weekFromMonday(mondayFromWeek(week) + 7);
}

/** Every week after `after` and before `before`. */
export function weeksBetween(after: WeekId, before: WeekId): readonly WeekId[] {
  const weeks: WeekId[] = [];
  for (let week = nextWeek(after); week < before; week = nextWeek(week)) weeks.push(week);
  return weeks;
}

/** A week belongs to the month that contains its Thursday. */
export function monthOf(week: WeekId): MonthId {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the start of a valid date is a valid month
  return dateFromDay(mondayFromWeek(week) + 3).slice(0, 7) as MonthId;
}

export function weeksInMonth(month: MonthId): readonly WeekId[] {
  const first = dayNumber(Number(month.slice(0, 4)), Number(month.slice(5)), 1);
  const weeks: WeekId[] = [];
  for (let monday = mondayOf(first); weeks.length === 0 || monthOf(weekFromMonday(monday)) === month; monday += 7) {
    const week = weekFromMonday(monday);
    if (monthOf(week) === month) weeks.push(week);
  }
  return weeks;
}

/** The ISO year, which can differ from the calendar year around New Year. */
export function yearOf(week: WeekId): number {
  return Number(week.slice(0, 4));
}

function weekCount(year: number): number {
  return (firstMonday(year + 1) - firstMonday(year)) / 7;
}

export function weeksInYear(year: number): readonly WeekId[] {
  return Array.from({ length: weekCount(year) }, (_, index) => weekFromMonday(firstMonday(year) + index * 7));
}
