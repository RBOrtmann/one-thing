import type { ByteRange, Bytes, ListArchive } from "@one-thing/domain";

// A ZIP ends with a list of its files, then a short record that says where the list is.
const endRecordLength = 22;
const longestComment = 65_535;
const entryLength = 46;
/** Far more than a real sound session needs, and small enough to hold in memory. */
const longestList = 8 * 1024 * 1024;

/** Reads only the ZIP's own list of files. Nothing is unpacked, so a hostile ZIP can't fill the memory. */
export const listArchive: ListArchive = async (size, read) => {
  const readPart = async (range: ByteRange): Promise<DataView | null> => {
    const content = await read(range);
    return content === null ? null : viewOf(await collect(content));
  };
  if (size < endRecordLength) return null;
  const tail = await readPart({ first: Math.max(0, size - endRecordLength - longestComment), last: size - 1 });
  const list = tail === null ? null : findList(tail, size);
  if (list === null) return null;
  if (list.length === 0) return [];
  const view = await readPart({ first: list.start, last: list.start + list.length - 1 });
  const names = view === null ? null : readNames(view, list.count);
  // Folders have no content of their own, and macOS adds __MACOSX and .DS_Store to every ZIP it makes.
  return names?.filter((name) => !name.endsWith("/") && !name.startsWith("__MACOSX/") && !/(?:^|\/)\.DS_Store$/.test(name)) ?? null;
};

/** Finds the last end record that points inside the file. ZIPs over 4 GB store this elsewhere, but uploads are far smaller. */
function findList(tail: DataView, size: number): { start: number; length: number; count: number } | null {
  for (let at = tail.byteLength - endRecordLength; at >= 0; at -= 1) {
    if (tail.getUint32(at, true) !== 0x06054b50) continue;
    if (at + endRecordLength + tail.getUint16(at + 20, true) !== tail.byteLength) continue;
    const count = tail.getUint16(at + 10, true);
    const length = tail.getUint32(at + 12, true);
    const start = tail.getUint32(at + 16, true);
    const recordStart = size - tail.byteLength + at;
    return length <= longestList && start + length <= recordStart ? { start, length, count } : null;
  }
  return null;
}

function readNames(view: DataView, count: number): readonly string[] | null {
  const names: string[] = [];
  let at = 0;
  for (let index = 0; index < count; index += 1) {
    if (at + entryLength > view.byteLength || view.getUint32(at, true) !== 0x02014b50) return null;
    const isUtf8 = (view.getUint16(at + 8, true) & 0x800) !== 0;
    const nameLength = view.getUint16(at + 28, true);
    const next = at + entryLength + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    if (next > view.byteLength) return null;
    const name = new Uint8Array(view.buffer, view.byteOffset + at + entryLength, nameLength);
    names.push(new TextDecoder(isUtf8 ? "utf-8" : "latin1").decode(name));
    at = next;
  }
  return names;
}

const viewOf = (data: Uint8Array): DataView => new DataView(data.buffer, data.byteOffset, data.byteLength);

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
