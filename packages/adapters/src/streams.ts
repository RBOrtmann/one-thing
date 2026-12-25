import type { Bytes } from "@one-thing/domain";

export async function collect(content: Bytes): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of content) {
    chunks.push(chunk);
    length += chunk.length;
  }
  const all = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}

const isStream = (content: Bytes): content is ReadableStream<Uint8Array> => content instanceof ReadableStream;

/** Reads only as fast as the other side takes it, and stops when that goes away. */
export function toStream(content: Bytes): ReadableStream<Uint8Array> {
  // Cloudflare can pass a stream on by itself. That saves processor time and keeps its length, which players rely on.
  if (isStream(content)) return content;
  const chunks = content[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    pull: async (controller) => {
      const next = await chunks.next();
      if (next.done === true) controller.close();
      else controller.enqueue(next.value);
    },
    cancel: async () => {
      await chunks.return?.();
    },
  });
}
