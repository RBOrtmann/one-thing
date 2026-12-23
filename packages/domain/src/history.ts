import { weekDays, type LocalDate } from "./calendar.ts";
import { isFileProof, type ProofStorage } from "./files.ts";
import type { FileRef, OwnerId } from "./ids.ts";
import type { FileProof } from "./proof.ts";
import type { Objective } from "./objective.ts";
import { ok, type Result } from "./result.ts";
import { updateWeek, type Dependencies, type StartError } from "./this-week.ts";
import type { Track, TrackStep } from "./track.ts";
import type { Completion, Week } from "./week.ts";

export type HistoryWeek = {
  readonly week: Week;
  readonly days: { readonly monday: LocalDate; readonly sunday: LocalDate };
  /** The one that won the week comes first, then the others in the order they were completed. */
  readonly completions: readonly HistoryEntry[];
};

export type HistoryEntry = {
  readonly completion: Completion;
  /** The track this was a step of. */
  readonly step: { readonly track: Track; readonly step: TrackStep } | null;
};

/** Every week, newest first. The current week appears once something in it is completed. */
export function getHistory(
  deps: Dependencies,
  owner: OwnerId,
): Promise<Result<readonly HistoryWeek[], StartError | { readonly code: "changed_elsewhere" }>> {
  return updateWeek<readonly HistoryWeek[], never>(deps, owner, ({ weeks, completions, objectives, tracks }) => {
    const history = weeks
      .map((week) => ({
        week,
        days: weekDays(week.id),
        completions: completions
          .filter((each) => each.weekId === week.id)
          .toSorted((a, b) => Number(isWinner(week, b)) - Number(isWinner(week, a)))
          .map((completion) => ({ completion, step: stepOf(completion, objectives, tracks) })),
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

function isWinner(week: Week, completion: Completion): boolean {
  return week.status === "won" && week.wonBy === completion.id;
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
