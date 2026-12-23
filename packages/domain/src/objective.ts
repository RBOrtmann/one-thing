import type { MilestoneId, ObjectiveId, OwnerId } from "./ids.ts";
import type { NonEmpty } from "./result.ts";
import type { ProofType } from "./proof.ts";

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
  /** Order within the roadmap. */
  readonly position: number;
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
