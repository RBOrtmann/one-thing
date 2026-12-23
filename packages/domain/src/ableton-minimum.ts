import { monthOf, weeksInMonth, type MonthId, type WeekId } from "./calendar.ts";

export const abletonWeeksRequired = 2;

/**
 * - `mixed`: anything can win.
 * - `ableton_only`: every week left is needed, so only Ableton objectives are offered and can win.
 * - `short`: the minimum is out of reach, so anything can win again.
 */
export type MenuMode = "mixed" | "ableton_only" | "short";

export type AbletonStanding = {
  readonly month: MonthId;
  readonly required: number;
  /** Ableton weeks so far this month, including the current week. */
  readonly won: number;
  readonly mode: MenuMode;
};

/**
 * Where the month stands. The mode depends only on earlier weeks, so it can't change partway through
 * the current week.
 */
export function abletonStanding(current: WeekId, abletonWeeks: ReadonlySet<WeekId>): AbletonStanding {
  const month = monthOf(current);
  const weeks = weeksInMonth(month);
  const wonBefore = weeks.filter((week) => week < current && abletonWeeks.has(week)).length;
  const weeksLeft = weeks.filter((week) => week >= current).length;
  return {
    month,
    required: abletonWeeksRequired,
    won: wonBefore + (abletonWeeks.has(current) ? 1 : 0),
    mode: menuMode(Math.max(0, abletonWeeksRequired - wonBefore), weeksLeft),
  };
}

function menuMode(needed: number, weeksLeft: number): MenuMode {
  if (needed === 0 || needed < weeksLeft) return "mixed";
  return needed === weeksLeft ? "ableton_only" : "short";
}
