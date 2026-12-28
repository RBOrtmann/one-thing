import { addDays, localDateAt, type LocalDate } from "./calendar.ts";
import { noteLimit } from "./complete.ts";
import type { CompletionId, OwnerId, RestId, TrackId } from "./ids.ts";
import { hasSound, trackOf, type Rest, type RestLength, type RestSubject } from "./rest.ts";
import { fail, ok, type Result } from "./result.ts";
import { cleanTitle, update, updateWeek, type Dependencies, type State } from "./this-week.ts";
import { choosingTrack, newStepIds, startingTrack, trackTitleLimit, type TrackDependencies, type TrackError } from "./track-use-cases.ts";
import type { Track, TrackKind, TrackStep } from "./track.ts";

export type RestDependencies = Dependencies & { readonly ids: { rest(): RestId } };

export type RestError =
  | TrackError
  | { readonly code: "already_resting" }
  | { readonly code: "completion_unknown" }
  | { readonly code: "note_too_long" }
  | { readonly code: "nothing_to_rest" }
  | { readonly code: "rest_unknown" }
  | { readonly code: "step_required" };

/** A completion that belongs to a track rests that track, and then the title isn't used. */
export type SetDown =
  | { readonly type: "track"; readonly track: TrackId }
  | { readonly type: "completion"; readonly completion: CompletionId; readonly title: string };

/** Sets a song down for a while. A track is also set aside, so its next step leaves the menu. */
export async function letItRest(
  deps: RestDependencies,
  owner: OwnerId,
  input: { readonly song: SetDown; readonly weeks: RestLength; readonly note: string },
): Promise<Result<null, RestError>> {
  const note = cleanNote(input.note);
  if (!note.ok) return note;
  const id = deps.ids.rest();
  return updateWeek<null, RestError>(deps, owner, (state) => {
    const found = subjectOf(input.song, state);
    if (!found.ok) return found;
    const { subject, track } = found.value;
    if (state.rests.some((each) => isSameSong(each.subject, subject))) return fail({ code: "already_resting" });
    const rest: Rest = { id, ownerId: owner, subject, note: note.value, nudged: false, ...datesFrom(deps, input.weeks) };
    return ok({ value: null, changes: { ...(track?.status === "current" ? choosingTrack(state, null) : {}), rests: [rest] } });
  });
}

/** Starts the rest again from today, and tells me again when it is over. */
export async function restLonger(
  deps: Dependencies,
  owner: OwnerId,
  id: RestId,
  input: { readonly weeks: RestLength; readonly note: string },
): Promise<Result<null, RestError>> {
  const note = cleanNote(input.note);
  if (!note.ok) return note;
  return update<null, RestError>(deps, owner, ({ rests }) => {
    const rest = rests.find((each) => each.id === id);
    if (rest === undefined) return fail({ code: "rest_unknown" });
    return ok({ value: null, changes: { rests: [{ ...rest, note: note.value, nudged: false, ...datesFrom(deps, input.weeks) }] } });
  });
}

/** Ends a rest and leaves everything else as it is. */
export function letItGo(deps: Dependencies, owner: OwnerId, id: RestId): Promise<Result<null, RestError>> {
  return update<null, RestError>(deps, owner, ({ rests }) =>
    rests.some((each) => each.id === id) ? ok({ value: null, changes: { ended: [id] } }) : fail({ code: "rest_unknown" }),
  );
}

/** Makes a rested song the track I'm finishing. A sketch becomes a new track, so it has to be said what it needs next. */
export async function pickUp(
  deps: TrackDependencies,
  owner: OwnerId,
  id: RestId,
  start: { readonly kind: TrackKind; readonly from: TrackStep } | null,
): Promise<Result<null, RestError>> {
  const trackId = deps.ids.track();
  const stepIds = newStepIds(deps);
  return updateWeek<null, RestError>(deps, owner, (state) => {
    const subject = state.rests.find((each) => each.id === id)?.subject;
    if (subject === undefined) return fail({ code: "rest_unknown" });
    switch (subject.type) {
      case "track": {
        const track = state.tracks.find((each) => each.id === subject.track);
        if (track === undefined || track.status === "released") return fail({ code: "track_unknown" });
        return ok({ value: null, changes: choosingTrack(state, track.id) });
      }
      case "sketch": {
        if (start === null) return fail({ code: "step_required" });
        const track: Track = {
          id: trackId, ownerId: owner, title: subject.title, kind: start.kind, status: "current", startedFrom: subject.completion,
        };
        return ok({ value: null, changes: { ...startingTrack(state, track, start.from, stepIds), ended: [id] } });
      }
    }
  });
}

function subjectOf(song: SetDown, state: State): Result<{ readonly subject: RestSubject; readonly track: Track | null }, RestError> {
  switch (song.type) {
    case "track":
      return restingTrack(state.tracks.find((each) => each.id === song.track));
    case "completion": {
      const completion = state.completions.find((each) => each.id === song.completion);
      if (completion === undefined) return fail({ code: "completion_unknown" });
      const track = trackOf(completion, state);
      if (track !== null) return restingTrack(track);
      if (!hasSound(completion)) return fail({ code: "nothing_to_rest" });
      const title = cleanTitle(song.title, trackTitleLimit);
      return title.ok ? ok({ subject: { type: "sketch", completion: completion.id, title: title.value }, track: null }) : title;
    }
  }
}

function restingTrack(track: Track | undefined): Result<{ readonly subject: RestSubject; readonly track: Track }, RestError> {
  if (track === undefined || track.status === "released") return fail({ code: "track_unknown" });
  return ok({ subject: { type: "track", track: track.id }, track });
}

function isSameSong(one: RestSubject, other: RestSubject): boolean {
  switch (one.type) {
    case "track":
      return other.type === "track" && other.track === one.track;
    case "sketch":
      return other.type === "sketch" && other.completion === one.completion;
  }
}

function datesFrom(deps: Dependencies, weeks: RestLength): { readonly setDownOn: LocalDate; readonly backOn: LocalDate } {
  const today = localDateAt(deps.clock.now(), deps.timeZone);
  return { setDownOn: today, backOn: addDays(today, weeks * 7) };
}

function cleanNote(input: string): Result<string | null, { readonly code: "note_too_long" }> {
  const note = input.trim();
  if (note.length > noteLimit) return fail({ code: "note_too_long" });
  return ok(note === "" ? null : note);
}
