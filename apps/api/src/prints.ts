import type { ObjectiveView, TrackStep } from "./contract.ts";

/** Each is a drawing in the web app's prints.svg, made by scripts/draw-prints.ts. */
export type Drawing =
  | "brush" | "cassette" | "faders" | "headphones" | "keys" | "lens" | "megaphone" | "metronome" | "module" | "pen" | "plug"
  | "record" | "scissors" | "screwdriver";

export type Ground = "teal" | "marigold" | "pink" | "olive";
export type Print = { readonly drawing: Drawing; readonly ground: Ground };

const grounds: readonly Ground[] = ["teal", "marigold", "pink", "olive"];

/** The color each drawing gets, unless a neighbor already has it. */
export const usualGround: Readonly<Record<Drawing, Ground>> = {
  brush: "olive",
  cassette: "teal",
  faders: "pink",
  headphones: "teal",
  keys: "marigold",
  lens: "olive",
  megaphone: "olive",
  metronome: "pink",
  module: "pink",
  pen: "pink",
  plug: "marigold",
  record: "teal",
  scissors: "marigold",
  screwdriver: "marigold",
};

/** Objectives from the starter roadmap, by ID, so a drawing stays the same after its objective is reworded. */
const drawings: ReadonlyMap<string, Drawing> = new Map([
  ["new-idea", "metronome"],
  ["arrangement-sketch", "keys"],
  ["three-sounds", "cassette"],
  ["one-plugin", "plug"],
  ["recreate-sound", "headphones"],
  ["remix-session", "scissors"],
  ["mix-pass", "faders"],
  ["bounce-old-project", "record"],
  ["one-patch", "module"],
  ["fix-one-thing", "screwdriver"],

  ["artist-name", "pen"],
  ["soundcloud-profile", "megaphone"],
  ["artist-email", "pen"],
  ["check-spotify-names", "lens"],
  ["search-name", "lens"],
  ["claim-handles", "megaphone"],
  ["compare-distributors", "lens"],
  ["create-distributor-account", "pen"],
  ["save-covers", "brush"],
  ["pick-colors", "brush"],
  ["text-logo", "brush"],
  ["texture-photos", "lens"],
  ["make-profile-images", "brush"],
  ["shortlist-designers", "lens"],

  ["refresh-soundcloud", "megaphone"],
  ["short-original", "cassette"],
  ["publish-short-original", "megaphone"],

  ["start-original", "metronome"],
  ["list-samples", "pen"],
  ["complete-arrangement", "keys"],
  ["mix-original", "faders"],
  ["export-master", "record"],
  ["cover-art", "brush"],
  ["write-credits", "pen"],
  ["choose-new-artist", "pen"],
  ["submit-release", "megaphone"],
  ["claim-spotify", "megaphone"],
  ["pitch-track", "megaphone"],

  ["join-pro", "pen"],
  ["join-mlc", "pen"],
  ["join-soundexchange", "pen"],
  ["register-track", "pen"],

  ["review-target", "lens"],
  ["reserve-track", "record"],
  ["decide-llc", "pen"],
]);

type Pictured = Pick<ObjectiveView, "id" | "kind" | "step">;

function drawingFor({ id, kind, step }: Pictured): Drawing {
  return drawings.get(id) ?? (step === null ? drawingForKind(kind) : drawingForStep(step));
}

function drawingForStep(step: TrackStep): Drawing {
  switch (step) {
    case "arrange":
      return "scissors";
    case "mix":
      return "faders";
    case "master":
      return "record";
    case "publish":
      return "megaphone";
  }
}

function drawingForKind(kind: ObjectiveView["kind"]): Drawing {
  switch (kind) {
    case "ableton":
      return "cassette";
    case "release_setup":
      return "pen";
    case "publish":
      return "megaphone";
  }
}

/** Whether a drawing was chosen for this objective, and not only for its kind. */
export const hasOwnDrawing = (id: string): boolean => drawings.has(id);

export function printFor(objective: Pictured): Print {
  const drawing = drawingFor(objective);
  return { drawing, ground: usualGround[drawing] };
}

/** Prints for objectives shown together. No color repeats until all of them are used. */
export function printsFor(objectives: readonly Pictured[]): ReadonlyMap<string, Print> {
  const prints = new Map<string, Print>();
  let free: readonly Ground[] = grounds;
  for (const objective of objectives) {
    const usual = printFor(objective);
    const ground = free.includes(usual.ground) ? usual.ground : (free[0] ?? usual.ground);
    prints.set(objective.id, { ...usual, ground });
    free = free.filter((each) => each !== ground);
    if (free.length === 0) free = grounds;
  }
  return prints;
}
