import { contentTypeOf } from "./files.ts";
import type { CompletionId, OwnerId, ShareId } from "./ids.ts";
import type { Proof } from "./proof.ts";
import type { Completion } from "./week.ts";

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

export type Sharing = {
  /** Whether it has any proof a friend may see. */
  readonly canShare: boolean;
  /** The link friends can open it with, if there is one. */
  readonly share: ShareId | null;
};

export function sharingOf(completion: Completion, shares: readonly Share[]): Sharing {
  return {
    canShare: shareableProofs(completion.proofs).length > 0,
    share: shares.find((each) => each.completionId === completion.id)?.id ?? null,
  };
}
