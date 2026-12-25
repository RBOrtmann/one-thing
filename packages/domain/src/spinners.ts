import { localDateAt, type LocalDate } from "./calendar.ts";
import type { OwnerId } from "./ids.ts";
import type { Random } from "./ports.ts";
import { fail, isNonEmpty, ok, type NonEmpty, type Result } from "./result.ts";
import { starterLists } from "./starter-spinners.ts";
import { update, type Dependencies } from "./this-week.ts";

export const spinnerTypes = ["loop", "sound"] as const;
/** One picks a genre for an 8-bar loop, the other a sound for a sound design session. */
export type SpinnerType = (typeof spinnerTypes)[number];

/** In beats per minute, both ends included. */
export type TempoRange = { readonly slowest: number; readonly fastest: number };
/** A genre or a sound. */
export type Idea = { readonly name: string; readonly tempo: TempoRange | null };
export type SpinnerLists = { readonly ideas: NonEmpty<Idea>; readonly twists: NonEmpty<string> };

/** What came up. It is a copy, so later changes to the lists leave it alone. */
export type Spin = {
  readonly day: LocalDate;
  readonly idea: string;
  readonly tempo: number | null;
  readonly twist: string;
  /** Whether this was the second one that day, which is the last. */
  readonly isRespin: boolean;
};

export type Spinner = {
  readonly type: SpinnerType;
  readonly ownerId: OwnerId;
  /** My own lists, or null while I use the app's. */
  readonly lists: SpinnerLists | null;
  /** The latest one. */
  readonly spin: Spin | null;
};

/** Lists as lines of text, which is how they are edited. */
export type ListText = { readonly ideas: readonly string[]; readonly twists: readonly string[] };

export type SpinnerOverview = {
  readonly type: SpinnerType;
  readonly lists: ListText;
  readonly spin: Spin | null;
  /** The day it is, to tell whether the latest spin is from today. */
  readonly today: LocalDate;
  /** How many spins are left today. */
  readonly left: number;
};

type Changed = { readonly code: "changed_elsewhere" };
export type SpinError = Changed | { readonly code: "no_spins_left" };
export type ListError = {
  readonly code: "entry_too_long" | "invalid_tempo" | "list_too_long" | "list_too_short";
};

/** Longest entry, in characters, with its tempo. */
export const entryLimit = 80;
export const listLimit = 200;
/** With fewer, a second spin could only repeat the first. */
const fewestEntries = 2;
const tempoLimits: TempoRange = { slowest: 40, fastest: 300 };

export async function getSpinners(deps: Dependencies, owner: OwnerId): Promise<readonly SpinnerOverview[]> {
  const { spinners } = await deps.repository.read(owner);
  const today = localDateAt(deps.clock.now(), deps.timeZone);
  return spinnerTypes.map((type) => {
    const { lists, spin: last } = spinnerOf(spinners, owner, type);
    return { type, lists: textOf(lists ?? starterLists[type]), spin: last, today, left: spinsLeft(last, today) };
  });
}

/** Picks something to make. Once a day it can be asked again, and then the choice stands until tomorrow. */
export function spin(
  deps: Dependencies & { readonly random: Random },
  owner: OwnerId,
  type: SpinnerType,
): Promise<Result<Spin, SpinError>> {
  return update<Spin, SpinError>(deps, owner, ({ spinners }) => {
    const spinner = spinnerOf(spinners, owner, type);
    const today = localDateAt(deps.clock.now(), deps.timeZone);
    if (spinsLeft(spinner.spin, today) === 0) return fail({ code: "no_spins_left" });
    const { ideas, twists } = spinner.lists ?? starterLists[type];
    const idea = pick(deps.random, ideas, (each) => keyOf(each.name) === keyOf(spinner.spin?.idea ?? ""));
    const value: Spin = {
      day: today,
      idea: idea.name,
      tempo: idea.tempo === null ? null : idea.tempo.slowest + deps.random.below(idea.tempo.fastest - idea.tempo.slowest + 1),
      twist: pick(deps.random, twists, (each) => keyOf(each) === keyOf(spinner.spin?.twist ?? "")),
      isRespin: spinner.spin?.day === today,
    };
    return ok({ value, changes: { spinners: [{ ...spinner, spin: value }] } });
  });
}

