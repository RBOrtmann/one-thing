import type { ObjectiveView, TrackStep } from "./contract.ts";

/** Each is a drawing in the web app's readouts.svg, made by scripts/draw-readouts.ts. */
export type Drawing =
  | "arrange" | "broadcast" | "fix" | "form" | "master" | "match" | "mix" | "patch" | "plugin" | "search" | "slice" | "steps"
  | "swatches" | "tape";

/** What a device is made of. The web app's styles.css has each one in a light and a dark version. */
export type Finish = "case" | "olive" | "metal" | "clay";
/** What a device shows on its screen, and what it is made of. */
export type Readout = { readonly drawing: Drawing; readonly finish: Finish };

const finishes: readonly Finish[] = ["case", "olive", "metal", "clay"];

/** The finish each drawing gets, unless a neighbor already has it. */
export const usualFinish: Readonly<Record<Drawing, Finish>> = {
  arrange: "olive",
  broadcast: "clay",
  fix: "case",
  form: "clay",
  master: "case",
  match: "olive",
  mix: "case",
  patch: "metal",
  plugin: "case",
  search: "clay",
  slice: "metal",
  steps: "olive",
  swatches: "clay",
  tape: "metal",
};

/** Objectives from the starter roadmap, by ID, so a drawing stays the same after its objective is reworded. */
const drawings: ReadonlyMap<string, Drawing> = new Map([
  ["new-idea", "steps"],
  ["arrangement-sketch", "arrange"],
  ["three-sounds", "tape"],
  ["one-plugin", "plugin"],
  ["recreate-sound", "match"],
  ["remix-session", "slice"],
  ["mix-pass", "mix"],
  ["bounce-old-project", "master"],
  ["one-patch", "patch"],
  ["fix-one-thing", "fix"],

  ["artist-name", "form"],
  ["soundcloud-profile", "broadcast"],
  ["artist-email", "form"],
  ["check-spotify-names", "search"],
  ["search-name", "search"],
  ["claim-handles", "broadcast"],
  ["compare-distributors", "search"],
  ["create-distributor-account", "form"],
  ["save-covers", "swatches"],
  ["pick-colors", "swatches"],
  ["text-logo", "swatches"],
  ["texture-photos", "search"],
  ["make-profile-images", "swatches"],
  ["shortlist-designers", "search"],

  ["refresh-soundcloud", "broadcast"],
  ["short-original", "tape"],
  ["publish-short-original", "broadcast"],

  ["start-original", "steps"],
  ["list-samples", "form"],
  ["complete-arrangement", "arrange"],
  ["mix-original", "mix"],
  ["export-master", "master"],
  ["cover-art", "swatches"],
  ["write-credits", "form"],
  ["choose-new-artist", "form"],
  ["submit-release", "broadcast"],
  ["claim-spotify", "broadcast"],
  ["pitch-track", "broadcast"],

  ["join-pro", "form"],
  ["join-mlc", "form"],
  ["join-soundexchange", "form"],
  ["register-track", "form"],

  ["review-target", "search"],
  ["reserve-track", "master"],
  ["decide-llc", "form"],
]);

type Pictured = Pick<ObjectiveView, "id" | "kind" | "step">;

function drawingFor({ id, kind, step }: Pictured): Drawing {
  return drawings.get(id) ?? (step === null ? drawingForKind(kind) : drawingForStep(step));
}

function drawingForStep(step: TrackStep): Drawing {
  switch (step) {
    case "arrange":
      return "arrange";
    case "mix":
      return "mix";
    case "master":
      return "master";
    case "publish":
      return "broadcast";
  }
}

function drawingForKind(kind: ObjectiveView["kind"]): Drawing {
  switch (kind) {
    case "ableton":
      return "tape";
    case "release_setup":
      return "form";
    case "publish":
      return "broadcast";
  }
}

/** Whether a drawing was chosen for this objective, and not only for its kind. */
export const hasOwnDrawing = (id: string): boolean => drawings.has(id);

export function readoutFor(objective: Pictured): Readout {
  const drawing = drawingFor(objective);
  return { drawing, finish: usualFinish[drawing] };
}

/** Readouts for objectives shown together. No finish repeats until all of them are used. */
export function readoutsFor(objectives: readonly Pictured[]): ReadonlyMap<string, Readout> {
  const readouts = new Map<string, Readout>();
  let free: readonly Finish[] = finishes;
  for (const objective of objectives) {
    const usual = readoutFor(objective);
    const finish = free.includes(usual.finish) ? usual.finish : (free[0] ?? usual.finish);
    readouts.set(objective.id, { ...usual, finish });
    free = free.filter((each) => each !== finish);
    if (free.length === 0) free = finishes;
  }
  return readouts;
}
