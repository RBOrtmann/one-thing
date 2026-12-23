import { abletonStanding, type AbletonStanding } from "./ableton-minimum.ts";
import {
  weekAt, weekDays, weeksBetween, weeksInYear, yearOf, type LocalDate, type TimeZone, type WeekId,
} from "./calendar.ts";
import type { ObjectiveId, OwnerId } from "./ids.ts";
import { menuProblems, proposeMenu, type MenuProblem } from "./menu.ts";
import { availableObjectives, type Objective } from "./objective.ts";
import type { Clock, Repository, Roadmap } from "./ports.ts";
import { fail, ok, type Result } from "./result.ts";
import { closeWeek, isAbletonWeek, type Completion, type Week } from "./week.ts";

export type ThisWeek = {
  readonly week: Week;
  readonly days: { readonly monday: LocalDate; readonly sunday: LocalDate };
  readonly standing: AbletonStanding;
  readonly menu: readonly { readonly objective: Objective; readonly completed: boolean }[];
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
  | { readonly code: "objective_unknown" };

export const titleLimit = 200;

export type State = {
  readonly week: Week;
  readonly standing: AbletonStanding;
  readonly weeks: readonly Week[];
  readonly completions: readonly Completion[];
  readonly roadmap: Roadmap;
};

export type Dependencies = {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly timeZone: TimeZone;
};

/** Reads everything about the current week, starting the week first if this is its first visit. */
export async function loadState(deps: Dependencies, owner: OwnerId): Promise<Result<State, StartError>> {
  const current = weekAt(deps.clock.now(), deps.timeZone);
  const { repository } = deps;
  const [roadmap, completions, stored] = await Promise.all([
    repository.roadmap(owner),
    repository.completions(owner),
    repository.weeks(owner),
  ]);
  const abletonWeeks = new Set(stored.filter((week) => isAbletonWeek(week, completions)).map((week) => week.id));
  const standing = abletonStanding(current, abletonWeeks);

  const existing = stored.find((week) => week.id === current);
  if (existing !== undefined) return ok({ week: existing, standing, weeks: stored, completions, roadmap });

  const earlier = stored.filter((week) => week.id < current);
  const menu = proposeMenu({
    mode: standing.mode,
    objectives: roadmap.objectives,
    milestones: roadmap.milestones,
    lastOffered: new Map(earlier.flatMap((week) => week.menu.map((id) => [id, week.id] as const))),
  });
  if (!menu.ok) return menu;

  // Weeks that passed without a visit were missed too.
  const last = earlier.at(-1);
  const skipped = last === undefined ? [] : weeksBetween(last.id, current);
  await repository.startWeek(
    { status: "open", id: current, ownerId: owner, menu: menu.value.map((each) => each.id) },
    [
      ...earlier.filter((week) => week.status === "open").map(closeWeek),
      ...skipped.map((id) => ({ status: "missed", id, ownerId: owner, menu: [] }) as const),
    ],
  );
  const weeks = await repository.weeks(owner);
  const week = weeks.find((each) => each.id === current);
  if (week === undefined) throw new Error(`Week ${current} was saved but can't be read back`);
  return ok({ week, standing, weeks, completions, roadmap });
}

export async function getThisWeek(deps: Dependencies, owner: OwnerId): Promise<Result<ThisWeek, StartError>> {
  const state = await loadState(deps, owner);
  if (!state.ok) return state;
  const { week, standing, weeks, completions, roadmap } = state.value;
  const statuses = new Map(weeks.map((each) => [each.id, each.status]));
  const year = yearOf(week.id);
  return ok({
    week,
    days: weekDays(week.id),
    standing,
    menu: menuObjectives(week, roadmap.objectives).map((objective) => ({
      objective,
      completed: wasCompletedIn(week, objective.id, completions),
    })),
    year: { year, weeks: weeksInYear(year).map((id) => ({ id, status: statuses.get(id) ?? null })) },
  });
}

/** The objectives that could replace one on the menu without breaking a rule. */
export async function getSwapOptions(
  deps: Dependencies,
  owner: OwnerId,
  replaced: ObjectiveId,
): Promise<Result<readonly Objective[], SwapError>> {
  const state = await loadState(deps, owner);
  if (!state.ok) return state;
  const { objectives } = state.value.roadmap;
  const blocked = swapBlocked(state.value, replaced);
  if (blocked !== null) return fail(blocked);
  return ok(
    availableObjectives(objectives).filter(
      (each) => !state.value.week.menu.includes(each.id) && swapProblems(state.value, replaced, each).length === 0,
    ),
  );
}

export async function swapObjective(
  deps: Dependencies,
  owner: OwnerId,
  swap: { readonly replaced: ObjectiveId; readonly replacement: ObjectiveId },
): Promise<Result<null, SwapError>> {
  const state = await loadState(deps, owner);
  if (!state.ok) return state;
  const { week, roadmap } = state.value;
  const blocked = swapBlocked(state.value, swap.replaced);
  if (blocked !== null) return fail(blocked);

  const replacement = availableObjectives(roadmap.objectives).find((each) => each.id === swap.replacement);
  if (replacement === undefined) return fail({ code: "objective_unavailable" });
  const problems = swapProblems(state.value, swap.replaced, replacement);
  if (problems.length > 0) return fail({ code: "breaks_menu_rules", problems });

  const menu = week.menu.map((id) => (id === swap.replaced ? replacement.id : id));
  const saved = await deps.repository.replaceMenu(week, menu);
  return saved === "saved" ? ok(null) : fail({ code: "changed_elsewhere" });
}

/** Changes an objective's title everywhere. Completions keep the title they were recorded with. */
export async function renameObjective(
  deps: Dependencies,
  owner: OwnerId,
  objective: ObjectiveId,
  input: string,
): Promise<Result<null, RenameError>> {
  const title = input.trim();
  if (title === "") return fail({ code: "title_required" });
  if (title.length > titleLimit) return fail({ code: "title_too_long", limit: titleLimit });
  const found = await deps.repository.renameObjective(owner, objective, title);
  return found ? ok(null) : fail({ code: "objective_unknown" });
}

function menuObjectives(week: Week, objectives: readonly Objective[]): readonly Objective[] {
  return week.menu.flatMap((id) => objectives.filter((each) => each.id === id));
}

function wasCompletedIn(week: Week, objective: ObjectiveId, completions: readonly Completion[]): boolean {
  return completions.some((each) => each.weekId === week.id && each.objectiveId === objective);
}

function swapBlocked(state: State, replaced: ObjectiveId): SwapError | null {
  if (state.week.status === "missed") return { code: "week_closed" };
  if (!state.week.menu.includes(replaced)) return { code: "not_on_menu" };
  if (wasCompletedIn(state.week, replaced, state.completions)) return { code: "already_completed" };
  return null;
}

function swapProblems(state: State, replaced: ObjectiveId, replacement: Objective): readonly MenuProblem[] {
  const { objectives } = state.roadmap;
  const menu = menuObjectives(state.week, objectives).map((each) => (each.id === replaced ? replacement : each));
  return menuProblems(menu, state.standing.mode, availableObjectives(objectives));
}
