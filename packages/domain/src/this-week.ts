import { abletonStanding, type AbletonStanding } from "./ableton-minimum.ts";
import {
  localDateAt, weekAt, weekDays, weeksBetween, weeksInYear, yearOf, type LocalDate, type TimeZone, type WeekId,
} from "./calendar.ts";
import type { ObjectiveId, OwnerId } from "./ids.ts";
import { menuProblems, proposeMenu, type MenuProblem } from "./menu.ts";
import { availableObjectives, type Milestone, type Objective } from "./objective.ts";
import type { Changes, Clock, Records, Repository } from "./ports.ts";
import { releases, type Releases } from "./releases.ts";
import { restOption, restOverviews, type RestOption, type RestOverview } from "./rest.ts";
import { fail, ok, type Result } from "./result.ts";
import { sharingOf, type Sharing } from "./share.ts";
import { offerableObjectives, roadmapStepsFinishedBy, trackSteps, type Track, type TrackStep } from "./track.ts";
import { closeWeek, isAbletonWeek, type Completion, type Week } from "./week.ts";

export type MenuEntry = {
  readonly objective: Objective;
  /** What to show. An objective completed this week keeps the title it was completed with. */
  readonly title: string;
  readonly completed: boolean;
  /** What was recorded for it this week. Null for a roadmap step that a track's step finished, because that one has the proof. */
  readonly completion: Completion | null;
  /** Roadmap steps that completing this finishes too. */
  readonly alsoFinishes: readonly Objective[];
  /** Whether what was made can be set down for a while. Null when there is nothing to come back to. */
  readonly rest: RestOption | null;
  /** Null until it is completed. */
  readonly sharing: Sharing | null;
};

export type TrackProgress = {
  readonly track: Track;
  /** Every step, and whether it is behind me. */
  readonly steps: readonly { readonly step: TrackStep; readonly done: boolean }[];
};

export type ThisWeek = {
  readonly today: LocalDate;
  readonly week: Week;
  readonly days: { readonly monday: LocalDate; readonly sunday: LocalDate };
  readonly standing: AbletonStanding;
  readonly menu: readonly MenuEntry[];
  /** Setup tasks that can still be completed in an Ableton-only week, without winning it. */
  readonly onTheSide: readonly Objective[];
  /** Tracks that aren't released yet, in the order they were started. */
  readonly tracks: readonly TrackProgress[];
  readonly releases: Releases;
  /** Songs that were set down. The ones that are ready come first. */
  readonly rests: readonly RestOverview[];
  /** Every week of the year. `null` is a week the app has no record of, because it is ahead or before the first use. */
  readonly year: { readonly year: number; readonly weeks: readonly { readonly id: WeekId; readonly status: Week["status"] | null }[] };
};

export type StartError = { readonly code: "not_enough_objectives"; readonly problems: readonly MenuProblem[] };
export type SwapError =
  | StartError
  | { readonly code: "week_closed" }
  | { readonly code: "not_on_menu" }
  | { readonly code: "already_completed" }
  | { readonly code: "objective_unavailable" }
  | { readonly code: "breaks_menu_rules"; readonly problems: readonly MenuProblem[] }
  | { readonly code: "changed_elsewhere" };
export type RenameError =
  | { readonly code: "title_required" }
  | { readonly code: "title_too_long"; readonly limit: number }
  | { readonly code: "objective_unknown" }
  | { readonly code: "changed_elsewhere" };

export const titleLimit = 200;

export type State = {
  readonly uploads: Records["uploads"];
  readonly removed: Records["removed"];
  readonly shares: Records["shares"];
  readonly rests: Records["rests"];
  readonly tracks: readonly Track[];
  readonly milestones: readonly Milestone[];
  readonly week: Week;
  readonly standing: AbletonStanding;
  readonly weeks: readonly Week[];
  readonly completions: readonly Completion[];
  readonly objectives: readonly Objective[];
};

export type Dependencies = {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly timeZone: TimeZone;
};

const attempts = 5;

/**
 * Reads the records, decides what to change and saves it. If something else was saved in between, it
 * starts again with fresh records, so a decision is never based on old ones.
 */
export async function update<T, E>(
  deps: Dependencies,
  owner: OwnerId,
  decide: (records: Records) => Result<{ readonly value: T; readonly changes: Changes | null }, E>,
): Promise<Result<T, E | { readonly code: "changed_elsewhere" }>> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const records = await deps.repository.read(owner);
    const decision = decide(records);
    if (!decision.ok) return decision;
    const { value, changes } = decision.value;
    if (changes === null) return ok(value);
    if ((await deps.repository.save(owner, records.version, changes)) === "saved") return ok(value);
  }
  return fail({ code: "changed_elsewhere" });
}

