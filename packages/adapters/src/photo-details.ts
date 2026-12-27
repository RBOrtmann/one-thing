import type { Bytes } from "@one-thing/domain";

/** The details come first in a photo, and rarely take more than a few hundred KB. */
const searchLimit = 4_000_000;

/**
 * Blanks what a camera writes into a JPEG, such as where it was taken, and keeps which way is up. Whatever follows the
 * picture is blanked too, because some cameras add a second one there, with details of its own. The length stays the
 * same. If the start of the photo can't be understood, it fails instead of sending details along.
 */
export async function* withoutPhotoDetails(photo: Bytes): AsyncGenerator<Uint8Array> {
  let start: Uint8Array = new Uint8Array();
  let blankRest: ((bytes: Uint8Array) => void) | null = null;
  for await (const chunk of photo) {
    if (blankRest !== null) {
      const copy = Uint8Array.from(chunk);
      blankRest(copy);
      yield copy;
      continue;
    }
    const longer = new Uint8Array(start.length + chunk.length);
    longer.set(start);
    longer.set(chunk, start.length);
    start = longer;
    const picture = blankDetails(start);
    if (picture !== null) {
      blankRest = pictureCleaner();
      blankRest(start.subarray(picture));
      yield start;
    } else if (start.length > searchLimit) break;
  }
  if (blankRest === null) throw new Error("This JPEG's details can't be found, so it isn't sent");
}

/** Everything an app or camera may add, and comments. */
const isAdded = (marker: number): boolean => (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;

/**
 * Takes the picture itself piece by piece, in order, and changes it in place. Its data may come in several scans with
 * other parts between them. Inside the data, 0xff is always followed by something that isn't the start of a part.
 */
function pictureCleaner(): (bytes: Uint8Array) => void {
  type State =
    | { readonly type: "data" | "marker" | "ended" }
    | { readonly type: "length"; readonly marker: number; readonly high: number | null }
    | { readonly type: "part"; readonly marker: number; readonly left: number };
  let state: State = { type: "data" };
  return (bytes) => {
    let at = 0;
    while (at < bytes.length) {
      switch (state.type) {
        case "data": {
          const next = bytes.indexOf(0xff, at);
          if (next === -1) return;
          at = next + 1;
          state = { type: "marker" };
          break;
        }
        case "marker": {
          const marker = bytes[at] ?? 0;
          at += 1;
          if (marker === 0xff) break;
          if (marker === 0xd9) state = { type: "ended" };
          else if (marker <= 0x01 || (marker >= 0xd0 && marker <= 0xd8)) state = { type: "data" };
          else state = { type: "length", marker, high: null };
          break;
        }
        case "length": {
          const value = bytes[at] ?? 0;
          at += 1;
          state = state.high === null
            ? { ...state, high: value }
            // The length counts its own two bytes.
            : { type: "part", marker: state.marker, left: Math.max(0, state.high * 256 + value - 2) };
          break;
        }
        case "part": {
          const end = Math.min(bytes.length, at + state.left);
          if (isAdded(state.marker)) bytes.fill(0, at, end);
          const left: number = state.left - (end - at);
          at = end;
          state = left === 0 ? { type: "data" } : { ...state, left };
          break;
        }
        case "ended":
          bytes.fill(0, at);
          return;
      }
    }
  };
}

/** Changes the bytes in place once every part before the picture itself has arrived. Returns where the picture starts, or null until then. */
function blankDetails(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const parts: { readonly marker: number; readonly from: number; readonly to: number }[] = [];
  let at = 2;
  for (;;) {
    if (at + 4 > bytes.length) return null;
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
    if (to > bytes.length) return null;
    parts.push({ marker, from: at + 4, to });
    at = to;
  }
  for (const { marker, from, to } of parts) {
    // The picture needs three of them: 0 is the header, 2 can hold the colors, and 14 says how they are stored.
    const isNeeded = marker === 0xe0 || marker === 0xee || (marker === 0xe2 && startsWith(bytes, from, "ICC_PROFILE"));
    if (!isAdded(marker) || isNeeded) continue;
    const turn = marker === 0xe1 ? orientation(view, from, to) : null;
    bytes.fill(0, from, to);
    if (turn !== null && to - from >= turnOnly.length) {
      bytes.set(turnOnly, from);
      view.setUint16(from + turnAt, turn);
    }
  }
  return at;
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
