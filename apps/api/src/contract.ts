// What the API sends and accepts. The web app parses every answer with these schemas too.
import { restLengths, spinnerTypes, trackSteps } from "@one-thing/domain";
import { z } from "zod";

export { noteLimit, pickedLimit, restLengths, trackSteps, uploadLimit, waveformLength } from "@one-thing/domain";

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
  /** The step of a track it is, if it is one. The roadmap has such steps too, for no track in particular. */
  step: TrackStep.nullable(),
  /** The ID of the track it is a step of. */
  track: z.string().nullable(),
});
export type ObjectiveView = z.infer<typeof ObjectiveView>;

const storedFile = { file: z.string(), name: z.string(), size: z.int() };
const AudioView = z.object({ type: z.literal("audio"), waveform: z.array(z.number()).nullable(), ...storedFile });
export const FileView = z.discriminatedUnion("type", [
  AudioView,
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

/** Whether what was made can be set down for a while. A track keeps its own name, and a sketch gets one. */
const RestOptionView = z.discriminatedUnion("type", [
  z.object({ type: z.literal("can_rest"), track: z.string().nullable() }),
  z.object({ type: z.literal("resting"), backOn: z.iso.date() }),
]);
export type RestOptionView = z.infer<typeof RestOptionView>;

export const MenuItemView = ObjectiveView.extend({
  completed: z.boolean(),
  /** What was added when it was completed. Null while it is open, and when something else finished it. */
  completion: z.object({
    id: z.string(),
    note: z.string().nullable(),
    proofs: z.array(ProofView),
    rest: RestOptionView.nullable(),
    /** Whether it has any proof a friend may see. */
    canShare: z.boolean(),
    /** The ID in the link friends can open, if it is shared. */
    share: z.string().nullable(),
  }).nullable(),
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

/** A song that was set down, to come back to with fresh ears. */
export const RestView = z.object({
  id: z.string(),
  title: z.string(),
  /** A sketch isn't a track yet, so picking it up asks what it needs next. */
  isTrack: z.boolean(),
  isReady: z.boolean(),
  setDownOn: z.iso.date(),
  backOn: z.iso.date(),
  /** How many of the days have passed. */
  rested: z.int(),
  days: z.int(),
  note: z.string().nullable(),
  /** Its latest sounds. */
  sounds: z.array(AudioView),
  /** What it was last worked on for, which decides its readout. */
  objective: z.object({ id: z.string(), kind: Kind, step: TrackStep.nullable() }),
});
export type RestView = z.infer<typeof RestView>;

export const ThisWeekView = z.object({
  today: z.iso.date(),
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
  /** The ones that are ready come first. */
  rests: z.array(RestView),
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

/** `before` is what the note said when I started. */
export const NoteInput = z.object({ text: z.string(), before: z.string() });
export type NoteInput = z.infer<typeof NoteInput>;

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

const RestLength = z.union([z.literal(restLengths[0]), z.literal(restLengths[1])]);
export type RestLength = z.infer<typeof RestLength>;
/** A completion that is part of a track rests the track, and then the title isn't used. */
export const LetItRestInput = z.object({
  song: z.discriminatedUnion("type", [
    z.object({ type: z.literal("track"), track: z.string() }),
    z.object({ type: z.literal("completion"), completion: z.string(), title: z.string() }),
  ]),
  weeks: RestLength,
  note: z.string(),
});
export type LetItRestInput = z.infer<typeof LetItRestInput>;
export const RestLongerInput = z.object({ weeks: RestLength, note: z.string() });
export type RestLongerInput = z.infer<typeof RestLongerInput>;
/** What a sketch becomes and what it needs next. A track knows already. */
export const PickUpInput = z.object({ start: z.object({ kind: TrackKind, from: TrackStep }).nullable() });
export type PickUpInput = z.infer<typeof PickUpInput>;

/** The key a browser needs before it accepts notifications from this app, or null where the app can't send any. */
export const NotificationsView = z.object({ key: z.string().nullable() });
export type NotificationsView = z.infer<typeof NotificationsView>;
/** What a notification says, and which rested song it is about. */
export const NudgeView = z.object({ rest: z.string().nullable(), title: z.string(), body: z.string() });
export type NudgeView = z.infer<typeof NudgeView>;
/** Where to send notifications for one device. Browsers call this a push subscription. */
export const DeviceInput = z.object({ endpoint: z.string(), keys: z.object({ p256dh: z.string(), auth: z.string() }) });
export type DeviceInput = z.infer<typeof DeviceInput>;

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
  "already_resting",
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
  "note_required",
  "note_too_long",
  "nothing_to_rest",
  "nothing_to_share",
  "objective_done",
  "objective_unavailable",
  "objective_unknown",
  "picked_file_too_large",
  "picked_link_expired",
  "proof_required",
  "proof_type_not_accepted",
  "rest_unknown",
  "server_error",
  "signed_out",
  "stage_unknown",
  "step_required",
  "title_required",
  "title_too_long",
  "track_unknown",
  "upload_unknown",
  "waits_in_circle",
  "week_closed",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export const ErrorView = z.object({ error: ErrorCode });
