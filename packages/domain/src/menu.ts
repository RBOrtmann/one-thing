import type { MenuMode } from "./ableton-minimum.ts";
import type { WeekId } from "./calendar.ts";
import type { ObjectiveId } from "./ids.ts";
import { byRoadmapOrder, milestoneStatuses, type Milestone, type Objective } from "./objective.ts";
import { fail, ok, type Result } from "./result.ts";
import { offerableObjectives, roadmapStepsCovered, type Track } from "./track.ts";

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
 * the menu. Whoever adds an item must take it from `offerableObjectives`.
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
  readonly tracks: readonly Track[];
  /** The last week each objective was offered, so the menu rotates. */
  readonly lastOffered: ReadonlyMap<ObjectiveId, WeekId>;
};

/**
 * Proposes a week's menu. The same input always gives the same menu, and it finds a valid one whenever
 * the available objectives allow it.
 *
 * It offers the current track's next step (or an Ableton objective without one), the next one-time step
 * in the current stage (or another Ableton objective), a tiny objective, and a setup objective from the
 * earliest stage that has one. Optional setup takes its turn alongside. Work from later stages is used only
 * if nothing else fills the menu.
 */
export function proposeMenu(
  request: MenuRequest,
): Result<readonly Objective[], { readonly code: "not_enough_objectives"; readonly problems: readonly MenuProblem[] }> {
  const { mode, objectives, milestones, tracks, lastOffered } = request;
  const statuses = milestoneStatuses(milestones, objectives);
  const stage = new Map(milestones.map((each) => [each.id, each.position]));
  const stageOf = (each: Objective): number =>
    (each.milestoneId === null ? undefined : stage.get(each.milestoneId)) ?? Number.MAX_SAFE_INTEGER;

  const inOrder = byRoadmapOrder(milestones);
  const available = offerableObjectives(objectives, tracks);
  const covered = roadmapStepsCovered(tracks, request);
  const pool = available
    .filter((each) => mode !== "ableton_only" || each.countsAsAbleton)
    .toSorted(
      (a, b) =>
        (lastOffered.get(a.id) ?? "").localeCompare(lastOffered.get(b.id) ?? "") ||
        Number(a.optional) - Number(b.optional) ||
        inOrder(a, b),
    );

  const chosen: Objective[] = [];
  /** Adds the first objective that matches, trying each description in turn. */
  const pick = (...preferences: ((each: Objective) => boolean)[]): void => {
    for (const matches of preferences) {
      const next = pool.find((each) => !chosen.includes(each) && matches(each));
      if (next === undefined) continue;
      chosen.push(next);
      return;
    }
  };

  const isTiny = (each: Objective): boolean => each.size === "tiny";
  const isAbleton = (each: Objective): boolean => each.countsAsAbleton;
  const isTrackStep = (each: Objective): boolean => each.trackId !== null;
  // Not tied to a stage or a track, so it can be offered in any week.
  const isAnytimeAbleton = (each: Objective): boolean =>
    each.countsAsAbleton &&
    !isTrackStep(each) && (each.progress === "repeatable" || each.milestoneId === null);
  const isNextStep = (each: Objective): boolean =>
    each.kind !== "release_setup" &&
    !covered.has(each.id) &&
    each.progress === "to_do" &&
    each.milestoneId !== null &&
    statuses.get(each.milestoneId) === "current";

  // An optional task that is never done must not hold back the setup work of later stages.
  const setupStage = Math.min(
    ...pool.filter((each) => each.kind === "release_setup" && !each.optional).map(stageOf),
  );
  const isDueSetup = (each: Objective): boolean =>
    each.kind === "release_setup" &&
    (each.optional ? stageOf(each) <= setupStage : stageOf(each) === setupStage);

  // Finishing something comes before starting something new.
  pick(isTrackStep, (each) => isAnytimeAbleton(each) && !isTiny(each), isAnytimeAbleton);
  pick(isNextStep);
  if (!chosen.some((each) => isTiny(each) && each.countsAsAbleton)) {
    pick((each) => isAnytimeAbleton(each) && isTiny(each));
  }
  pick(isDueSetup);
  // The usual choices weren't there, so fill the required roles from what is due, then from any stage.
  if (!chosen.some(isAbleton)) pick((each) => isAbleton(each) && isNextStep(each), isAbleton);
  if (!chosen.some(isTiny)) {
    pick((each) => isTiny(each) && (isDueSetup(each) || isNextStep(each)), isTiny);
  }
  while (chosen.length < proposedSize) {
    const before = chosen.length;
    pick(isAnytimeAbleton, ...(chosen.length < menuLimits.min ? [isDueSetup, isNextStep, () => true] : []));
    if (chosen.length === before) break;
  }

  const order = (each: Objective): number => (isTrackStep(each) ? 0 : each.kind === "release_setup" ? 3 : isTiny(each) ? 2 : 1);
  const menu = chosen.toSorted((a, b) => order(a) - order(b));
  const problems = menuProblems(menu, mode, available);
  return problems.length === 0 ? ok(menu) : fail({ code: "not_enough_objectives", problems });
}
