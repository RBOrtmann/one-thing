import type { Bytes, ListArchive } from "@one-thing/domain";
import { unzipSync } from "fflate";

/** Reads only the ZIP's own list of files. Nothing is unpacked, so a hostile ZIP can't fill the memory. */
export const listArchive: ListArchive = async (content) => {
  const data = await collect(content);
  const names: string[] = [];
  try {
    unzipSync(data, {
      filter: ({ name }) => {
        names.push(name);
        return false;
      },
    });
  } catch {
    return null;
  }
  // Folders have no content of their own, and macOS adds __MACOSX and .DS_Store to every ZIP it makes.
  return names.filter((name) => !name.endsWith("/") && !name.startsWith("__MACOSX/") && !/(?:^|\/)\.DS_Store$/.test(name));
};

export async function collect(content: Bytes): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of content) chunks.push(chunk);
  return Buffer.concat(chunks);
}
