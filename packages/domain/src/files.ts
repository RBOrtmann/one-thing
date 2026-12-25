import type { FileRef } from "./ids.ts";
import type { FileProof, ProofType } from "./proof.ts";
import { fail, ok, type Result } from "./result.ts";

/** 90 MB as macOS counts it. Cloudflare refuses anything over 100 MB. */
export const uploadLimit = 90_000_000;
/** For a file picked from Dropbox, which takes no more than this in one request. */
export const pickedLimit = 150_000_000;
export const fileNameLimit = 255;

type FileKind = {
  readonly type: FileProof["type"];
  readonly contentType: string;
  /** Whether the first bytes are what this kind of file starts with. */
  readonly startsRight: (head: Uint8Array) => boolean;
};

const text = (head: Uint8Array, start: number, expected: string): boolean =>
  Array.from(expected, (letter) => letter.charCodeAt(0)).every((code, index) => head[start + index] === code);

const kinds: ReadonlyMap<string, FileKind> = new Map<string, FileKind>([
  [
    "mp3",
    {
      type: "audio",
      contentType: "audio/mpeg",
      // Either a tag, or straight into the first frame: eleven set bits and layer 3.
      startsRight: (head) => text(head, 0, "ID3") || (head[0] === 0xff && ((head[1] ?? 0) & 0xe6) === 0xe2),
    },
  ],
  ["m4a", { type: "audio", contentType: "audio/mp4", startsRight: (head) => text(head, 4, "ftyp") }],
  [
    "wav",
    { type: "audio", contentType: "audio/wav", startsRight: (head) => text(head, 0, "RIFF") && text(head, 8, "WAVE") },
  ],
  ["zip", { type: "archive", contentType: "application/zip", startsRight: (head) => text(head, 0, "PK") }],
  ["png", { type: "document", contentType: "image/png", startsRight: (head) => text(head, 0, "\u0089PNG\r\n\u001a\n") }],
  ["jpg", { type: "document", contentType: "image/jpeg", startsRight: isJpeg }],
  ["jpeg", { type: "document", contentType: "image/jpeg", startsRight: isJpeg }],
  ["pdf", { type: "document", contentType: "application/pdf", startsRight: (head) => text(head, 0, "%PDF-") }],
]);

function isJpeg(head: Uint8Array): boolean {
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
}

/** How many bytes `identifyFile` needs to see. */
export const headLength = 12;

function kindOf(name: string): FileKind | undefined {
  return kinds.get(/\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? "");
}

/** Whether a file with this name could be proof, before its content is known. */
export const hasKnownEnding = (name: string): boolean => kindOf(name) !== undefined;

/** Accepts a file if its name has a known ending and its content starts the way that kind should. */
export function identifyFile(
  name: string,
  head: Uint8Array,
): Result<FileProof["type"], { readonly code: "file_type_not_accepted" }> {
  const kind = kindOf(name);
  return kind?.startsRight(head) === true ? ok(kind.type) : fail({ code: "file_type_not_accepted" });
}

export function contentTypeOf(proof: FileProof): string {
  return kindOf(proof.originalName)?.contentType ?? "application/octet-stream";
}

export type Bytes = AsyncIterable<Uint8Array>;
/** The first and last byte to read, both included. */
export type ByteRange = { readonly first: number; readonly last: number };

/** Keeps proof files. Files never change once saved. */
export interface ProofStorage {
  /** Saves the whole file or, if `content` fails partway or isn't exactly `size` bytes, nothing. */
  save(file: FileRef, content: Bytes, size: number): Promise<void>;
  /** Returns null if there is no such file. */
  read(file: FileRef, range?: ByteRange): Promise<Bytes | null>;
  /** Does nothing if there is no such file. */
  remove(file: FileRef): Promise<void>;
}

/** Opens files that were picked from somewhere else, such as Dropbox. */
export interface PickedFiles {
  /** Returns null if the link has expired or isn't one from the picker. */
  open(link: string): Promise<{ readonly size: number; readonly content: Bytes } | null>;
}

/** Lists the files in a ZIP, without folders. Reads only the parts it needs. Returns null if it can't be read. */
export type ListArchive = (size: number, read: (range: ByteRange) => Promise<Bytes | null>) => Promise<readonly string[] | null>;

export function isFileProof(proof: { readonly type: ProofType }): proof is FileProof {
  return proof.type === "audio" || proof.type === "archive" || proof.type === "document";
}
