import type { CompletionId, ObjectiveId, OwnerId, TrackId } from "./ids.ts";
import { availableObjectives, milestoneStatuses, type Milestone, type Objective } from "./objective.ts";
import type { ProofType } from "./proof.ts";
import type { NonEmpty } from "./result.ts";

/** What it takes to finish a track, in order. */
export const trackSteps = ["arrange", "mix", "master", "publish"] as const;
export type TrackStep = (typeof trackSteps)[number];

/** Only an original can finish the roadmap's own steps, because those are about releasing one. */
export type TrackKind = "original" | "remix";

/** At most one track is current. A released one is finished, and can't become current again. */
export type TrackStatus = "current" | "set_aside" | "released";

export type Track = {
  readonly id: TrackId;
  readonly ownerId: OwnerId;
  readonly title: string;
  readonly kind: TrackKind;
  readonly status: TrackStatus;
  /** The sketch it grew out of, if it was picked back up after a rest. */
  readonly startedFrom: CompletionId | null;
};

export function currentTrack(tracks: readonly Track[]): Track | null {
  return tracks.find((each) => each.status === "current") ?? null;
}

export function stepTitle(step: TrackStep, track: string): string {
  switch (step) {
    case "arrange":
      return `Arrange “${track}” from start to end`;
    case "mix":
      return `Mix “${track}”, and compare it with two reference tracks`;
    case "master":
      return `Export the final master of “${track}”`;
    case "publish":
      return `Publish “${track}”`;
  }
}

/** The objectives that finish a track, from the step it has reached. Each waits for the one before it. */
export function stepObjectives(
  track: Track,
  from: TrackStep,
  position: number,
  idFor: (step: TrackStep) => ObjectiveId,
): readonly Objective[] {
  return stepsFrom(from).map((step, index, steps): Objective => {
    const previous = steps[index - 1];
    const isPublish = step === "publish";
    const acceptedProofs: NonEmpty<ProofType> = isPublish ? ["link"] : ["audio"];
    return {
      id: idFor(step),
      ownerId: track.ownerId,
      title: stepTitle(step, track.title),
      kind: isPublish ? "publish" : "ableton",
      size: "normal",
      acceptedProofs,
      countsAsAbleton: !isPublish,
      progress: "to_do",
      optional: false,
      milestoneId: null,
      prerequisites: previous === undefined ? [] : [idFor(previous)],
      position: position + index,
      trackId: track.id,
      trackStep: step,
    };
  });
}

function stepsFrom(step: TrackStep): readonly TrackStep[] {
  return trackSteps.slice(trackSteps.indexOf(step));
}

/** Available objectives, without the steps of tracks I'm not working on. */
export function offerableObjectives(objectives: readonly Objective[], tracks: readonly Track[]): readonly Objective[] {
  const current = currentTrack(tracks)?.id ?? null;
  return availableObjectives(objectives).filter((each) => each.trackId === null || each.trackId === current);
}

type Roadmap = { readonly objectives: readonly Objective[]; readonly milestones: readonly Milestone[] };

/**
 * The roadmap steps that finishing this step of a track finishes too, so the same work isn't asked for twice.
 * Only an original counts, and only toward the stage I have reached. Reaching a step means the earlier ones
 * are behind me, so those are finished as well.
 */
export function roadmapStepsFinishedBy(step: TrackStep, track: Track, roadmap: Roadmap): readonly Objective[] {
  if (track.kind !== "original") return [];
  const statuses = milestoneStatuses(roadmap.milestones, roadmap.objectives);
  const finished: Objective[] = [];
  let objectives = roadmap.objectives;
  for (const each of trackSteps.slice(0, trackSteps.indexOf(step) + 1)) {
    const matching = availableObjectives(objectives)
      .filter((one) => one.trackId === null && one.trackStep === each && one.progress === "to_do")
      .filter((one) => one.milestoneId !== null && statuses.get(one.milestoneId) === "current")
      .map((one): Objective => ({ ...one, progress: "done" }));
    finished.push(...matching);
    objectives = objectives.map((one) => matching.find((done) => done.id === one.id) ?? one);
  }
  return finished;
}

/** The roadmap steps the current track will finish on its way out, so the menu doesn't offer both. */
export function roadmapStepsCovered(tracks: readonly Track[], roadmap: Roadmap): ReadonlySet<ObjectiveId> {
  const track = currentTrack(tracks);
  if (track === null) return new Set();
  const last = roadmap.objectives.findLast((each) => each.trackId === track.id && each.progress === "to_do")?.trackStep;
  if (last === undefined || last === null) return new Set();
  return new Set(roadmapStepsFinishedBy(last, track, roadmap).map((each) => each.id));
}
