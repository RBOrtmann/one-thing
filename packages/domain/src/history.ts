import { weekDays, type LocalDate } from "./calendar.ts";
import { isFileProof, type ProofStorage } from "./files.ts";
import type { FileRef, OwnerId, ShareId } from "./ids.ts";
import type { FileProof } from "./proof.ts";
import type { Objective } from "./objective.ts";
import { ok, type Result } from "./result.ts";
import { updateWeek, type Dependencies, type StartError } from "./this-week.ts";
import { shareableProofs } from "./share.ts";
import type { Track, TrackStep } from "./track.ts";
import type { Completion, Week } from "./week.ts";

export type HistoryWeek = {
  readonly week: Week;
  readonly days: { readonly monday: LocalDate; readonly sunday: LocalDate };
  /** Newest first. */
  readonly completions: readonly HistoryEntry[];
};

export type HistoryEntry = {
  readonly completion: Completion;
  /** The track this was a step of. */
  readonly step: { readonly track: Track; readonly step: TrackStep } | null;
  /** Whether it has any proof a friend may see. */
  readonly canShare: boolean;
  /** The link friends can open it with, if there is one. */
  readonly share: ShareId | null;
};

/** Every week, newest first, and so is what was completed in it. The current week appears once something in it is completed. */
export function getHistory(
  deps: Dependencies,
  owner: OwnerId,
): Promise<Result<readonly HistoryWeek[], StartError | { readonly code: "changed_elsewhere" }>> {
  return updateWeek<readonly HistoryWeek[], never>(deps, owner, ({ weeks, completions, objectives, tracks, shares }) => {
    const history = weeks
      .map((week) => ({
        week,
        days: weekDays(week.id),
        completions: completions
          .filter((each) => each.weekId === week.id)
          .toReversed()
          .map((completion) => ({
            completion,
            step: stepOf(completion, objectives, tracks),
            canShare: shareableProofs(completion.proofs).length > 0,
            share: shares.find((each) => each.completionId === completion.id)?.id ?? null,
          })),
      }))
      .filter((each) => each.week.status !== "open" || each.completions.length > 0);
    return ok({ value: history.toReversed(), changes: null });
  });
}

function stepOf(completion: Completion, objectives: readonly Objective[], tracks: readonly Track[]): HistoryEntry["step"] {
  const objective = objectives.find((each) => each.id === completion.objectiveId);
  const track = tracks.find((each) => each.id === objective?.trackId);
  const step = objective?.trackStep ?? null;
  return track === undefined || step === null ? null : { track, step };
}

/** Finds a file by its reference, but only among this owner's own proof. */
export async function findFile(
  deps: Dependencies & { readonly storage: ProofStorage },
  owner: OwnerId,
  file: FileRef,
): Promise<FileProof | null> {
  const { completions, uploads } = await deps.repository.read(owner);
  const proofs = [...uploads, ...completions.flatMap((each) => each.proofs.filter(isFileProof))];
  return proofs.find((each) => each.file === file) ?? null;
}
