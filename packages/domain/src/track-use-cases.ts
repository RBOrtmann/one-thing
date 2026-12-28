import type { ObjectiveId, OwnerId, TrackId } from "./ids.ts";
import { menuProblems } from "./menu.ts";
import type { Objective } from "./objective.ts";
import type { Changes } from "./ports.ts";
import { fail, ok, type Result } from "./result.ts";
import { cleanTitle, completionIn, menuObjectives, updateWeek, type Dependencies, type StartError, type State } from "./this-week.ts";
import {
  currentTrack, offerableObjectives, roadmapStepsCovered, stepObjectives, stepTitle, type Track, type TrackKind,
  type TrackStep,
} from "./track.ts";
import type { Week } from "./week.ts";

export const trackTitleLimit = 80;

type TitleError = { readonly code: "title_required" } | { readonly code: "title_too_long"; readonly limit: number };
export type TrackError =
  | StartError
  | TitleError
  | { readonly code: "track_unknown" }
  | { readonly code: "changed_elsewhere" };

export type TrackDependencies = Dependencies & { readonly ids: { track(): TrackId; objective(): ObjectiveId } };

/** Starts following a track from the step it has reached, and puts that step on this week's menu. */
export async function startTrack(
  deps: TrackDependencies,
  owner: OwnerId,
  input: { readonly title: string; readonly kind: TrackKind; readonly from: TrackStep },
): Promise<Result<null, TrackError>> {
  const title = cleanTitle(input.title, trackTitleLimit);
  if (!title.ok) return title;
  const track: Track = { id: deps.ids.track(), ownerId: owner, title: title.value, kind: input.kind, status: "current", startedFrom: null };
  const ids = newStepIds(deps);
  return updateWeek<null, TrackError>(deps, owner, (state) => ok({ value: null, changes: startingTrack(state, track, input.from, ids) }));
}

export type StepIds = Readonly<Record<TrackStep, ObjectiveId>>;

export function newStepIds(deps: TrackDependencies): StepIds {
  return {
    arrange: deps.ids.objective(),
    mix: deps.ids.objective(),
    master: deps.ids.objective(),
    publish: deps.ids.objective(),
  };
}

/** What changes when a new track becomes the current one. */
export function startingTrack(state: State, track: Track, from: TrackStep, ids: StepIds): Changes {
  const position = Math.max(0, ...state.objectives.map((each) => each.position)) + 1;
  const steps = stepObjectives(track, from, position, (step) => ids[step]);
  const tracks = [...state.tracks.map(setAside), track];
  const objectives = [...state.objectives, ...steps];
  return { tracks: changed(state.tracks, tracks), objectives: steps, ...menuChange(state, tracks, objectives) };
}

/** Goes back to a track that was set aside, which ends its rest, or with `null`, sets the current one aside. */
export function chooseTrack(deps: Dependencies, owner: OwnerId, chosen: TrackId | null): Promise<Result<null, TrackError>> {
  return updateWeek<null, TrackError>(deps, owner, (state) => {
    const found = state.tracks.find((each) => each.id === chosen);
    if (chosen !== null && (found === undefined || found.status === "released")) return fail({ code: "track_unknown" });
    if (found?.status === "current") return ok({ value: null, changes: null });
    return ok({ value: null, changes: choosingTrack(state, chosen) });
  });
}

/** What changes when another track, or none, becomes the current one. */
export function choosingTrack(state: State, chosen: TrackId | null): Changes {
  const tracks = state.tracks.map((each): Track => (each.id === chosen ? { ...each, status: "current" } : setAside(each)));
  const ended = state.rests.filter(({ subject }) => subject.type === "track" && subject.track === chosen).map((each) => each.id);
  return { tracks: changed(state.tracks, tracks), ended, ...menuChange(state, tracks, state.objectives) };
}