/** The current week, and what has to be saved if this is its first visit. */
function currentState(
  deps: Dependencies,
  owner: OwnerId,
  records: Records,
): Result<{ readonly state: State; readonly started: readonly Week[] }, StartError> {
  const current = weekAt(deps.clock.now(), deps.timeZone);
  const { weeks, completions, objectives, milestones, uploads, tracks, removed, shares, rests } = records;
  const abletonWeeks = new Set(weeks.filter((week) => isAbletonWeek(week, completions)).map((week) => week.id));
  const standing = abletonStanding(current, abletonWeeks);
  const rest = { standing, completions, objectives, uploads, tracks, milestones, removed, shares, rests };

  const existing = weeks.find((week) => week.id === current);
  if (existing !== undefined) return ok({ state: { ...rest, week: existing, weeks }, started: [] });

  const earlier = weeks.filter((week) => week.id < current);
  const menu = proposeMenu({
    mode: standing.mode,
    objectives,
    milestones,
    tracks,
    lastOffered: new Map(earlier.flatMap((week) => week.offered.map((id) => [id, week.id] as const))),
  });
  if (!menu.ok) return menu;

  const ids = menu.value.map((each) => each.id);
  const week: Week = { status: "open", id: current, ownerId: owner, menu: ids, offered: ids };
  // Weeks that passed without a visit were missed too.
  const last = earlier.at(-1);
  const skipped = last === undefined ? [] : weeksBetween(last.id, current);
  const ended = [
    ...earlier.map(closeWeek),
    ...skipped.map((id): Week => ({ status: "missed", id, ownerId: owner, menu: [], offered: [] })),
  ];
  const later = weeks.filter((each) => each.id > current);
  return ok({ state: { ...rest, week, weeks: [...ended, week, ...later] }, started: [...ended, week] });
}

/** Changes something in the current week, starting the week first if needed. */
export function updateWeek<T, E>(
  deps: Dependencies,
  owner: OwnerId,
  decide: (state: State) => Result<{ readonly value: T; readonly changes: Changes | null }, E>,
): Promise<Result<T, E | StartError | { readonly code: "changed_elsewhere" }>> {
  return update<T, E | StartError>(deps, owner, (records) => {
    const current = currentState(deps, owner, records);
    if (!current.ok) return current;
    const decision = decide(current.value.state);
    if (!decision.ok) return decision;
    const { value, changes } = decision.value;
    // A changed week comes last, so it replaces the one that was just started.
    const weeks = [...current.value.started, ...(changes?.weeks ?? [])];
    return ok({ value, changes: weeks.length === 0 && changes === null ? null : { ...changes, weeks } });
  });
}

export async function getThisWeek(
  deps: Dependencies,
  owner: OwnerId,
): Promise<Result<ThisWeek, StartError | { readonly code: "changed_elsewhere" }>> {
  const state = await updateWeek<State, never>(deps, owner, (value) => ok({ value, changes: null }));
  if (!state.ok) return state;
  const { week, standing, weeks, completions, objectives, tracks, shares } = state.value;
  const statuses = new Map(weeks.map((each) => [each.id, each.status]));
  const year = yearOf(week.id);
  const today = localDateAt(deps.clock.now(), deps.timeZone);
  return ok({
    today,
    week,
    days: weekDays(week.id),
    standing,
    menu: menuObjectives(week, state.value).map((objective) => {
      const completion = completionIn(week, objective.id, completions);
      return {
        objective,
        title: completion?.title ?? objective.title,
        // Finishing a track's step can finish a roadmap step that is on the menu too.
        completed: completion !== undefined || objective.progress === "done",
        completion: completion ?? null,
        alsoFinishes: completion === undefined ? finishedWith(objective, state.value) : [],
        rest: completion === undefined ? null : restOption(completion, state.value),
        sharing: completion === undefined ? null : sharingOf(completion, shares),
      };
    }),
    onTheSide:
      standing.mode === "ableton_only"
        ? availableObjectives(objectives).filter((each) => each.kind === "release_setup" && !week.menu.includes(each.id))
        : [],
    tracks: tracks.filter((each) => each.status !== "released").map((track) => ({ track, steps: stepsOf(track, objectives) })),
    releases: releases(state.value, standing.month, deps.timeZone),
    rests: restOverviews(state.value, today),
    year: { year, weeks: weeksInYear(year).map((id) => ({ id, status: statuses.get(id) ?? null })) },
  });
}

