import type { MilestoneId, ObjectiveId, OwnerId } from "./ids.ts";
import { menuProblems } from "./menu.ts";
import { byRoadmapOrder, milestoneStatuses, type Objective, type ObjectiveKind, type ObjectiveSize } from "./objective.ts";
import type { Changes, Records } from "./ports.ts";
import type { ProofType } from "./proof.ts";
import { fail, ok, type NonEmpty, type Result } from "./result.ts";
import {
  cleanTitle, completionIn, menuObjectives, titleLimit, update, updateWeek, type Dependencies, type StartError, type State,
} from "./this-week.ts";
import { offerableObjectives, roadmapStepsCovered } from "./track.ts";

/** What I can say about an objective on the roadmap. The rest follows from it. */
export type ObjectiveDetails = {
  readonly title: string;
  readonly size: ObjectiveSize;
  /** Publishing always takes a link, whatever this says. */
  readonly acceptedProofs: NonEmpty<ProofType>;
  readonly place: ObjectivePlace;
};

export type ObjectivePlace =
  /** Ableton work that is never used up, so any week can offer it. */
  | { readonly type: "any_week" }
  /** Done once, as part of a stage. */
  | {
      readonly type: "stage";
      readonly milestoneId: MilestoneId;
      readonly kind: ObjectiveKind;
      readonly optional: boolean;
      readonly prerequisites: readonly ObjectiveId[];
    };

export type EditError =
  | StartError
  | { readonly code: "title_required" }
  | { readonly code: "title_too_long"; readonly limit: number }
  | { readonly code: "objective_unknown" }
  | { readonly code: "stage_unknown" }
  | { readonly code: "objective_done" }
  | { readonly code: "waits_in_circle" }
  | { readonly code: "needed_for_menus" }
  | { readonly code: "changed_elsewhere" };

type RoadmapPart = Pick<Records, "milestones" | "objectives">;

/**
 * The least that can be repeated in any week. With this much left, there is always a menu to offer, even in an
 * Ableton-only week after everything else is done.
 */
export const alwaysNeeded = { ableton: 3, tiny: 1 } as const;

/** Adds an objective at the end of its stage, or of the ones for any week. */
export async function addObjective(
  deps: Dependencies & { readonly ids: { objective(): ObjectiveId } },
  owner: OwnerId,
  details: ObjectiveDetails,
): Promise<Result<ObjectiveId, EditError>> {
  const id = deps.ids.objective();
  // The week isn't needed, so this still works when there is too little left to make a menu.
  return update<ObjectiveId, EditError>(deps, owner, (records) => {
    const added = describe(details, records, { id, ownerId: owner, position: nextPosition(records), trackStep: null });
    return added.ok ? ok({ value: id, changes: { objectives: [added.value] } }) : added;
  });
}

/** Changes everything about an objective that isn't done. Completions keep what they were recorded with. */
export function editObjective(
  deps: Dependencies,
  owner: OwnerId,
  id: ObjectiveId,
  details: ObjectiveDetails,
): Promise<Result<null, EditError>> {
  return updateWeek<null, EditError>(deps, owner, (state) => {
    const found = editable(state, id);
    if (!found.ok) return found;
    const before = found.value;
    const edited = describe(details, state, before);
    if (!edited.ok) return edited;
    const isMoved = edited.value.milestoneId !== before.milestoneId;
    const saved = isMoved ? { ...edited.value, position: nextPosition(state) } : edited.value;
    const objectives = state.objectives.map((each) => (each.id === id ? saved : each));
    if (runsShort(state.objectives, objectives)) return fail({ code: "needed_for_menus" });
    return ok({ value: null, changes: { objectives: [saved], ...menuAfter(state, objectives) } });
  });
}

/** Takes an objective off the roadmap and this week's menu. It is kept apart, so it can be put back. */
export function removeObjective(deps: Dependencies, owner: OwnerId, id: ObjectiveId): Promise<Result<null, EditError>> {
  return updateWeek<null, EditError>(deps, owner, (state) => {
    // Pressing it twice, or in two windows, comes to the same.
    if (state.removed.some((each) => each.id === id)) return ok({ value: null, changes: null });
    const found = editable(state, id);
    if (!found.ok) return found;
    const objectives = state.objectives.filter((each) => each.id !== id);
    if (runsShort(state.objectives, objectives)) return fail({ code: "needed_for_menus" });
    return ok({ value: null, changes: { removed: [found.value], ...menuAfter(state, objectives) } });
  });
}

