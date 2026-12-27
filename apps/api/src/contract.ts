// What the API sends and accepts. The web app parses every answer with these schemas too.
import { spinnerTypes, trackSteps } from "@one-thing/domain";
import { z } from "zod";

export { noteLimit, pickedLimit, trackSteps, uploadLimit, waveformLength } from "@one-thing/domain";

const Kind = z.enum(["ableton", "release_setup", "publish"]);
const Size = z.enum(["tiny", "normal"]);
const WeekStatus = z.enum(["open", "won", "missed"]);

const TrackStep = z.enum(trackSteps);
export type TrackStep = z.infer<typeof TrackStep>;
const TrackKind = z.enum(["original", "remix"]);
export type TrackKind = z.infer<typeof TrackKind>;

const ProofType = z.enum(["audio", "archive", "document", "link", "note"]);
export type ProofType = z.infer<typeof ProofType>;

export const ObjectiveView = z.object({
  id: z.string(),
  title: z.string(),
  kind: Kind,
  size: Size,
  acceptedProofs: z.array(ProofType),
  /** The step of a track it is, if it is one. */
  step: TrackStep.nullable(),
});
export type ObjectiveView = z.infer<typeof ObjectiveView>;

const storedFile = { file: z.string(), name: z.string(), size: z.int() };
export const FileView = z.discriminatedUnion("type", [
  z.object({ type: z.literal("audio"), waveform: z.array(z.number()).nullable(), ...storedFile }),
  z.object({ type: z.literal("archive"), entries: z.array(z.string()), ...storedFile }),
  z.object({ type: z.literal("document"), isImage: z.boolean(), ...storedFile }),
]);
export type FileView = z.infer<typeof FileView>;

export const ProofView = z.discriminatedUnion("type", [
  FileView,
  z.object({ type: z.literal("link"), url: z.url({ protocol: /^https?$/ }) }),
  z.object({ type: z.literal("note"), text: z.string() }),
]);
export type ProofView = z.infer<typeof ProofView>;

export const MenuItemView = ObjectiveView.extend({
  completed: z.boolean(),
  /** What was added when it was completed. Null while it is open, and when something else finished it. */
  completion: z.object({ note: z.string().nullable(), proofs: z.array(ProofView) }).nullable(),
  /** Titles of the roadmap steps that completing it finishes too. */
  alsoFinishes: z.array(z.string()),
});
export type MenuItemView = z.infer<typeof MenuItemView>;

export const TrackView = z.object({
  id: z.string(),
  title: z.string(),
  kind: TrackKind,
  isCurrent: z.boolean(),
  steps: z.array(z.object({ step: TrackStep, done: z.boolean() })),
});
export type TrackView = z.infer<typeof TrackView>;

export const ThisWeekView = z.object({
  id: z.string(),
  status: WeekStatus,
  monday: z.iso.date(),
  sunday: z.iso.date(),
  ableton: z.object({
    month: z.string().regex(/^\d{4}-\d{2}$/),
    required: z.int(),
    won: z.int(),
    mode: z.enum(["mixed", "ableton_only", "short"]),
  }),
  menu: z.array(MenuItemView),
  /** Setup tasks that can still be completed in an Ableton-only week, without winning it. */
  onTheSide: z.array(ObjectiveView),
  /** Tracks that aren't released yet. */
  tracks: z.array(TrackView),
  releases: z.object({
    last: z.object({ title: z.string().nullable(), on: z.iso.date(), url: z.url({ protocol: /^https?$/ }) }).nullable(),
    onSoundCloudThisMonth: z.boolean(),
  }),
  year: z.object({ year: z.int(), weeks: z.array(z.object({ id: z.string(), status: WeekStatus.nullable() })) }),
});
export type ThisWeekView = z.infer<typeof ThisWeekView>;

export const SwapOptionsView = z.object({ objectives: z.array(ObjectiveView) });
export const Done = z.object({ done: z.literal(true) });

export const CompletionView = z.object({
  id: z.string(),
  objectiveId: z.string(),
  title: z.string(),
  kind: Kind,
  note: z.string().nullable(),
  /** The track this was a step of. */
  track: z.object({ id: z.string(), title: z.string(), step: TrackStep }).nullable(),
  proofs: z.array(ProofView),
  /** Whether it has any proof a friend may see. */
  canShare: z.boolean(),
  /** The ID in the link friends can open, if it is shared. */
  share: z.string().nullable(),
});
export type CompletionView = z.infer<typeof CompletionView>;

export const HistoryView = z.object({
  weeks: z.array(
    z.object({
      id: z.string(),
      status: WeekStatus,
      monday: z.iso.date(),
      sunday: z.iso.date(),
      completions: z.array(CompletionView),
    }),
  ),
});
export type HistoryView = z.infer<typeof HistoryView>;

export const SharedInput = z.object({ shared: z.boolean() });
export const ShareView = z.object({ share: z.string().nullable() });
export type ShareView = z.infer<typeof ShareView>;
/** All that a friend's browser gets. Each file goes by its place in the list, not by its real ID. */
export const SharedView = z.object({
  objectiveId: z.string(),
  title: z.string(),
  kind: Kind,
  step: TrackStep.nullable(),
  monday: z.iso.date(),
  sunday: z.iso.date(),
  proofs: z.array(ProofView),
});
export type SharedView = z.infer<typeof SharedView>;

