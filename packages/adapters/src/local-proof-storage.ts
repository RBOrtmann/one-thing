import { createReadStream, mkdirSync } from "node:fs";
import { open, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import type { ByteRange, Bytes, FileRef, ProofStorage } from "@one-thing/domain";

/** Keeps proof files in a folder on this computer. */
export class LocalProofStorage implements ProofStorage {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
    mkdirSync(folder, { recursive: true });
  }

  async save(file: FileRef, content: Bytes, size: number): Promise<void> {
    const path = this.#path(file);
    const unfinished = `${path}.unfinished`;
    try {
      // Opened first, because a stream that fails while still opening its file can create it after the cleanup below.
      const handle = await open(unfinished, "wx");
      await pipeline(exactly(content, size), handle.createWriteStream());
      await rename(unfinished, path);
    } catch (error) {
      await rm(unfinished, { force: true });
      throw error;
    }
  }

  async read(file: FileRef, range?: ByteRange): Promise<Bytes | null> {
    try {
      // Opening it first tells a missing file apart from a failure while reading.
      const handle = await open(this.#path(file));
      return createReadStream("", {
        fd: handle,
        ...(range === undefined ? {} : { start: range.first, end: range.last }),
      });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
  }

  async remove(file: FileRef): Promise<void> {
    await rm(this.#path(file), { force: true });
  }

  /** A FileRef has only letters, digits, dashes and underscores, so it can't point outside the folder. */
  #path(file: FileRef): string {
    return join(this.#folder, file);
  }
}

async function* exactly(content: Bytes, size: number): AsyncGenerator<Uint8Array> {
  let left = size;
  for await (const chunk of content) {
    left -= chunk.length;
    if (left < 0) break;
    yield chunk;
  }
  if (left !== 0) throw new Error("The file isn't as long as it was said to be");
}
