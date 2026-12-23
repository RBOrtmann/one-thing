import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";

// Lints made-up domain code with the real configuration, so the check itself is tested.
async function brokenRules(code: string): Promise<(string | null)[]> {
  const eslint = new ESLint({ cwd: `${import.meta.dirname}/..` });
  const results = await eslint.lintText(code, { filePath: "packages/domain/src/index.ts" });
  return results.flatMap((result) => result.messages.map((message) => message.ruleId));
}

describe("the domain package boundary", { timeout: 30_000 }, () => {
  test.each([
    ["a framework", `export { useState } from "react";`],
    ["a validation library", `export { z } from "zod";`],
    ["a Node module", `export { readFile } from "node:fs/promises";`],
    ["an adapter package", `export * from "@one-thing/adapters";`],
    ["an adapter by path", `export * from "../../adapters/src/index.ts";`],
    ["an adapter by a disguised path", `export * from "./../../adapters/src/index.ts";`],
    ["a type from a package", `import type { ReactNode } from "react";\nexport type Node = ReactNode;`],
  ])("rejects %s", async (_name, code) => {
    expect(await brokenRules(code)).toContain("no-restricted-imports");
  });

  test("rejects an inline type import", async () => {
    expect(await brokenRules(`export type Node = import("react").ReactNode;`)).toContain("no-restricted-syntax");
  });

  test("rejects a dynamic import", async () => {
    expect(await brokenRules(`export const load = () => import("./ids.ts");`)).toContain("no-restricted-syntax");
  });

  test("allows the domain's own files", async () => {
    expect(await brokenRules(`export * from "./ids.ts";`)).toEqual([]);
  });
});
