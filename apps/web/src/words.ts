import { pickedLimit, uploadLimit, type ErrorCode, type ExportView, type ObjectiveView, type TrackStep } from "@one-thing/api/contract";

const format = (date: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(`${date}T00:00:00Z`));

/** "January 11 to 17", or "March 29 to April 4" when the week spans two months. */
export function weekRange(monday: string, sunday: string): string {
  const isOneMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  const end = format(sunday, isOneMonth ? { day: "numeric" } : { month: "long", day: "numeric" });
  return `${format(monday, { month: "long", day: "numeric" })} to ${end}`;
}

/** The ISO week number in a week's ID, so "2027-W03" becomes 3. */
export function weekNumber(id: string): number {
  return Number(id.slice(-2));
}

/** "January 6, 2027". */
export function fullDayName(date: string): string {
  return format(date, { year: "numeric", month: "long", day: "numeric" });
}

/** "Tuesday, January 19". */
export function dayName(date: string): string {
  return format(date, { weekday: "long", month: "long", day: "numeric" });
}

/** "Tue, Jan 19". */
export function shortDayName(date: string): string {
  return format(date, { weekday: "short", month: "short", day: "numeric" });
}

const dayLength = 24 * 60 * 60 * 1000;
const startOf = (date: string): number => Date.parse(`${date}T00:00:00Z`);

export function daysAfter(date: string, days: number): string {
  return new Date(startOf(date) + days * dayLength).toISOString().slice(0, 10);
}

/** "today", "3 days ago" or "2 weeks ago". */
export function agoText(date: string, today: string): string {
  const days = Math.round((startOf(today) - startOf(date)) / dayLength);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days === 7) return "a week ago";
  return days % 7 === 0 ? `${days / 7} weeks ago` : `${days} days ago`;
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

export function stepName(step: TrackStep): string {
  switch (step) {
    case "arrange":
      return "Arrange";
    case "mix":
      return "Mix";
    case "master":
      return "Master";
    case "publish":
      return "Publish";
  }
}

/** 90_000_000 becomes "90 MB", counted the way macOS does. */
export function sizeText(bytes: number): string {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`;
  return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`;
}

/** What the downloads hold, such as "Your weeks, roadmap and tracks, with 12 proof files (214 MB)." */
export function exportText(parts: ExportView["parts"]): string {
  const files = parts.reduce((sum, each) => sum + each.files, 0);
  const size = parts.reduce((sum, each) => sum + each.size, 0);
  const proof = files === 0 ? "" : `, with ${files} proof ${files === 1 ? "file" : "files"} (${sizeText(size)})`;
  const split = parts.length === 1 ? "" : " It takes more than one download, and every one has the full list.";
  return `Your weeks, roadmap, tracks and spinner lists${proof}.${split}`;
}

type ProofType = ObjectiveView["acceptedProofs"][number];

