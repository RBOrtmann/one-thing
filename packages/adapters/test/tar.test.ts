import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { collect, tarOf, type TarFile } from "../src/index.ts";
import { bytes } from "./proof-storage-contract.ts";

const now = new Date("2026-01-05T15:00:00Z");
let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "one-thing-tar-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true });
  vi.restoreAllMocks();
});

const file = (path: string, text: string): TarFile => ({ path, size: Buffer.byteLength(text), content: bytes(text) });
const each = async function* (files: readonly TarFile[]): AsyncGenerator<TarFile> {
  for (const one of files) yield await Promise.resolve(one);
};

test("makes an archive that the system's own tar unpacks, whatever the names and sizes", async () => {
  const files = [
    file("data.json", "{}"),
    file("proof/2027-W01/Empty.mp3", ""),
    file("proof/2027-W01/One block.mp3", "x".repeat(512)),
    file("proof/2027-W01/Nächte 夜.mp3", "y".repeat(513)),
    // Around the length where the plain name runs out, and where the extra record's length needs a third digit.
    ...Array.from({ length: 25 }, (_, index) => 65 + index).flatMap((length) => ["n", "ä"].map((first) =>
      file(`proof/2027-W01/${first}${"n".repeat(length)}.mp3`, `${length}`))),
    file(`proof/2027-W01/${"n".repeat(200)}.mp3`, "long"),
  ];
  const archive = await collect(tarOf(each(files), now));
  expect(archive.length % 512).toBe(0);
  const checked = execFileSync("tar", ["-xvf", "-", "-C", folder], { input: archive, encoding: "utf8", env: { ...process.env, LC_ALL: "C.UTF-8" } });
  expect(checked.trim().split("\n")).toHaveLength(files.length);
  expect(readdirSync(join(folder, "proof/2027-W01"))).toHaveLength(files.length - 1);
  for (const { path, size } of files) expect(readFileSync(join(folder, path))).toHaveLength(size);
  expect(readFileSync(join(folder, "proof/2027-W01/Nächte 夜.mp3"), "utf8")).toBe("y".repeat(513));
});

test("fails as a whole if a file fails partway, and doesn't ask for the next one", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const asked: string[] = [];
  const files = async function* (): AsyncGenerator<TarFile> {
    asked.push("first");
    yield await Promise.resolve({ path: "a.mp3", size: 10, content: failing() });
    asked.push("second");
    yield file("b.mp3", "never");
  };
  const failing = async function* (): AsyncGenerator<Uint8Array> {
    yield await Promise.resolve(Buffer.from("half"));
    throw new Error("The connection broke");
  };
  await expect(collect(tarOf(files(), now))).rejects.toThrow("The connection broke");
  expect(asked).toEqual(["first"]);
});

test("stops asking for files once nobody is downloading", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  let asked = 0;
  const files = async function* (): AsyncGenerator<TarFile> {
    for (;;) {
      asked += 1;
      yield await Promise.resolve(file(`${asked}.mp3`, "sound"));
    }
  };
  const reader = tarOf(files(), now).getReader();
  await reader.read();
  await reader.cancel();
  await new Promise((resolve) => setTimeout(resolve, 20));
  const after = asked;
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(asked).toBe(after);
  expect(asked).toBeLessThan(5);
});
