import { expect, test } from "vitest";
import { collect, withoutPhotoDetails } from "../src/index.ts";

const part = (marker: number, content: Buffer) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(content.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, content]);
};
const text = (each: string) => Buffer.from(each, "latin1");

/** Details with which way is up, and something private after it. */
function details(turn: number, isLittle: boolean): Buffer {
  const list = Buffer.alloc(26);
  const short = (value: number, at: number) => (isLittle ? list.writeUInt16LE(value, at) : list.writeUInt16BE(value, at));
  const long = (value: number, at: number) => (isLittle ? list.writeUInt32LE(value, at) : list.writeUInt32BE(value, at));
  list.write(isLittle ? "II" : "MM", 0, "latin1");
  short(42, 2);
  long(8, 4);
  short(1, 8);
  short(0x0112, 10);
  short(3, 12);
  long(1, 14);
  short(turn, 18);
  return Buffer.concat([text("Exif\0\0"), list, text("GPS 40.7128 N")]);
}
const picture = Buffer.concat([part(0xda, Buffer.from([1, 2, 3])), text("GPS is only a word in here"), Buffer.from([0xff, 0xd9])]);
const colors = part(0xe2, text("ICC_PROFILE\0colors"));
const photo = (...parts: readonly Buffer[]) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...parts, picture]);
const inPieces = async function* (whole: Buffer, size: number): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < whole.length; at += size) yield await Promise.resolve(Uint8Array.from(whole.subarray(at, at + size)));
};
const clean = async (whole: Buffer, size = 7) => Buffer.from(await collect(withoutPhotoDetails(inPieces(whole, size))));

test.each([1, 7, 10_000])("blanks where a photo was taken, and keeps its length and colors, in pieces of %i", async (size) => {
  const original = photo(
    part(0xe0, text("JFIF\0")), part(0xe1, details(6, false)), part(0xe1, text("http://ns.adobe.com/xap/1.0/\0<GPS>")), colors,
    part(0xe2, text("MPF\0GPS")), part(0xed, text("Photoshop GPS")), part(0xee, text("Adobe")), part(0xfe, text("GPS comment")),
  );
  const cleaned = await clean(original, size);
  expect(cleaned).toHaveLength(original.length);
  expect(cleaned.subarray(-picture.length)).toEqual(picture);
  const start = cleaned.subarray(0, -picture.length).toString("latin1");
  for (const gone of ["GPS", "Photoshop", "xap", "MPF"]) expect(start).not.toContain(gone);
  for (const kept of ["JFIF", "ICC_PROFILE\0colors", "Adobe"]) expect(start).toContain(kept);
});

test.each([1, 7, 10_000])("blanks a second picture after the first, and details between scans, in pieces of %i", async (size) => {
  // The table holds what would end the picture anywhere else, and the data has escaped and restart bytes.
  const table = part(0xc4, Buffer.from([1, 0xff, 0xd9, 2]));
  const scan = Buffer.concat([part(0xda, Buffer.from([1, 2, 3])), Buffer.from([7, 0xff, 0, 8, 0xff, 0xd3, 9])]);
  const first = Buffer.concat([Buffer.from([0xff, 0xd8]), scan, table, scan]);
  const second = Buffer.concat([photo(part(0xe1, details(6, false))), text("trailing GPS")]);
  const between = part(0xe1, text("GPS"));
  const end = Buffer.from([0xff, 0xd9]);
  const cleaned = await clean(Buffer.concat([first, between, scan, end, second]), size);
  expect(cleaned).toEqual(Buffer.concat([first, part(0xe1, Buffer.alloc(3)), scan, end, Buffer.alloc(second.length)]));
});

test.each([[6, true], [8, false], [3, true]])("keeps which way is up (%i)", async (turn, isLittle) => {
  const cleaned = await clean(photo(part(0xe1, details(turn, isLittle))));
  // After the start of the file and of this part: "Exif", the byte order, and one entry.
  const written = cleaned.subarray(6);
  expect(written.subarray(0, 8).toString("latin1")).toBe("Exif\0\0MM");
  expect([written.readUInt16BE(14), written.readUInt16BE(16), written.readUInt16BE(24)]).toEqual([1, 0x0112, turn]);
});

test("sends a photo without details as it is", async () => {
  expect(await clean(photo(colors))).toEqual(photo(colors));
});

test.each([
  ["it is cut off", photo(part(0xe1, details(1, false))).subarray(0, 30)],
  ["it isn't a JPEG inside", Buffer.concat([Buffer.from([0xff, 0xd8]), text("something else, with GPS")])],
])("sends nothing if %s", async (_, broken) => {
  const sent: Uint8Array[] = [];
  await expect((async () => {
    for await (const chunk of withoutPhotoDetails(inPieces(broken, 7))) sent.push(chunk);
  })()).rejects.toThrow();
  expect(sent).toEqual([]);
});
