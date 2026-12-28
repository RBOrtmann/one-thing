import { daysBetween, type LocalDate } from "./calendar.ts";
import type { CompletionId, OwnerId, RestId, TrackId } from "./ids.ts";
import type { Objective } from "./objective.ts";
import type { Track } from "./track.ts";
import type { Completion } from "./week.ts";

/** How long a song can rest, in weeks. */
export const restLengths = [1, 2] as const;
export type RestLength = (typeof restLengths)[number];

/** A track keeps its own title. A sketch isn't a track yet, so it gets a name when it is set down. */
export type RestSubject =
  | { readonly type: "track"; readonly track: TrackId }
  | { readonly type: "sketch"; readonly completion: CompletionId; readonly title: string };

/** A song that was set down, to come back to with fresh ears. */
export type Rest = {
  readonly id: RestId;
  readonly ownerId: OwnerId;
  readonly subject: RestSubject;
  readonly setDownOn: LocalDate;
  readonly backOn: LocalDate;
  /** What I wanted to remember. */
  readonly note: string | null;
  /** Whether I was told that it is ready. */
  readonly nudged: boolean;
};

export type RestOverview = {
  readonly rest: Rest;
  readonly title: string;
  readonly isReady: boolean;
  /** The days it has rested, up to all of them. */
  readonly rested: number;
  readonly days: number;
  /** The last time it was worked on with a sound to show for it. */
  readonly latest: Completion | null;
  /** What it was last worked on for, or what it needs next. */
  readonly objective: Objective;
};

/** What a completed objective says about resting. */
export type RestOption =
  | { readonly type: "can_rest"; readonly track: Track | null }
  | { readonly type: "resting"; readonly rest: Rest };

type Songs = {
  readonly rests: readonly Rest[];
  readonly tracks: readonly Track[];
  readonly completions: readonly Completion[];
  readonly objectives: readonly Objective[];
  readonly removed: readonly Objective[];
};

export const hasSound = (completion: Completion): boolean => completion.proofs.some((each) => each.type === "audio");

/** The track a completion belongs to: as one of its steps, or as the sketch it grew out of. */
export function trackOf(completion: Completion, { tracks, objectives }: Pick<Songs, "tracks" | "objectives">): Track | null {
  const step = objectives.find((each) => each.id === completion.objectiveId)?.trackId ?? null;
  return tracks.find((each) => each.id === step || each.startedFrom === completion.id) ?? null;
}

export function restOption(completion: Completion, songs: Songs): RestOption | null {
  const track = trackOf(completion, songs);
  const rest = songs.rests.find(({ subject }) =>
    subject.type === "track" ? subject.track === track?.id : subject.completion === completion.id,
  );
  if (rest !== undefined) return { type: "resting", rest };
  return hasSound(completion) && track?.status !== "released" ? { type: "can_rest", track } : null;
}

/** Every song that is resting. The ones that are ready come first, then whichever is back soonest. */
export function restOverviews(songs: Songs, today: LocalDate): readonly RestOverview[] {
  return songs.rests
    .flatMap((rest) => {
      const song = songOf(rest, songs);
      if (song === null) return [];
      const days = daysBetween(rest.setDownOn, rest.backOn);
      const rested = Math.min(days, Math.max(0, daysBetween(rest.setDownOn, today)));
      return [{ rest, ...song, isReady: today >= rest.backOn, rested, days }];
    })
    .toSorted((a, b) => daysBetween(b.rest.backOn, a.rest.backOn));
}

/** Null once there is nothing left to come back to, because the track is out. */
function songOf({ subject }: Rest, songs: Songs): Pick<RestOverview, "title" | "latest" | "objective"> | null {
  const objectiveOf = (completion: Completion | undefined) =>
    [...songs.objectives, ...songs.removed].find((each) => each.id === completion?.objectiveId);
  switch (subject.type) {
    case "track": {
      const track = songs.tracks.find((each) => each.id === subject.track);
      if (track === undefined || track.status === "released") return null;
      const latest = songs.completions.findLast((each) => hasSound(each) && trackOf(each, songs)?.id === track.id);
      const objective = objectiveOf(latest) ?? songs.objectives.find((each) => each.trackId === track.id && each.progress === "to_do");
      return objective === undefined ? null : { title: track.title, latest: latest ?? null, objective };
    }
    case "sketch": {
      const latest = songs.completions.find((each) => each.id === subject.completion);
      const objective = objectiveOf(latest);
      return latest === undefined || objective === undefined ? null : { title: subject.title, latest, objective };
    }
  }
}
