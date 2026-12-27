import type { Bytes } from "@one-thing/domain";

/** The details come first in a photo, and rarely take more than a few hundred KB. */
const searchLimit = 4_000_000;

/**
 * Blanks what a camera writes into a JPEG, such as where it was taken, and keeps which way is up. The length stays the
 * same. If the start of the photo can't be understood, it fails instead of sending details along.
 */
export async function* withoutPhotoDetails(photo: Bytes): AsyncGenerator<Uint8Array> {
  let start: Uint8Array = new Uint8Array();
  let isClean = false;
  for await (const chunk of photo) {
    if (isClean) {
      yield chunk;
      continue;
    }
    const longer = new Uint8Array(start.length + chunk.length);
    longer.set(start);
    longer.set(chunk, start.length);
    start = longer;
    isClean = blankDetails(start);
    if (isClean) yield start;
    else if (start.length > searchLimit) break;
  }
  if (!isClean) throw new Error("This JPEG's details can't be found, so it isn't sent");
}

/** Changes the bytes in place once every part before the picture itself has arrived. Returns false until then. */
function blankDetails(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const parts: { readonly marker: number; readonly from: number; readonly to: number }[] = [];
  let at = 2;
  for (;;) {
    if (at + 4 > bytes.length) return false;
    if (view.getUint8(at) !== 0xff) throw new Error("This isn't a JPEG the app understands");
    const marker = view.getUint8(at + 1);
    // Any number of these may stand before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // The picture itself starts here.
    if (marker === 0xda) break;
    const to = at + 2 + view.getUint16(at + 2);
    if (to > bytes.length) return false;
    parts.push({ marker, from: at + 4, to });
    at = to;
  }
  for (const { marker, from, to } of parts) {
    // Everything an app or camera may add, and comments. The picture needs three of them: 0 is the header, 2 holds
    // the colors, and 14 says how they are stored.
    const isDetail = (marker >= 0xe1 && marker <= 0xef && marker !== 0xe2 && marker !== 0xee) || marker === 0xfe;
    const isColors = marker === 0xe2 && startsWith(bytes, from, "ICC_PROFILE");
    if (!isDetail && (marker !== 0xe2 || isColors)) continue;
    const turn = marker === 0xe1 ? orientation(view, from, to) : null;
    bytes.fill(0, from, to);
    if (turn !== null && to - from >= turnOnly.length) {
      bytes.set(turnOnly, from);
      view.setUint16(from + turnAt, turn);
    }
  }
  return true;
}

const startsWith = (bytes: Uint8Array, at: number, text: string): boolean =>
  Array.from(text, (letter) => letter.charCodeAt(0)).every((code, index) => bytes[at + index] === code);

/** The smallest set of details there is, with one entry: which way is up. */
const turnOnly = Uint8Array.from([
  0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0,
]);
const turnAt = 24;

/** Which way is up, from 1 to 8, or null if these details don't say. */
function orientation(view: DataView, from: number, to: number): number | null {
  const start = from + 6;
  // "Exif", then the byte order, which decides how every later number is read.
  if (to - start < 14 || view.getUint32(from) !== 0x45786966) return null;
  const isLittle = view.getUint16(start) === 0x4949;
  const list = start + view.getUint32(start + 4, isLittle);
  if (list + 2 > to) return null;
  const count = view.getUint16(list, isLittle);
  for (let index = 0; index < count; index += 1) {
    const entry = list + 2 + index * 12;
    if (entry + 12 > to) return null;
    if (view.getUint16(entry, isLittle) !== 0x0112) continue;
    const turn = view.getUint16(entry + 8, isLittle);
    return turn >= 1 && turn <= 8 ? turn : null;
  }
  return null;
}
