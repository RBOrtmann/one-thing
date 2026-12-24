import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ByteRange } from "@one-thing/domain";
import { strToU8, zipSync } from "fflate";
import { expect, test } from "vitest";
import { listArchive } from "../src/index.ts";

function list(data: Uint8Array) {
  const ranges: ByteRange[] = [];
  const entries = listArchive(data.length, (range) => {
    ranges.push(range);
    const part = data.subarray(range.first, range.last + 1);
    return Promise.resolve((async function* () {
      yield await Promise.resolve(part);
    })());
  });
  return { entries, ranges };
}

const zip = (names: readonly string[], comment = "") =>
  zipSync(Object.fromEntries(names.map((name) => [name, strToU8("x".repeat(300))])), { level: 0, comment });

test("reads only the end of a large ZIP", async () => {
  const large = zipSync({ "Kick.wav": new Uint8Array(3_000_000), "Snare.wav": new Uint8Array(3_000_000) }, { level: 0 });
  const { entries, ranges } = list(large);
  expect(await entries).toEqual(["Kick.wav", "Snare.wav"]);
  expect(ranges.reduce((sum, { first, last }) => sum + last - first + 1, 0)).toBeLessThan(70_000);
});

test("lists many files, whatever the length of the comment at the end", async () => {
  const names = Array.from({ length: 1500 }, (_, index) => `Samples/Höhen ${index}.wav`);
  expect(await list(zip(names)).entries).toEqual(names);
  expect(await list(zip(["a.wav"], "x".repeat(65_535))).entries).toEqual(["a.wav"]);
});

test("lists a small ZIP in the ZIP64 format, and one with extra bytes after its end", async () => {
  const zip64 = readFileSync(join(import.meta.dirname, "fixtures/zip64.zip"));
  expect(await list(zip64).entries).toEqual(["Racks/Bass.adg", "Kick.wav"]);
  expect(await list(Buffer.concat([zip(["a.wav"]), Buffer.from("\n")])).entries).toEqual(["a.wav"]);
});

test.each<[string, (data: Uint8Array) => Uint8Array]>([
  ["cut off at the end", (data) => data.subarray(0, -5)],
  ["cut off at the start, so the list isn't where it says", (data) => data.subarray(200)],
  ["with a damaged list", (data) => data.map((byte, index) => (index === data.length - 22 - 51 ? 0 : byte))],
  ["that claims more files than it lists", (data) => data.map((byte, index) => (index === data.length - 12 ? 9 : byte))],
])("refuses a ZIP %s", async (_, damage) => {
  expect(await list(damage(zip(["a.wav"]))).entries).toBeNull();
});

test("stops if the file is gone", async () => {
  expect(await listArchive(1000, () => Promise.resolve(null))).toBeNull();
});