/** The objectives that could replace one on the menu without breaking a rule. */
export function getSwapOptions(
  deps: Dependencies,
  owner: OwnerId,
  replaced: ObjectiveId,
): Promise<Result<readonly Objective[], SwapError>> {
  return updateWeek<readonly Objective[], SwapError>(deps, owner, (state) => {
    const blocked = swapBlocked(state, replaced);
    if (blocked !== null) return fail(blocked);
    const value = offerableObjectives(state.objectives, state.tracks).filter(
      (each) => !state.week.menu.includes(each.id) && swapProblems(state, replaced, each).length === 0,
    );
    return ok({ value, changes: null });
  });
}

export function swapObjective(
  deps: Dependencies,
  owner: OwnerId,
  swap: { readonly replaced: ObjectiveId; readonly replacement: ObjectiveId },
): Promise<Result<null, SwapError>> {
  return updateWeek<null, SwapError>(deps, owner, (state) => {
    const { week } = state;
    const blocked = swapBlocked(state, swap.replaced);
    if (blocked !== null) return fail(blocked);

    const replacement = offerableObjectives(state.objectives, state.tracks).find((each) => each.id === swap.replacement);
    if (replacement === undefined) return fail({ code: "objective_unavailable" });
    const problems = swapProblems(state, swap.replaced, replacement);
    if (problems.length > 0) return fail({ code: "breaks_menu_rules", problems });

    const menu = week.menu.map((id) => (id === swap.replaced ? replacement.id : id));
    const offered = [...new Set([...week.offered, replacement.id])];
    return ok({ value: null, changes: { weeks: [{ ...week, menu, offered }] } });
  });
}

/** Changes an objective's title everywhere. Completions keep the title they were recorded with. */
export async function renameObjective(
  deps: Dependencies,
  owner: OwnerId,
  objective: ObjectiveId,
  input: string,
): Promise<Result<null, RenameError>> {
  const title = cleanTitle(input, titleLimit);
  if (!title.ok) return title;
  return update<null, RenameError>(deps, owner, ({ objectives }) => {
    const found = objectives.find((each) => each.id === objective);
    if (found === undefined) return fail({ code: "objective_unknown" });
    return ok({ value: null, changes: { objectives: [{ ...found, title: title.value }] } });
  });
}

/** Tidies a title, and refuses one that is empty or too long. */
export function cleanTitle(
  input: string,
  limit: number,
): Result<string, { readonly code: "title_required" } | { readonly code: "title_too_long"; readonly limit: number }> {
  const title = input.trim().replaceAll(/\s+/g, " ");
  if (title === "") return fail({ code: "title_required" });
  return title.length > limit ? fail({ code: "title_too_long", limit }) : ok(title);
}

/** The roadmap steps that completing an objective finishes along with it. */
export function finishedWith(objective: Objective, state: Pick<State, "tracks" | "objectives" | "milestones">): readonly Objective[] {
  const track = state.tracks.find((each) => each.id === objective.trackId);
  if (track === undefined || objective.trackStep === null) return [];
  return roadmapStepsFinishedBy(objective.trackStep, track, state);
}

/** A track can start partway, and then the steps before that have no objective. */
function stepsOf(track: Track, objectives: readonly Objective[]): TrackProgress["steps"] {
  const left = objectives.filter((each) => each.trackId === track.id && each.progress === "to_do").map((each) => each.trackStep);
  return trackSteps.map((step) => ({ step, done: !left.includes(step) }));
}

/** What is on a week's menu. Something completed this week stays there after it is taken off the roadmap. */
export function menuObjectives(
  week: Week,
  { objectives, removed }: Pick<State, "objectives" | "removed">,
): readonly Objective[] {
  return week.menu.flatMap((id) => [...objectives, ...removed].filter((each) => each.id === id));
}

/** The latest completion of an objective in a week. */
export function completionIn(
  week: Week,
  objective: ObjectiveId,
  completions: readonly Completion[],
): Completion | undefined {
  return completions.findLast((each) => each.weekId === week.id && each.objectiveId === objective);
}

function swapBlocked(state: State, replaced: ObjectiveId): SwapError | null {
  if (state.week.status === "missed") return { code: "week_closed" };
  if (!state.week.menu.includes(replaced)) return { code: "not_on_menu" };
  if (completionIn(state.week, replaced, state.completions) !== undefined) return { code: "already_completed" };
  return null;
}

/**
 * The rules a swap would break. A rule the menu already breaks doesn't count, which can happen when
 * completing something unlocks the first setup task after the week has started.
 */
function swapProblems(state: State, replaced: ObjectiveId, replacement: Objective): readonly MenuProblem[] {
  const { objectives, tracks } = state;
  const available = offerableObjectives(objectives, tracks);
  const before = menuObjectives(state.week, state);
  const after = before.map((each) => (each.id === replaced ? replacement : each));
  const existing = menuProblems(before, state.standing.mode, available);
  return menuProblems(after, state.standing.mode, available).filter((each) => !existing.includes(each));
}