export const RoadmapStepView = z.object({
  objective: ObjectiveView,
  isDone: z.boolean(),
  isOptional: z.boolean(),
  /** Titles of what has to be finished first. */
  waitsFor: z.array(z.string()),
  /** IDs of every step it was set to wait for, done or not. */
  prerequisites: z.array(z.string()),
});
export type RoadmapStepView = z.infer<typeof RoadmapStepView>;

export const RoadmapView = z.object({
  stages: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      note: z.string().nullable(),
      status: z.enum(["done", "current", "later"]),
      steps: z.array(RoadmapStepView),
    }),
  ),
  /** What can be done again in any week. */
  anyWeek: z.array(ObjectiveView),
  /** What was taken off, and can be put back. */
  removed: z.array(ObjectiveView),
});
export type RoadmapView = z.infer<typeof RoadmapView>;

export const CompleteInput = z.object({
  objectiveId: z.string(),
  note: z.string(),
  proofs: z.array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("upload"), file: z.string(), waveform: z.array(z.int()).nullable() }),
      z.object({ type: z.literal("link"), url: z.string() }),
      z.object({ type: z.literal("note"), text: z.string() }),
    ]),
  ),
});
export type CompleteInput = z.infer<typeof CompleteInput>;
/** The week it counts for, which can be newer than the one on the screen, and whether it won that week. */
export const CompletedView = z.object({ week: z.string(), wonWeek: z.boolean() });
export type CompletedView = z.infer<typeof CompletedView>;

/** The app key for Dropbox's file picker, or null where files can't be picked. */
export const PickerView = z.object({ appKey: z.string().nullable() });
export type PickerView = z.infer<typeof PickerView>;
export const PickInput = z.object({ name: z.string(), link: z.string() });
export type PickInput = z.infer<typeof PickInput>;

export const SwapInput = z.object({ replaced: z.string(), replacement: z.string() });
export const RenameInput = z.object({ title: z.string() });
export const ObjectiveInput = z.object({
  title: z.string(),
  size: Size,
  acceptedProofs: z.tuple([ProofType], ProofType),
  place: z.discriminatedUnion("type", [
    z.object({ type: z.literal("any_week") }),
    z.object({
      type: z.literal("stage"), milestoneId: z.string(), kind: Kind, optional: z.boolean(), prerequisites: z.array(z.string()),
    }),
  ]),
});
export type ObjectiveInput = z.infer<typeof ObjectiveInput>;
export const RemovedInput = z.object({ removed: z.boolean() });
/** Every objective of one stage in its new order. Without a stage, the ones for any week. */
export const OrderInput = z.object({ stage: z.string().nullable(), objectives: z.array(z.string()) });
export type OrderInput = z.infer<typeof OrderInput>;
export const StartTrackInput = z.object({ title: z.string(), kind: TrackKind, from: TrackStep });
export type StartTrackInput = z.infer<typeof StartTrackInput>;
export const ChooseTrackInput = z.object({ id: z.string().nullable() });

export const SpinnerType = z.enum(spinnerTypes);
export type SpinnerType = z.infer<typeof SpinnerType>;
export const SpinnerView = z.object({
  type: SpinnerType,
  /** Each entry as the line of text it can be edited as. */
  ideas: z.array(z.string()),
  twists: z.array(z.string()),
  spin: z.object({ day: z.iso.date(), idea: z.string(), tempo: z.int().nullable(), twist: z.string() }).nullable(),
  today: z.iso.date(),
  /** Spins left today. */
  left: z.int(),
});
export type SpinnerView = z.infer<typeof SpinnerView>;
export const SpinnersView = z.object({ spinners: z.array(SpinnerView) });
export type SpinnersView = z.infer<typeof SpinnersView>;
export const SpinInput = z.object({ type: SpinnerType });
const ListText = z.object({ ideas: z.array(z.string()), twists: z.array(z.string()) });
/** Both lists, and what they were when I started editing. */
export const SpinnerListsInput = ListText.extend({ before: ListText });
export type SpinnerListsInput = z.infer<typeof SpinnerListsInput>;

const ExportPart = z.object({ files: z.int(), size: z.int() });
/** The downloads that together hold everything. `size` counts only the proof files. */
export const ExportView = z.object({ parts: z.array(ExportPart) });
export type ExportView = z.infer<typeof ExportView>;

export const ErrorCode = z.enum([
  "already_completed",
  "archive_unreadable",
  "breaks_menu_rules",
  "changed_elsewhere",
  "completion_unknown",
  "entry_too_long",
  "file_empty",
  "file_name_invalid",
  "file_too_large",
  "file_type_not_accepted",
  "invalid_link",
  "invalid_request",
  "invalid_tempo",
  "invalid_waveform",
  "list_too_long",
  "list_too_short",
  "needed_for_menus",
  "no_spins_left",
  "not_enough_objectives",
  "not_found",
  "not_on_menu",
  "note_too_long",
  "nothing_to_share",
  "objective_done",
  "objective_unavailable",
  "objective_unknown",
  "picked_file_too_large",
  "picked_link_expired",
  "proof_required",
  "proof_type_not_accepted",
  "server_error",
  "signed_out",
  "stage_unknown",
  "title_required",
  "title_too_long",
  "track_unknown",
  "upload_unknown",
  "waits_in_circle",
  "week_closed",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export const ErrorView = z.object({ error: ErrorCode });
