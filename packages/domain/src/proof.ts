import type { Brand, FileRef } from "./ids.ts";
import { fail, ok, type Result } from "./result.ts";

/** A web address that was checked to be http or https, so it is safe to show as a link. */
export type WebLink = Brand<string, "WebLink">;

type StoredFile = {
  readonly file: FileRef;
  readonly originalName: string;
  /** In bytes. */
  readonly size: number;
};

export type Proof =
  | ({ readonly type: "audio" } & StoredFile)
  | ({ readonly type: "archive"; readonly entries: readonly string[] } & StoredFile)
  | ({ readonly type: "document" } & StoredFile)
  | { readonly type: "link"; readonly url: WebLink }
  | { readonly type: "note"; readonly text: string };

export type ProofType = Proof["type"];

export function parseWebLink(input: string): Result<WebLink, { readonly code: "invalid_link" }> {
  if (!/^https?:\/\/[^\s/?#@]+\.[^\s/?#@]+(?:[/?#]\S*)?$/i.test(input)) return fail({ code: "invalid_link" });
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the only place a WebLink is made, after the check above
  return ok(input as WebLink);
}
