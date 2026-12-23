import type { MenuMode } from "./ableton-minimum.ts";
import type { WeekId } from "./calendar.ts";
import type { ObjectiveId } from "./ids.ts";
import { availableObjectives, milestoneStatuses, type Milestone, type Objective } from "./objective.ts";
import { fail, ok, type Result } from "./result.ts";

export const menuLimits = { min: 3, max: 5 } as const;
const proposedSize = 4;

export type MenuProblem =
  | "too_few"
  | "too_many"
  | "repeated"
  | "needs_ableton"
  | "needs_tiny"
  | "needs_release_setup"
  | "only_ableton_allowed";

/**
 * Checks a menu against the rules. `available` decides whether a setup objective is still owed.
 *
 * It doesn't check that each item can still be done, because an objective completed this week stays on
 * the menu. Whoever adds an item must take it from `availableObjectives`.
 */
export function menuProblems(
  menu: readonly Objective[],
  mode: MenuMode,
  available: readonly Objective[],
): readonly MenuProblem[] {
  const problems: MenuProblem[] = [];
  const isSetup = (each: Objective): boolean => each.kind === "release_setup";
  if (menu.length < menuLimits.min) problems.push("too_few");
  if (menu.length > menuLimits.max) problems.push("too_many");
  if (new Set(menu.map((each) => each.id)).size < menu.length) problems.push("repeated");
  if (!menu.some((each) => each.countsAsAbleton)) problems.push("needs_ableton");
  if (!menu.some((each) => each.size === "tiny")) problems.push("needs_tiny");
  if (mode === "ableton_only") {
    if (!menu.every((each) => each.countsAsAbleton)) problems.push("only_ableton_allowed");
  } else if (available.some(isSetup) && !menu.some(isSetup)) {
    problems.push("needs_release_setup");
  }
  return problems;
}

export type MenuRequest = {
  readonly mode: MenuMode;
  readonly objectives: readonly Objective[];
  readonly milestones: readonly Milestone[];
  /** The last week each objective was offered, so the menu rotates. */
  readonly lastOffered: ReadonlyMap<ObjectiveId, WeekId>;
};

/**
 * Proposes a week's menu. The same input always gives the same menu.
 *
 * It offers an Ableton objective, the next one-time step in the current stage (or another Ableton
 * objective), a tiny Ableton objective, and a setup objective from the earliest stage that has one.
 * Optional setup from earlier stages takes its turn alongside.
 */
export function proposeMenu(
  request: MenuRequest,
): Result<readonly Objective[], { readonly code: "not_enough_objectives"; readonly problems: readonly MenuProblem[] }> {
  const { mode, objectives, milestones, lastOffered } = request;
  const statuses = milestoneStatuses(milestones, objectives);
  const stage = new Map(milestones.map((each) => [each.id, each.position]));
  const stageOf = (each: Objective): number =>
    (each.milestoneId === null ? undefined : stage.get(each.milestoneId)) ?? Number.MAX_SAFE_INTEGER;

  const available = availableObjectives(objectives);
  const pool = available
    .filter((each) => mode !== "ableton_only" || each.countsAsAbleton)
    .toSorted(
      (a, b) =>
        (lastOffered.get(a.id) ?? "").localeCompare(lastOffered.get(b.id) ?? "") ||
        Number(a.optional) - Number(b.optional) ||
        a.position - b.position,
    );

  const chosen: Objective[] = [];
  const pick = (matches: (each: Objective) => boolean): void => {
    const next = pool.find((each) => !chosen.includes(each) && matches(each));
    if (next !== undefined) chosen.push(next);
  };

  const setup = pool.filter((each) => each.kind === "release_setup");
  // An optional task that is never done must not hold back the setup work of later stages.
  const requiredSetup = setup.filter((each) => !each.optional);
  const setupStage = Math.min(...(requiredSetup.length > 0 ? requiredSetup : setup).map(stageOf));

  pick((each) => each.countsAsAbleton && each.size === "normal" && each.progress === "repeatable");
  pick(
    (each) =>
      each.kind !== "release_setup" &&
      each.progress === "to_do" &&
      each.milestoneId !== null &&
      statuses.get(each.milestoneId) === "current",
  );
  pick((each) => each.countsAsAbleton && each.size === "tiny");
  pick((each) => setup.includes(each) && (stageOf(each) === setupStage || (each.optional && stageOf(each) < setupStage)));
  while (chosen.length < proposedSize) {
    const before = chosen.length;
    pick((each) => each.countsAsAbleton && each.progress === "repeatable");
    if (chosen.length === before) break;
  }

  const order = (each: Objective): number => (each.kind === "release_setup" ? 2 : each.size === "tiny" ? 1 : 0);
  const menu = chosen.toSorted((a, b) => order(a) - order(b));
  const problems = menuProblems(menu, mode, available);
  return problems.length === 0 ? ok(menu) : fail({ code: "not_enough_objectives", problems });
}
