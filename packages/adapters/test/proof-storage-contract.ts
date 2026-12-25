import type { Bytes, ProofStorage } from "@one-thing/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { collect, FileRefText } from "../src/index.ts";

export async function* bytes(...chunks: string[]): AsyncGenerator<Uint8Array> {
  for (const chunk of chunks) yield await Promise.resolve(Buffer.from(chunk));
}

async function* failing(): AsyncGenerator<Uint8Array> {
  yield await Promise.resolve(Buffer.from("half"));
  throw new Error("connection lost");
}

/** Every ProofStorage adapter must pass these. */
export function proofStorageContract(name: string, create: () => Promise<ProofStorage>): void {
  describe(`${name} proof storage`, () => {
    const file = FileRefText.parse("file-1");
    const other = FileRefText.parse("file-2");
    const textOf = async (content: Bytes | null) => (content === null ? null : Buffer.from(await collect(content)).toString());
    let storage: ProofStorage;
    beforeEach(async () => {
      storage = await create();
    });

    test("returns a file as it was saved, and as often as asked", async () => {
      await storage.save(file, bytes("one ", "two ", "three"), 13);
      expect(await textOf(await storage.read(file))).toBe("one two three");
      expect(await textOf(await storage.read(file))).toBe("one two three");
    });

    test("returns part of a file, with both ends included", async () => {
      await storage.save(file, bytes("0123", "456789"), 10);
      expect(await textOf(await storage.read(file, { first: 2, last: 5 }))).toBe("2345");
      expect(await textOf(await storage.read(file, { first: 0, last: 0 }))).toBe("0");
      expect(await textOf(await storage.read(file, { first: 9, last: 9 }))).toBe("9");
    });

    test("keeps files apart", async () => {
      await storage.save(file, bytes("first"), 5);
      await storage.save(other, bytes("second"), 6);
      await storage.remove(file);
      expect(await storage.read(file)).toBeNull();
      expect(await textOf(await storage.read(other))).toBe("second");
    });

    test("has nothing for a file that was never saved, and removing it is fine", async () => {
      expect(await storage.read(file)).toBeNull();
      await expect(storage.remove(file)).resolves.toBeUndefined();
    });

    test("keeps nothing if the content fails partway, and can be tried again", async () => {
      await expect(storage.save(file, failing(), 10)).rejects.toThrow("connection lost");
      expect(await storage.read(file)).toBeNull();
      await storage.save(file, bytes("whole"), 5);
      expect(await textOf(await storage.read(file))).toBe("whole");
    });

    test.each([["shorter", 6], ["longer", 4]])("keeps nothing if the content is %s than it was said to be", async (_, size) => {
      await expect(storage.save(file, bytes("fi", "ve!"), size)).rejects.toThrow();
      expect(await storage.read(file)).toBeNull();
    });
  });
}