/**
 * Replaces both lists of a spinner. Each entry is a line of text, and a tempo can follow an idea after a comma.
 * `before` is what was there when I started, so changes made elsewhere in the meantime aren't lost.
 */
export async function editSpinner(
  deps: Dependencies,
  owner: OwnerId,
  type: SpinnerType,
  input: ListText,
  before: ListText,
): Promise<Result<null, ListError | Changed>> {
  const ideas = readList(input.ideas, readIdea, (each) => each.name, lineOf);
  if (!ideas.ok) return ideas;
  const twists = readList(input.twists, ok, (each) => each, (each) => each);
  if (!twists.ok) return twists;
  const lists: SpinnerLists = { ideas: ideas.value, twists: twists.value };
  return update<null, Changed>(deps, owner, ({ spinners }) => {
    const spinner = spinnerOf(spinners, owner, type);
    const current = textOf(spinner.lists ?? starterLists[type]);
    // Saving twice comes to the same, also when the answer to the first time got lost.
    if (isSame(current, textOf(lists))) return ok({ value: null, changes: null });
    if (!isSame(current, before)) return fail({ code: "changed_elsewhere" });
    return ok({ value: null, changes: { spinners: [{ ...spinner, lists }] } });
  });
}

/** Capitals don't make an entry a different one. */
const keyOf = (name: string): string => name.toLowerCase();

function lineOf({ name, tempo }: Idea): string {
  if (tempo === null) return name;
  return `${name}, ${tempo.slowest === tempo.fastest ? tempo.slowest : `${tempo.slowest}-${tempo.fastest}`}`;
}

const textOf = ({ ideas, twists }: SpinnerLists): ListText => ({ ideas: ideas.map(lineOf), twists });

function isSame(one: ListText, other: ListText): boolean {
  const matches = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((line, index) => line === b[index]);
  return matches(one.ideas, other.ideas) && matches(one.twists, other.twists);
}

const spinnerOf = (spinners: readonly Spinner[], owner: OwnerId, type: SpinnerType): Spinner =>
  spinners.find((each) => each.type === type) ?? { type, ownerId: owner, lists: null, spin: null };

function spinsLeft(last: Spin | null, today: LocalDate): number {
  if (last?.day !== today) return 2;
  return last.isRespin ? 0 : 1;
}

/** Anything but what came up last, unless there is nothing else. */
function pick<T>(random: Random, items: NonEmpty<T>, isLast: (item: T) => boolean): T {
  const others = items.filter((each) => !isLast(each));
  const choices = isNonEmpty(others) ? others : items;
  return choices[random.below(choices.length)] ?? choices[0];
}

/** Tidies the lines of a list and leaves out blank ones and repeats. */
function readList<T>(
  lines: readonly string[],
  read: (line: string) => Result<T, ListError>,
  nameOf: (entry: T) => string,
  /** The line it is shown as later, which has to fit too. */
  textFor: (entry: T) => string,
): Result<NonEmpty<T>, ListError> {
  const entries = new Map<string, T>();
  for (const line of lines) {
    const text = line.trim().replaceAll(/\s+/g, " ");
    if (text === "") continue;
    const entry = read(text);
    if (!entry.ok) return entry;
    if (textFor(entry.value).length > entryLimit) return fail({ code: "entry_too_long" });
    const key = keyOf(nameOf(entry.value));
    if (!entries.has(key)) entries.set(key, entry.value);
  }
  const list = [...entries.values()];
  if (list.length > listLimit) return fail({ code: "list_too_long" });
  return isNonEmpty(list) && list.length >= fewestEntries ? ok(list) : fail({ code: "list_too_short" });
}

/** "UK garage, 130-134", "UK garage, 132" or only "UK garage". */
function readIdea(line: string): Result<Idea, ListError> {
  const match = /^(.*?) ?, ?(\d+)(?: ?[-–] ?(\d+))?(?: ?bpm)?$/i.exec(line);
  if (match === null) return ok({ name: line, tempo: null });
  const [, name = "", from, to = from] = match;
  const tempo: TempoRange = { slowest: Number(from), fastest: Number(to) };
  const isPossible = tempoLimits.slowest <= tempo.slowest && tempo.slowest <= tempo.fastest && tempo.fastest <= tempoLimits.fastest;
  return name !== "" && isPossible ? ok({ name, tempo }) : fail({ code: "invalid_tempo" });
}