/** Puts a removed objective back where it was. */
export function restoreObjective(deps: Dependencies, owner: OwnerId, id: ObjectiveId): Promise<Result<null, EditError>> {
  return updateWeek<null, EditError>(deps, owner, (state) => {
    if (state.objectives.some((each) => each.id === id)) return ok({ value: null, changes: null });
    const found = state.removed.find((each) => each.id === id);
    if (found === undefined) return fail({ code: "objective_unknown" });
    // What it waited for may have been changed to wait for it in the meantime.
    const prerequisites = found.prerequisites.filter((each) => !waitsFor(each, id, state.objectives));
    const restored = { ...found, prerequisites };
    const objectives = [...state.objectives, restored];
    return ok({ value: null, changes: { objectives: [restored], ...menuAfter(state, objectives) } });
  });
}

/** Puts the objectives of one stage in a new order, or with `null`, the ones for any week. */
export function reorderObjectives(
  deps: Dependencies,
  owner: OwnerId,
  stage: MilestoneId | null,
  order: readonly ObjectiveId[],
): Promise<Result<null, EditError>> {
  return update<null, EditError>(deps, owner, ({ milestones, objectives }) => {
    if (stage !== null && !milestones.some((each) => each.id === stage)) return fail({ code: "stage_unknown" });
    const current = objectives
      .filter((each) => (stage === null ? each.progress === "repeatable" : each.milestoneId === stage))
      .toSorted((a, b) => a.position - b.position);
    const moved = order.flatMap((id) => current.filter((each) => each.id === id));
    // Something was added, removed or moved in another window, so this order is about an older list.
    if (moved.length !== current.length || new Set(moved).size !== current.length || order.length !== current.length) {
      return fail({ code: "changed_elsewhere" });
    }
    const changed = moved.flatMap((each, index) => {
      const position = current[index]?.position ?? each.position;
      return position === each.position ? [] : [{ ...each, position }];
    });
    return ok({ value: null, changes: changed.length === 0 ? null : { objectives: changed } });
  });
}

/** An objective that is on the roadmap and not done. The steps of a track belong to the track instead. */
function editable(state: State, id: ObjectiveId): Result<Objective, EditError> {
  const found = state.objectives.find((each) => each.id === id && each.trackId === null);
  if (found === undefined) return fail({ code: "objective_unknown" });
  return found.progress === "done" ? fail({ code: "objective_done" }) : ok(found);
}

function describe(
  { title: input, size, acceptedProofs, place }: ObjectiveDetails,
  { milestones, objectives }: RoadmapPart,
  { id, ownerId, position, trackStep }: Pick<Objective, "id" | "ownerId" | "position" | "trackStep">,
): Result<Objective, EditError> {
  const title = cleanTitle(input, titleLimit);
  if (!title.ok) return title;
  const shared = { id, ownerId, title: title.value, size, position, trackId: null };
  switch (place.type) {
    case "any_week":
      return ok({
        ...shared, acceptedProofs, kind: "ableton", countsAsAbleton: true, progress: "repeatable", optional: false,
        milestoneId: null, prerequisites: [], trackStep: null,
      });
    case "stage": {
      const { milestoneId, kind, optional } = place;
      const prerequisites = [...new Set(place.prerequisites)];
      if (!milestones.some((each) => each.id === milestoneId)) return fail({ code: "stage_unknown" });
      if (prerequisites.some((each) => waitsFor(each, id, objectives))) return fail({ code: "waits_in_circle" });
      const isStep = (each: ObjectiveId): boolean => objectives.some((one) => one.id === each && one.milestoneId !== null);
      if (!prerequisites.every(isStep)) return fail({ code: "objective_unknown" });
      return ok({
        ...shared, kind, optional, milestoneId, prerequisites,
        acceptedProofs: kind === "publish" ? ["link"] : acceptedProofs,
        countsAsAbleton: kind === "ableton",
        progress: "to_do",
        // A track's step can only finish the same kind of work.
        trackStep: trackStep !== null && kind === (trackStep === "publish" ? "publish" : "ableton") ? trackStep : null,
      });
    }
  }
}

/** Whether one objective is the other, or can't start until the other is done. */
function waitsFor(from: ObjectiveId, target: ObjectiveId, objectives: readonly Objective[]): boolean {
  const seen = new Set<ObjectiveId>();
  const next = [from];
  for (let id = next.pop(); id !== undefined; id = next.pop()) {
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    next.push(...(objectives.find((each) => each.id === id && each.progress === "to_do")?.prerequisites ?? []));
  }
  return false;
}

