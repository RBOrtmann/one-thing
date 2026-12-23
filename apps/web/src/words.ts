import type { ErrorCode, ObjectiveView } from "@one-thing/api/contract";

const format = (date: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(`${date}T00:00:00Z`));

/** "January 11 to 17", or "March 29 to April 4" when the week spans two months. */
export function weekRange(monday: string, sunday: string): string {
  const isOneMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  const end = format(sunday, isOneMonth ? { day: "numeric" } : { month: "long", day: "numeric" });
  return `${format(monday, { month: "long", day: "numeric" })} to ${end}`;
}

export function monthName(month: string): string {
  return format(`${month}-01`, { month: "long" });
}

export function kindName(kind: ObjectiveView["kind"]): string {
  switch (kind) {
    case "ableton":
      return "Ableton";
    case "release_setup":
      return "Release setup";
    case "publish":
      return "Publish";
  }
}

export function errorText(error: ErrorCode | "unreachable"): string {
  switch (error) {
    case "already_completed":
      return "That one is already completed this week, so it stays on the menu.";
    case "breaks_menu_rules":
      return "That swap would leave the menu without something it needs. Pick another.";
    case "changed_elsewhere":
      return "The week changed in another window. Reload the page and try again.";
    case "not_enough_objectives":
      return "There aren't enough objectives left to make a menu.";
    case "not_on_menu":
      return "That objective is no longer on this week's menu. Reload the page.";
    case "objective_unavailable":
    case "objective_unknown":
      return "That objective isn't available any more. Reload the page.";
    case "signed_out":
      return "You are signed out. Reload the page to sign in.";
    case "title_required":
      return "Write a title first.";
    case "title_too_long":
      return "Keep the title to 200 characters or fewer.";
    case "week_closed":
      return "That week is over. Reload the page to see the new one.";
    case "unreachable":
      return "The app can't be reached. Check that it is running, then try again.";
    case "invalid_request":
    case "not_found":
    case "server_error":
      return "Something went wrong in the app. Try again, and check its log if it keeps happening.";
  }
}
