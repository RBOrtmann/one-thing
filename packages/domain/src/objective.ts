import type { MilestoneId, ObjectiveId, OwnerId, TrackId } from "./ids.ts";
import type { NonEmpty } from "./result.ts";
import type { ProofType } from "./proof.ts";
import type { TrackStep } from "./track.ts";

export type ObjectiveKind = "ableton" | "release_setup" | "publish";
export type ObjectiveSize = "tiny" | "normal";

/** A repeatable objective is never used up. A one-time objective is either still to do or done. */
export type Progress = "repeatable" | "to_do" | "done";

export type Objective = {
  readonly id: ObjectiveId;
  readonly ownerId: OwnerId;
  readonly title: string;
  readonly kind: ObjectiveKind;
  readonly size: ObjectiveSize;
  readonly acceptedProofs: NonEmpty<ProofType>;
  readonly countsAsAbleton: boolean;
  readonly progress: Progress;
  /** An optional objective doesn't hold up its milestone. */
  readonly optional: boolean;
  readonly milestoneId: MilestoneId | null;
  readonly prerequisites: readonly ObjectiveId[];
  /** Order within its stage, or among the ones that belong to none. */
  readonly position: number;
  /** The track this is a step of, or null if it belongs to no track. */
  readonly trackId: TrackId | null;
  /** The step it is. A roadmap objective has one too if finishing a track can finish it. */
  readonly trackStep: TrackStep | null;
};

export type Milestone = {
  readonly id: MilestoneId;
  readonly ownerId: OwnerId;
  readonly title: string;
  readonly note: string | null;
  readonly position: number;
};

export type MilestoneStatus = "done" | "current" | "later";

/** Objectives that can be worked on now: not done, and with every prerequisite done. */
export function availableObjectives(objectives: readonly Objective[]): readonly Objective[] {
  const unfinished = new Set(objectives.filter((each) => each.progress === "to_do").map((each) => each.id));
  return objectives.filter(
    (each) => each.progress !== "done" && !each.prerequisites.some((required) => unfinished.has(required)),
  );
}

/** Sorts by stage, then by place within it. What belongs to no stage comes last. */
export function byRoadmapOrder(milestones: readonly Milestone[]): (a: Objective, b: Objective) => number {
  const stages = new Map(milestones.map((each) => [each.id, each.position]));
  const stageOf = (each: Objective): number =>
    (each.milestoneId === null ? undefined : stages.get(each.milestoneId)) ?? Number.MAX_SAFE_INTEGER;
  return (a, b) => stageOf(a) - stageOf(b) || a.position - b.position;
}

/** A milestone is done when its required objectives are. The first one that isn't done is current. */
export function milestoneStatuses(
  milestones: readonly Milestone[],
  objectives: readonly Objective[],
): ReadonlyMap<MilestoneId, MilestoneStatus> {
  const statuses = new Map<MilestoneId, MilestoneStatus>();
  let foundCurrent = false;
  for (const milestone of milestones.toSorted((a, b) => a.position - b.position)) {
    const isDone = !objectives.some(
      (each) => each.milestoneId === milestone.id && each.progress === "to_do" && !each.optional,
    );
    if (isDone) {
      statuses.set(milestone.id, "done");
    } else {
      statuses.set(milestone.id, foundCurrent ? "later" : "current");
      foundCurrent = true;
    }
  }
  return statuses;
}
