import { daysBetween, hourAt, localDateAt, weekDays, weekOf, type LocalDate } from "./calendar.ts";
import type { OwnerId } from "./ids.ts";
import { isNudgeTime, type Notifier, type Nudge } from "./nudges.ts";
import { ok } from "./result.ts";
import { getThisWeek, update, type Dependencies, type MenuEntry, type ThisWeek } from "./this-week.ts";

/** Days after Monday. */
const thursday = 3;
const sunday = 6;

/** Five titles of the longest kind could be more than a push service takes. */
const shownTitleLength = 120;

/**
 * Reminds me of a week that is still open, on Thursday and Sunday evening. It is called every hour. Each
 * reminder comes once, or later that evening if no device could be reached.
 */
export async function sendReminder(deps: Dependencies & { readonly notifier: Notifier }, owner: OwnerId): Promise<void> {
  const today = localDateAt(deps.clock.now(), deps.timeZone);
  if (!isNudgeTime(deps) || !isReminderDay(today)) return;
  const { devices, remindedOn, weeks } = await deps.repository.read(owner);
  if (devices.length === 0 || remindedOn === today || weeks.some((each) => each.id === weekOf(today) && each.status === "won")) return;

  const week = await getThisWeek(deps, owner);
  const nudge = week.ok ? reminderFor(week.value, hourAt(deps.clock.now(), deps.timeZone)) : null;
  if (nudge === null) return;
  const results = await Promise.all(devices.map(async (device) => ({ device, outcome: await deps.notifier.send(device, nudge) })));
  const isTold = results.some((each) => each.outcome === "sent");
  const goneDevices = results.filter((each) => each.outcome === "gone").map((each) => each.device.address);
  if (!isTold && goneDevices.length === 0) return;
  const saved = await update<null, never>(deps, owner, () =>
    ok({ value: null, changes: { goneDevices, ...(isTold ? { remindedOn: today } : {}) } }),
  );
  if (!saved.ok) throw new Error("Couldn't save that the reminder was sent");
}

function isReminderDay(today: LocalDate): boolean {
  const day = daysBetween(weekDays(weekOf(today)).monday, today);
  return day === thursday || day === sunday;
}

/** Null when nothing on the menu can win the week any more. */
function reminderFor({ today, days, week, standing, menu }: ThisWeek, hour: number): Nudge | null {
  const winners = menu.filter((each) => !each.completed && (standing.mode !== "ableton_only" || each.objective.countsAsAbleton));
  const [first] = winners;
  if (week.status !== "open" || first === undefined) return null;
  if (daysBetween(days.monday, today) === thursday) {
    return { rest: null, title: "What’s your one thing this week?", body: winners.map(shownTitle).join("\n"), hours: 24 };
  }
  const tiny = winners.find((each) => each.objective.size === "tiny");
  const body = tiny === undefined ? `“${shownTitle(first)}” would win it.` : `“${shownTitle(tiny)}” takes 20 minutes or less.`;
  // Gone before midnight, because by Monday the week is over.
  return { rest: null, title: "There’s still time to win this week", body, hours: 23 - hour };
}

function shownTitle({ title }: MenuEntry): string {
  const letters = Array.from(title);
  return letters.length > shownTitleLength ? `${letters.slice(0, shownTitleLength - 1).join("").trimEnd()}…` : title;
}