/** After everything there is, including what was removed, so nothing that is put back shares a place. */
function nextPosition({ objectives, removed }: Pick<Records, "objectives" | "removed">): number {
  return Math.max(0, ...[...objectives, ...removed].map((each) => each.position)) + 1;
}

/** Whether a change leaves too little for every week. If it was too little already, any change is allowed. */
function runsShort(before: readonly Objective[], after: readonly Objective[]): boolean {
  const isEnough = (objectives: readonly Objective[]): boolean => {
    const always = objectives.filter((each) => each.progress === "repeatable" && each.countsAsAbleton);
    return always.length >= alwaysNeeded.ableton && always.filter((each) => each.size === "tiny").length >= alwaysNeeded.tiny;
  };
  return isEnough(before) && !isEnough(after);
}

/**
 * Keeps this week's menu within its rules after the roadmap changed. Whatever can no longer be done, or no longer
 * fits, gives its place to something else. What is completed stays.
 */
function menuAfter(state: State, objectives: readonly Objective[]): Pick<Changes, "weeks"> {
  const { week, standing, completions, tracks, milestones } = state;
  const availableBefore = offerableObjectives(state.objectives, tracks);
  const available = offerableObjectives(objectives, tracks);
  const before = menuObjectives(week, state);
  const existing = menuProblems(before, standing.mode, availableBefore);
  const fits = (menu: readonly Objective[]): boolean =>
    menuProblems(menu, standing.mode, available).every((problem) => existing.includes(problem));

  const statuses = milestoneStatuses(milestones, objectives);
  const covered = roadmapStepsCovered(tracks, { objectives, milestones });
  const inOrder = byRoadmapOrder(milestones);
  const isHeldBack = (each: Objective): boolean =>
    covered.has(each.id) || (each.milestoneId !== null && statuses.get(each.milestoneId) === "later");

  const isOpen = (each: Objective): boolean => completionIn(week, each.id, completions) === undefined;
  let menu: readonly Objective[] = before.map((each) => (isOpen(each) ? (objectives.find((one) => one.id === each.id) ?? each) : each));
  for (const old of before.filter((each) => isOpen(each) && availableBefore.includes(each))) {
    // Making room for another may have taken it off already.
    if (!menu.some((each) => each.id === old.id)) continue;
    const now = available.find((each) => each.id === old.id);
    if (now === old || (now !== undefined && fits(menu))) continue;
    menu = withoutOne(menu, old);
  }
  const ids = menu.map((each) => each.id);
  if (ids.length === week.menu.length && ids.every((id, index) => id === week.menu[index])) return {};
  return { weeks: [{ ...week, menu: ids, offered: [...new Set([...week.offered, ...ids])] }] };

  /** Prefers the same kind of work, then a stage I have reached, then what this week hasn't offered yet. */
  function withoutOne(current: readonly Objective[], gone: Objective): readonly Objective[] {
    const rank = (each: Objective): number =>
      4 * Number(each.kind !== gone.kind) + 2 * Number(isHeldBack(each)) + Number(week.offered.includes(each.id));
    const fillers = available
      .filter((each) => each.id !== gone.id && !current.some((one) => one.id === each.id))
      .toSorted((a, b) => rank(a) - rank(b) || inOrder(a, b));
    const place = current.findIndex((each) => each.id === gone.id);
    const replacedBy = (...others: readonly Objective[]): readonly Objective[] => current.toSpliced(place, 1, ...others);
    /** It may have filled two roles that nothing else fills alone, so this tries every two. */
    const firstPair = (menuWith: (one: Objective, other: Objective) => readonly Objective[]): readonly Objective[] | undefined => {
      for (const one of fillers) {
        for (const other of fillers) {
          const pair = menuWith(one, other);
          if (fits(pair)) return pair;
        }
      }
      return undefined;
    };
    const menuWithAll = fillers.map((each) => replacedBy(each)).find(fits) ?? firstPair(replacedBy);
    if (menuWithAll !== undefined) return menuWithAll;
    // On a full menu, two only fit if something else makes room. The current track's step never does.
    // A roadmap step that a track finished is done without a completion of its own.
    const spare = current.filter((each) => each.id !== gone.id && each.trackId === null && each.progress !== "done" && isOpen(each));
    for (const out of spare.toReversed()) {
      const menuWithRoom = firstPair((one, other) => replacedBy(one).map((each) => (each === out ? other : each)));
      if (menuWithRoom !== undefined) return menuWithRoom;
    }
    return replacedBy();
  }
}
