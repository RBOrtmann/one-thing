import type { OwnerId } from "./ids.ts";
import type { Milestone, Objective } from "./objective.ts";
import type { FileProof } from "./proof.ts";
import type { Spinner } from "./spinners.ts";
import type { Track } from "./track.ts";
import type { Completion, Week } from "./week.ts";

export interface Clock {
  now(): Date;
}

export interface Random {
  /** A whole number from 0 up to, but not including, `count`. */
  below(count: number): number;
}

export type Roadmap = {
  /** In roadmap order. */
  readonly milestones: readonly Milestone[];
  /** By position, which is their order within each stage. */
  readonly objectives: readonly Objective[];
};

/** Everything stored for one owner, read at one moment. */
export type Records = Roadmap & {
  /** Changes with every write, so a later write can tell whether anything happened in between. */
  readonly version: number;
  /** Taken off the roadmap, and kept so they can be put back. No rule looks at these. By position. */
  readonly removed: readonly Objective[];
  /** In time order. */
  readonly weeks: readonly Week[];
  /** In the order they were completed. */
  readonly completions: readonly Completion[];
  /** In the order they were started. */
  readonly tracks: readonly Track[];
  /** Uploaded files that aren't part of a completion yet. */
  readonly uploads: readonly FileProof[];
  /** Only the ones that have been spun or edited. */
  readonly spinners: readonly Spinner[];
};

/** Records to add or replace. A completion can only be added, and takes its files out of the uploads. */
export type Changes = {
  readonly weeks?: readonly Week[];
  /** On the roadmap from now on, also if they had been removed. */
  readonly objectives?: readonly Objective[];
  readonly removed?: readonly Objective[];
  /** Saved in this order, so set one track aside before making another current. */
  readonly tracks?: readonly Track[];
  readonly completion?: Completion;
  readonly upload?: FileProof;
  readonly spinners?: readonly Spinner[];
};

/** Stores everything except proof files. It holds no rules: the use cases decide what to save. */
export interface Repository {
  read(owner: OwnerId): Promise<Records>;
  /** Adds a roadmap for an owner who has none. Returns false if there already is one. */
  addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean>;
  /** Saves all the changes together, or none of them if anything changed since `version` was read. */
  save(owner: OwnerId, version: number, changes: Changes): Promise<"saved" | "changed_elsewhere">;
}
