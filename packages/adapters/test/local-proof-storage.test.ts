import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { FileRefText } from "../src/index.ts";
import { LocalProofStorage } from "../src/local.ts";
import { bytes, proofStorageContract } from "./proof-storage-contract.ts";

const root = mkdtempSync(join(tmpdir(), "one-thing-files-"));
let count = 0;
const newFolder = (): string => {
  count += 1;
  return join(root, String(count));
};
afterAll(() => {
  rmSync(root, { recursive: true });
});

proofStorageContract("Local", () => Promise.resolve(new LocalProofStorage(newFolder())));

test("leaves no unfinished files behind", async () => {
  const folder = newFolder();
  const storage = new LocalProofStorage(folder);
  const broken = async function* () {
    yield* bytes("half");
    throw new Error("connection lost");
  };
  await expect(storage.save(FileRefText.parse("a"), broken(), 8)).rejects.toThrow();
  expect(readdirSync(folder)).toEqual([]);
});
