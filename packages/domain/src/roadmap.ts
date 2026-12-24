import type { OwnerId } from "./ids.ts";
import { milestoneStatuses, type Milestone, type MilestoneStatus, type Objective } from "./objective.ts";
import type { Repository, Roadmap } from "./ports.ts";

export type RoadmapStep = {
  readonly objective: Objective;
  /** What has to be finished first. */
  readonly waitsFor: readonly Objective[];
};

export type RoadmapStage = {
  readonly milestone: Milestone;
  readonly status: MilestoneStatus;
  readonly steps: readonly RoadmapStep[];
};

export type RoadmapOverview = {
  readonly stages: readonly RoadmapStage[];
  /** Repeatable objectives, which belong to no stage. */
  readonly anyWeek: readonly Objective[];
};

export async function getRoadmap(deps: { readonly repository: Repository }, owner: OwnerId): Promise<RoadmapOverview> {
  return roadmapOf(await deps.repository.read(owner));
}

export function roadmapOf({ milestones, objectives }: Roadmap): RoadmapOverview {
  const statuses = milestoneStatuses(milestones, objectives);
  const inOrder = objectives.toSorted((a, b) => a.position - b.position);
  const unfinished = inOrder.filter((each) => each.progress === "to_do");
  return {
    stages: milestones
      .toSorted((a, b) => a.position - b.position)
      .map((milestone) => ({
        milestone,
        status: statuses.get(milestone.id) ?? "later",
        steps: inOrder
          .filter((each) => each.milestoneId === milestone.id)
          .map((objective) => ({
            objective,
            waitsFor: objective.progress === "done" ? [] : unfinished.filter((each) => objective.prerequisites.includes(each.id)),
          })),
      })),
    anyWeek: inOrder.filter((each) => each.progress === "repeatable"),
  };
}
