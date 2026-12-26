import type { Bytes } from "@one-thing/domain";
import { toStream } from "./streams.ts";

export type TarFile = {
  readonly path: string;
  /** In bytes. It has to be exact, because it is written ahead of the content. */
  readonly size: number;
  readonly content: Bytes;
};

const block = 512;
const longestPath = 100;
const encode = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

/** Cloudflare's own kind of pipe. It passes a file on without the app's code seeing it, which saves processor time. */
declare const IdentityTransformStream: typeof TransformStream | undefined;
const Pipe = typeof IdentityTransformStream === "undefined" ? TransformStream : IdentityTransformStream;

/**
 * Packs files into one TAR while they arrive, so none of them has to fit in memory. A ZIP would need a checksum of
 * every byte, which takes more processor time than Cloudflare's free plan allows. If a file fails partway, so does
 * the download. `files` is asked for the next one only when the last one is done.
 */
export function tarOf(files: AsyncIterable<TarFile>, now: Date): ReadableStream<Uint8Array> {
  const { readable, writable } = new Pipe<Uint8Array, Uint8Array>();
  const write = async (bytes: Uint8Array): Promise<void> => {
    const writer = writable.getWriter();
    try {
      await writer.write(bytes);
    } finally {
      writer.releaseLock();
    }
  };
  const pack = async (): Promise<void> => {
    for await (const { path, size, content } of files) {
      await write(headersFor(path, size, now));
      await toStream(content).pipeTo(writable, { preventClose: true });
      if (size % block !== 0) await write(new Uint8Array(block - (size % block)));
    }
    // Two empty blocks end the archive.
    await write(new Uint8Array(2 * block));
    await writable.close();
  };
  pack().catch(async (error: unknown) => {
    console.error("The download stopped", error);
    // It has already ended if the browser is what went away.
    await writable.abort(error).catch(() => undefined);
  });
  return readable;
}

/** The plain header holds only short names in English letters. For any other, an extra record in front has the real one. */
function headersFor(path: string, size: number, now: Date): Uint8Array {
  const isPlain = /^[\x20-\x7e]+$/.test(path) && path.length <= longestPath;
  if (isPlain) return header(path, size, now, "0");
  const record = encode(extraRecord("path", path));
  const padded = new Uint8Array(Math.ceil(record.length / block) * block);
  padded.set(record);
  const plain = path.replaceAll(/[^\x20-\x7e]/g, "_").slice(0, longestPath);
  return joined([header("PaxHeader", record.length, now, "x"), padded, header(plain, size, now, "0")]);
}

/** "18 path=some/file\n", where the number counts the whole line in bytes, itself included. */
function extraRecord(key: string, value: string): string {
  const rest = ` ${key}=${value}\n`;
  const length = encode(rest).length;
  let total = length + String(length).length;
  if (String(total).length > String(length).length) total += 1;
  return `${total}${rest}`;
}

function header(name: string, size: number, now: Date, type: "0" | "x"): Uint8Array {
  const bytes = new Uint8Array(block);
  const put = (at: number, text: string): void => {
    bytes.set(encode(text), at);
  };
  const octal = (value: number, digits: number): string => value.toString(8).padStart(digits, "0");
  put(0, name);
  put(100, octal(0o644, 7));
  put(108, octal(0, 7));
  put(116, octal(0, 7));
  put(124, octal(size, 11));
  put(136, octal(Math.floor(now.getTime() / 1000), 11));
  // The checksum counts itself as spaces.
  put(148, " ".repeat(8));
  put(156, type);
  put(257, "ustar\u000000");
  put(148, `${octal(bytes.reduce((sum, byte) => sum + byte, 0), 6)}\u0000 `);
  return bytes;
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, each) => sum + each.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
