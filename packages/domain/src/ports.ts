import type { OpenWeek, MissedWeek, WonWeek, Week, Completion, Completed } from "./week.ts";
import type { ObjectiveId, OwnerId } from "./ids.ts";
import type { Milestone, Objective } from "./objective.ts";

export interface Clock {
  now(): Date;
}

export type Roadmap = {
  readonly milestones: readonly Milestone[];
  readonly objectives: readonly Objective[];
};

/**
 * Stores everything except proof files. A write that depends on something read earlier names what it
 * expects, and changes nothing if that is no longer true.
 */
export interface Repository {
  roadmap(owner: OwnerId): Promise<Roadmap>;
  /** In time order. */
  weeks(owner: OwnerId): Promise<readonly Week[]>;
  /** In the order they were completed. */
  completions(owner: OwnerId): Promise<readonly Completion[]>;

  /** Adds a roadmap for an owner who has none. Returns false if there already is one. */
  addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean>;
  /** Adds the new week and the ended ones. A stored week changes only if it is still open. */
  startWeek(week: OpenWeek, ended: readonly (MissedWeek | WonWeek)[]): Promise<void>;
  replaceMenu(week: Week, menu: readonly ObjectiveId[]): Promise<"saved" | "changed_elsewhere">;
  /** Returns false if there is no such objective. */
  renameObjective(owner: OwnerId, objective: ObjectiveId, title: string): Promise<boolean>;
  /** Saves the completion, the week and the objective together, or none of them. */
  recordCompletion(
    before: { readonly week: Week; readonly objective: Objective },
    after: Completed,
  ): Promise<"saved" | "changed_elsewhere">;
}

