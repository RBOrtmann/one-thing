// Short ways to make valid domain values in tests.
import {
  parseCompletionId, parseFileRef, parseMilestoneId, parseObjectiveId, parseOwnerId, parseTimeZone, parseWeekId,
  type Milestone, type Objective, type OpenWeek, type Proof, type Result, type WeekId,
} from "../src/index.ts";

export function must<T>(result: Result<T, unknown>): T {
  if (!result.ok) throw new Error(`Expected a value, got ${JSON.stringify(result.error)}`);
  return result.value;
}

export const owner = must(parseOwnerId("me"));
export const objectiveId = (id: string) => must(parseObjectiveId(id));
export const completionId = (id: string) => must(parseCompletionId(id));
export const week = (id: string): WeekId => must(parseWeekId(id));
export const zone = (id: string) => must(parseTimeZone(id));

export function objective(id: string, changes: Partial<Objective> = {}): Objective {
  return {
    id: objectiveId(id),
    ownerId: owner,
    title: `Title of ${id}`,
    kind: "ableton",
    size: "normal",
    acceptedProofs: ["audio"],
    countsAsAbleton: changes.kind === undefined || changes.kind === "ableton",
    progress: "repeatable",
    optional: false,
    milestoneId: null,
    prerequisites: [],
    position: 0,
    trackId: null,
    trackStep: null,
    ...changes,
  };
}

export const setup = (id: string, changes: Partial<Objective> = {}): Objective =>
  objective(id, { kind: "release_setup", progress: "to_do", acceptedProofs: ["document"], ...changes });

export const milestone = (id: string, position: number): Milestone => ({
  id: must(parseMilestoneId(id)),
  ownerId: owner,
  title: id,
  note: null,
  position,
});

export const openWeek = (id: string, menu: readonly Objective[]): OpenWeek => ({
  status: "open",
  id: week(id),
  ownerId: owner,
  menu: menu.map((each) => each.id),
  offered: menu.map((each) => each.id),
});

export const audio: Proof = { type: "audio", waveform: null, file: must(parseFileRef("f1")), originalName: "sketch.mp3", size: 10 };
export const screenshot: Proof = { type: "document", file: must(parseFileRef("f2")), originalName: "a.png", size: 10 };
