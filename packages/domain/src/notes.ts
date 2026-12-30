import { noteLimit } from "./complete.ts";
import type { CompletionId, OwnerId } from "./ids.ts";
import { fail, isNonEmpty, ok, type Result } from "./result.ts";
import { update, type Dependencies } from "./this-week.ts";
import type { Completion } from "./week.ts";

export type NoteError =
  | { readonly code: "changed_elsewhere" }
  | { readonly code: "completion_unknown" }
  | { readonly code: "note_required" }
  | { readonly code: "note_too_long" };

/** What I wrote about a completion: its note or, if it has none, the first one that is part of its proof. */
export function noteOf({ note, proofs }: Pick<Completion, "note" | "proofs">): string | null {
  return note ?? proofs.find((each) => each.type === "note")?.text ?? null;
}

/**
 * Adds, changes or, with an empty text, removes what I wrote about a completion, however long ago it was.
 * `before` is what was there when I started, so changes made elsewhere in the meantime aren't lost.
 */
export async function editNote(
  deps: Dependencies,
  owner: OwnerId,
  id: CompletionId,
  input: { readonly text: string; readonly before: string },
): Promise<Result<null, NoteError>> {
  const text = input.text.trim();
  if (text.length > noteLimit) return fail({ code: "note_too_long" });
  return update<null, NoteError>(deps, owner, ({ completions }) => {
    const completion = completions.find((each) => each.id === id);
    if (completion === undefined) return fail({ code: "completion_unknown" });
    const current = noteOf(completion) ?? "";
    // Saving twice comes to the same, also when the answer to the first time got lost.
    if (current === text) return ok({ value: null, changes: null });
    if (current !== input.before) return fail({ code: "changed_elsewhere" });
    const noted = withNote(completion, text);
    return noted === null ? fail({ code: "note_required" }) : ok({ value: null, changes: { noted } });
  });
}

/** Returns null if that would leave the completion without any proof. */
function withNote(completion: Completion, text: string): Completion | null {
  const place = completion.note === null ? completion.proofs.findIndex((each) => each.type === "note") : -1;
  if (place === -1) return { ...completion, note: text === "" ? null : text };
  const proofs = completion.proofs.flatMap((each, index) => {
    if (index !== place) return [each];
    return text === "" ? [] : [{ type: "note" as const, text }];
  });
  return isNonEmpty(proofs) ? { ...completion, proofs } : null;
}
