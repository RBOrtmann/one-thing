import { fileNameLimit, isFileProof } from "./files.ts";
import type { FileRef, OwnerId } from "./ids.ts";
import type { Records, Repository } from "./ports.ts";

/** Online, each file is one request to Dropbox. Cloudflare's free plan allows 50 in one download, sign-ins and retries included. */
export const filesPerPart = 40;

export type ExportedFile = {
  readonly file: FileRef;
  /** Where it goes in the download: its week, then its own name. */
  readonly path: string;
  /** In bytes. */
  readonly size: number;
};

/** Everything I would want to keep. Uploads that never became proof are left out, and so are links for friends, devices, the last reminder and the count of saves. */
export type ExportedRecords = Omit<Records, "devices" | "remindedOn" | "shares" | "uploads" | "version">;

export type Export = {
  readonly records: ExportedRecords;
  /** Every proof file, oldest first, divided over as many downloads as it takes. There is always at least one. */
  readonly parts: readonly (readonly ExportedFile[])[];
};

export async function getExport(deps: { readonly repository: Repository }, owner: OwnerId): Promise<Export> {
  const { milestones, objectives, removed, tracks, weeks, completions, spinners, rests } = await deps.repository.read(owner);
  const taken = new Set<string>();
  // New completions come last, so the parts that were already full stay the same between two downloads.
  const files = completions.flatMap(({ weekId, proofs }) =>
    proofs.filter(isFileProof).map(({ file, originalName, size }): ExportedFile => {
      const path = freePath(`proof/${weekId}`, safeName(originalName), taken);
      taken.add(comparable(path));
      return { file, path, size };
    }),
  );
  const count = Math.max(1, Math.ceil(files.length / filesPerPart));
  return {
    records: { milestones, objectives, removed, tracks, weeks, completions, spinners, rests },
    parts: Array.from({ length: count }, (_, index) => files.slice(index * filesPerPart, (index + 1) * filesPerPart)),
  };
}

/** A name from another computer may hold characters that mean a folder here, or that can't be in a name at all. */
const safeName = (name: string): string => name.replaceAll(/[/\\:\p{Cc}]/gu, "_");

/** A Mac treats names that differ only in capitals, or in how an accent is stored, as the same file. */
const comparable = (path: string): string => path.normalize("NFC").toLowerCase();

/** Adds a number before the ending if the week already has a file with this name. */
function freePath(folder: string, name: string, taken: ReadonlySet<string>): string {
  const dot = name.lastIndexOf(".");
  const [stem, ending] = dot === -1 ? [name, ""] : [name.slice(0, dot), name.slice(dot)];
  let path = `${folder}/${name}`;
  for (let number = 2; taken.has(comparable(path)); number += 1) path = `${folder}/${numbered(stem, ` (${number})${ending}`)}`;
  return path;
}

/** Shortens a very long name to make room for the number, because a Mac refuses names over the limit. */
function numbered(stem: string, rest: string): string {
  const letters = Array.from(stem);
  while (letters.join("").length + rest.length > fileNameLimit) letters.pop();
  return letters.join("") + rest;
}
