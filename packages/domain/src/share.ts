import { weekDays, type LocalDate } from "./calendar.ts";
import { contentTypeOf } from "./files.ts";
import type { CompletionId, ObjectiveId, OwnerId, ShareId } from "./ids.ts";
import type { ObjectiveKind } from "./objective.ts";
import type { Repository } from "./ports.ts";
import type { Proof } from "./proof.ts";
import { fail, ok, type Result } from "./result.ts";
import { update, type Dependencies } from "./this-week.ts";
import type { TrackStep } from "./track.ts";

/** Lets anyone who knows its ID see one completion. */
export type Share = { readonly id: ShareId; readonly ownerId: OwnerId; readonly completionId: CompletionId };

/** Sounds, pictures and links. */
export type ShareableProof = Extract<Proof, { type: "audio" | "document" | "link" }>;

/** What a friend may see. Notes, PDFs and ZIPs stay private. */
export function shareableProofs(proofs: readonly Proof[]): readonly ShareableProof[] {
  return proofs.filter((proof): proof is ShareableProof => {
    switch (proof.type) {
      case "audio":
      case "link":
        return true;
      case "document":
        return contentTypeOf(proof).startsWith("image/");
      case "archive":
      case "note":
        return false;
    }
  });
}

/** Everything a link shows. It has no note, on purpose. */
export type SharedAchievement = {
  readonly objectiveId: ObjectiveId;
  readonly title: string;
  readonly kind: ObjectiveKind;
  readonly step: TrackStep | null;
  readonly days: { readonly monday: LocalDate; readonly sunday: LocalDate };
  readonly proofs: readonly ShareableProof[];
};

export type ShareDependencies = Dependencies & { readonly ids: { share(): ShareId } };
export type ShareError =
  | { readonly code: "completion_unknown" }
  | { readonly code: "nothing_to_share" }
  | { readonly code: "changed_elsewhere" };

/** Makes a link to a completion, or returns the one it already has. */
export function shareCompletion(deps: ShareDependencies, owner: OwnerId, id: CompletionId): Promise<Result<ShareId, ShareError>> {
  return update<ShareId, ShareError>(deps, owner, ({ completions, shares }) => {
    const completion = completions.find((each) => each.id === id);
    if (completion === undefined) return fail({ code: "completion_unknown" });
    if (shareableProofs(completion.proofs).length === 0) return fail({ code: "nothing_to_share" });
    const existing = shares.find((each) => each.completionId === id);
    if (existing !== undefined) return ok({ value: existing.id, changes: null });
    const share: Share = { id: deps.ids.share(), ownerId: owner, completionId: id };
    return ok({ value: share.id, changes: { share } });
  });
}

/** Turns a link off for good. Sharing the same completion again makes a different one. */
export function stopSharing(deps: Dependencies, owner: OwnerId, id: CompletionId): Promise<Result<null, ShareError>> {
  return update<null, ShareError>(deps, owner, ({ completions, shares }) => {
    if (!completions.some((each) => each.id === id)) return fail({ code: "completion_unknown" });
    const isShared = shares.some((each) => each.completionId === id);
    return ok({ value: null, changes: isShared ? { unshared: id } : null });
  });
}

/** What a link shows, or null if it was turned off or never existed. */
export async function getShared(deps: { readonly repository: Repository }, id: ShareId): Promise<SharedAchievement | null> {
  const shared = await deps.repository.readShared(id);
  if (shared === null) return null;
  const { completion: { objectiveId, title, kind, weekId, proofs }, step } = shared;
  return { objectiveId, title, kind, step, days: weekDays(weekId), proofs: shareableProofs(proofs) };
}
