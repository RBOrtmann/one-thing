import type { LocalDate } from "./calendar.ts";
import type { CompletionId, OwnerId, RestId, ShareId } from "./ids.ts";
import type { Milestone, Objective } from "./objective.ts";
import type { FileProof } from "./proof.ts";
import type { Device, DeviceAddress } from "./nudges.ts";
import type { Rest } from "./rest.ts";
import type { Share } from "./share.ts";
import type { Spinner } from "./spinners.ts";
import type { Track, TrackStep } from "./track.ts";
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
  /** The completions that friends can open by link. */
  readonly shares: readonly Share[];
  /** Songs that were set down, in that order. */
  readonly rests: readonly Rest[];
  /** Where notifications go. */
  readonly devices: readonly Device[];
  /** The last day a weekly reminder reached a device. */
  readonly remindedOn: LocalDate | null;
};

/** Records to add or replace. A completion takes its files out of the uploads, and only its notes can change later. */
export type Changes = {
  readonly weeks?: readonly Week[];
  /** On the roadmap from now on, also if they had been removed. */
  readonly objectives?: readonly Objective[];
  readonly removed?: readonly Objective[];
  /** Saved in this order, so set one track aside before making another current. */
  readonly tracks?: readonly Track[];
  readonly completion?: Completion;
  /** Saves the note and proof of a completion that is already there. */
  readonly noted?: Completion;
  readonly upload?: FileProof;
  readonly spinners?: readonly Spinner[];
  readonly share?: Share;
  /** Stops sharing this completion. */
  readonly unshared?: CompletionId;
  readonly rests?: readonly Rest[];
  /** Rests that are over. */
  readonly ended?: readonly RestId[];
  readonly device?: Device;
  /** Devices that no longer take notifications. */
  readonly goneDevices?: readonly DeviceAddress[];
  readonly remindedOn?: LocalDate;
};

/** What a link leads to. The step is the one its objective is of a track, if any. */
export type SharedCompletion = { readonly completion: Completion; readonly step: TrackStep | null };

/** Stores everything except proof files. It holds no rules: the use cases decide what to save. */
export interface Repository {
  read(owner: OwnerId): Promise<Records>;
  /** Adds a roadmap for an owner who has none. Returns false if there already is one. */
  addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean>;
  /** Saves all the changes together, or none of them if anything changed since `version` was read. */
  save(owner: OwnerId, version: number, changes: Changes): Promise<"saved" | "changed_elsewhere">;
  /** Finds the one completion a link leads to, whoever owns it. Reads nothing else, because anyone can ask. */
  readShared(id: ShareId): Promise<SharedCompletion | null>;
}
