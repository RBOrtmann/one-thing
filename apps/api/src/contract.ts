// What the API sends and accepts. The web app parses every answer with these schemas too.
import { z } from "zod";

const Kind = z.enum(["ableton", "release_setup", "publish"]);
const Size = z.enum(["tiny", "normal"]);
const WeekStatus = z.enum(["open", "won", "missed"]);

export const ObjectiveView = z.object({ id: z.string(), title: z.string(), kind: Kind, size: Size });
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
  year: z.object({ year: z.int(), weeks: z.array(z.object({ id: z.string(), status: WeekStatus.nullable() })) }),
});
export type ThisWeekView = z.infer<typeof ThisWeekView>;

export const SwapOptionsView = z.object({ objectives: z.array(ObjectiveView) });
export const Done = z.object({ done: z.literal(true) });

export const SwapInput = z.object({ replaced: z.string(), replacement: z.string() });
export const RenameInput = z.object({ title: z.string() });

export const ErrorCode = z.enum([
  "already_completed",
  "breaks_menu_rules",
  "changed_elsewhere",
  "invalid_request",
  "not_enough_objectives",
  "not_found",
  "not_on_menu",
  "objective_unavailable",
  "objective_unknown",
  "server_error",
  "signed_out",
  "title_required",
  "title_too_long",
  "week_closed",
]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export const ErrorView = z.object({ error: ErrorCode });