/** Changes a track's title, and the wording of its remaining steps, except those I have reworded myself. */
export async function renameTrack(
  deps: Dependencies,
  owner: OwnerId,
  id: TrackId,
  input: string,
): Promise<Result<null, TrackError>> {
  const title = cleanTitle(input, trackTitleLimit);
  if (!title.ok) return title;
  return updateWeek<null, TrackError>(deps, owner, (state) => {
    const track = state.tracks.find((each) => each.id === id);
    if (track === undefined) return fail({ code: "track_unknown" });
    const objectives = state.objectives.flatMap((each) =>
      each.trackId === id && each.progress === "to_do" && each.trackStep !== null && each.title === stepTitle(each.trackStep, track.title)
        ? [{ ...each, title: stepTitle(each.trackStep, title.value) }]
        : [],
    );
    return ok({ value: null, changes: { tracks: [{ ...track, title: title.value }], objectives } });
  });
}

function setAside(track: Track): Track {
  return track.status === "current" ? { ...track, status: "set_aside" } : track;
}

/** Only one track can be current, so the one that no longer is comes first. */
function changed(before: readonly Track[], after: readonly Track[]): readonly Track[] {
  return after
    .filter((each) => !before.includes(each))
    .toSorted((a, b) => Number(a.status === "current") - Number(b.status === "current"));
}

/**
 * Puts the current track's next step on this week's menu, and takes off the steps of other tracks. If the menu
 * then has no Ableton work, another objective brings it. A step is left out if it
 * can't have a place by replacing one objective, such as publishing in an Ableton-only week.
 */
function menuChange(state: State, tracks: readonly Track[], objectives: readonly Objective[]): Pick<Changes, "weeks"> {
  const { week, standing, completions, milestones } = state;
  const available = offerableObjectives(objectives, tracks);
  const track = currentTrack(tracks);
  const step = track === null ? undefined : available.find((each) => each.trackId === track.id);
  const covered = roadmapStepsCovered(tracks, { objectives, milestones });
  const before = menuObjectives(week, { objectives, removed: state.removed });
  const isOpen = (each: Objective): boolean =>
    each.progress !== "done" && completionIn(week, each.id, completions) === undefined;
  const isStale = (each: Objective): boolean => each.trackId !== null && each.trackId !== track?.id && isOpen(each);

  const rest = before.filter((each) => !isStale(each));
  // Only needed when the step that leaves was the only Ableton work. What was on the menu this week comes last.
  const fillers = available
    .filter((each) => each.countsAsAbleton && each.trackId === null && each.progress === "repeatable" && !rest.includes(each))
    .toSorted((a, b) => Number(week.offered.includes(a.id)) - Number(week.offered.includes(b.id)));
  const filled = (menus: readonly (readonly Objective[])[]): readonly (readonly Objective[])[] => [
    ...menus,
    ...menus.flatMap((menu) => fillers.map((filler) => [...menu, filler])),
  ];
  if (step === undefined || rest.includes(step)) return choose(filled([rest]));
  const swapped = (matches: (each: Objective) => boolean): readonly (readonly Objective[])[] =>
    rest.filter((each) => isOpen(each) && matches(each)).map((out) => [step, ...rest.filter((each) => each !== out)]);
  // First instead of the same work under another name, then beside everything else, then instead of something.
  return choose([
    ...filled([...swapped((each) => covered.has(each.id)), [step, ...rest], ...swapped(() => true)]),
    ...filled([rest]),
  ]);

  function choose(menus: readonly (readonly Objective[])[]): Pick<Changes, "weeks"> {
    const existing = menuProblems(before, standing.mode, available);
    const menu = menus.find((each) => menuProblems(each, standing.mode, available).every((problem) => existing.includes(problem)));
    if (menu === undefined || (menu.length === before.length && menu.every((each) => before.includes(each)))) return {};
    const ids = menu.map((each) => each.id);
    const next: Week = { ...week, menu: ids, offered: [...new Set([...week.offered, ...ids])] };
    return { weeks: [next] };
  }
}