/** "Audio or ZIP", for the kinds of proof an objective accepts. */
export function proofText(accepted: readonly ProofType[]): string {
  const names = accepted.flatMap((type) => {
    switch (type) {
      case "audio":
        return ["audio"];
      case "archive":
        return ["ZIP"];
      case "document":
        return ["image", "PDF"];
      case "link":
        return ["link"];
      case "note":
        return ["note"];
    }
  });
  const text = new Intl.ListFormat("en-US", { type: "disjunction" }).format(names);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The file endings to offer in a file picker. On a phone, the ones for images also offer the photo library. */
export function fileEndings(accepted: readonly ProofType[]): readonly string[] {
  return accepted.flatMap((type) => {
    switch (type) {
      case "audio":
        return [".mp3", ".m4a", ".wav"];
      case "archive":
        return [".zip"];
      case "document":
        return [".png", ".jpg", ".jpeg", ".pdf"];
      case "link":
      case "note":
        return [];
    }
  });
}

export function errorText(error: ErrorCode | "unreachable"): string {
  switch (error) {
    case "already_completed":
      return "That one is already completed this week, so it stays on the menu.";
    case "already_resting":
      return "That song is already resting. Reload the page to see it.";
    case "archive_unreadable":
      return "This ZIP can't be opened. Make it again, then retry.";
    case "breaks_menu_rules":
      return "That swap would leave the menu without something it needs. Pick another.";
    case "changed_elsewhere":
      return "Something changed in another window. Reload the page and try again.";
    case "completion_unknown":
      return "That one isn't in the history any more. Reload the page.";
    case "entry_too_long":
      return "One of the lines is over 80 characters. Shorten it.";
    case "file_empty":
      return "There is nothing in this file.";
    case "file_name_invalid":
      return "This file name is too long. Shorten it, then add it again.";
    case "file_too_large":
      return `This file is over ${sizeText(uploadLimit)}. Export an MP3, or split the ZIP.`;
    case "file_type_not_accepted":
      return "This isn't an MP3, M4A, WAV, ZIP, PNG, JPG or PDF file.";
    case "picked_file_too_large":
      return `This file is over ${sizeText(pickedLimit)}. Export an MP3, or split the ZIP.`;
    case "picked_link_expired":
      return "Dropbox no longer offers this file. Remove it, then pick it again.";
    case "invalid_tempo":
      return "One of the tempos can't be right. Write it as 130-134, slowest first, between 40 and 300.";
    case "list_too_long":
      return "Keep each list to 200 lines or fewer.";
    case "list_too_short":
      return "Keep at least two different lines in each list, so a second spin can bring something new.";
    case "no_spins_left":
      return "You have used both spins for today. Come back tomorrow.";
    case "invalid_link":
      return "Paste the full link, starting with https:// or http://.";
    case "note_required":
      return "This note is the proof, so it can't be empty.";
    case "note_too_long":
      return "Keep the note to 5,000 characters or fewer.";
    case "nothing_to_rest":
      return "There is no sound here to come back to.";
    case "nothing_to_share":
      return "Only sounds, pictures and links can be shared, and this has none.";
    case "needed_for_menus":
      return "Every week needs something to offer, so keep at least three Ableton objectives for any week, one of them 20 minutes or less. Add another first.";
    case "objective_done":
      return "That objective is already done, so it stays as it is. Reload the page.";
    case "rest_unknown":
      return "That song isn't resting any more. Reload the page.";
    case "stage_unknown":
      return "That stage isn't on the roadmap any more. Reload the page.";
    case "waits_in_circle":
      return "These objectives would wait for each other, so none of them could start. Untick one that this waits for.";
    case "not_enough_objectives":
      return "There aren't enough objectives left to make a menu.";
    case "not_on_menu":
      return "That objective is no longer on this week's menu. Reload the page.";
    case "objective_unavailable":
    case "objective_unknown":
      return "That objective isn't available any more. Reload the page.";
    case "proof_required":
      return "Add proof first.";
    case "proof_type_not_accepted":
      return "This objective doesn't accept that kind of proof.";
    case "signed_out":
      return "You are signed out. Reload the page to sign in.";
    case "step_required":
      return "Say what it needs next first.";
    case "title_required":
      return "Write a title first.";
    case "title_too_long":
      return "That title is too long. Shorten it.";
    case "track_unknown":
      return "That track is no longer waiting to be finished. Reload the page.";
    case "upload_unknown":
      return "One of the files is no longer waiting to be used. Remove it and add it again.";
    case "week_closed":
      return "That week is over. Reload the page to see the new one.";
    case "unreachable":
      return "The app can't be reached. Check that it is running, then try again.";
    case "invalid_request":
    case "invalid_waveform":
    case "not_found":
    case "server_error":
      return "Something went wrong in the app. Try again, and check its log if it keeps happening.";
  }
}

/** 64.2 seconds becomes "1:04". */
export function clockText(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
