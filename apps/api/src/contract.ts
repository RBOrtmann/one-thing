// What the API sends and accepts. The web app parses every answer with these schemas too.
import { z } from "zod";

export { noteLimit, uploadLimit, waveformLength } from "@one-thing/domain";

const Kind = z.enum(["ableton", "release_setup", "publish"]);
const Size = z.enum(["tiny", "normal"]);
const WeekStatus = z.enum(["open", "won", "missed"]);

const ProofType = z.enum(["audio", "archive", "document", "link", "note"]);
export type ProofType = z.infer<typeof ProofType>;

export const ObjectiveView = z.object({
  id: z.string(),
  title: z.string(),
  kind: Kind,
  size: Size,
  acceptedProofs: z.array(ProofType),
});
export type ObjectiveView = z.infer<typeof ObjectiveView>;

export const MenuItemView = ObjectiveView.extend({ completed: z.boolean() });
export type MenuItemView = z.infer<typeof MenuItemView>;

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
  year: z.object({ year: z.int(), weeks: z.array(z.object({ id: z.string(), status: WeekStatus.nullable() })) }),
});
export type ThisWeekView = z.infer<typeof ThisWeekView>;

export const SwapOptionsView = z.object({ objectives: z.array(ObjectiveView) });
export const Done = z.object({ done: z.literal(true) });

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

export const CompletionView = z.object({
  id: z.string(),
  objectiveId: z.string(),
  title: z.string(),
  kind: Kind,
  note: z.string().nullable(),
  proofs: z.array(ProofView),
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

export const SwapInput = z.object({ replaced: z.string(), replacement: z.string() });
export const RenameInput = z.object({ title: z.string() });

export const ErrorCode = z.enum([
  "already_completed",
  "archive_unreadable",
  "breaks_menu_rules",
  "changed_elsewhere",
  "file_empty",
  "file_name_invalid",
  "file_too_large",
  "file_type_not_accepted",
  "invalid_link",
  "invalid_request",
  "invalid_waveform",
  "not_enough_objectives",
  "not_found",
  "not_on_menu",
  "note_too_long",
  "objective_unavailable",
  "objective_unknown",
  "proof_required",
  "proof_type_not_accepted",
  "server_error",
  "signed_out",
  "title_required",
  "title_too_long",
  "upload_unknown",
  "week_closed",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export const ErrorView = z.object({ error: ErrorCode });
