import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter((file) => existsSync(join(root, file)));

/** Ways around the rules that ESLint can't report, because they switch ESLint or the compiler off. */
function escapes(code: string): string[] {
  return code.split("\n").filter(
    (line) =>
      /\/\*\s*eslint(?!-disable-(?:next-)?line)/.test(line) ||
      /^\s*(?:\/\/|\/\*)\s*@ts-(?:nocheck|ignore)/.test(line) ||
      /^\s*\/\/\/\s*<reference/.test(line) ||
      (/eslint-disable-(?:next-)?line/.test(line) && !/eslint-disable-(?:next-)?line \S.* -- \S/.test(line)),
  );
}

describe("exceptions to the coding rules", () => {
  test.each([
    "/* eslint-disable */",
    "/* eslint no-restricted-imports: off */",
    "// @ts-nocheck",
    "// @ts-ignore",
    `/// <reference types="node" />`,
    "// eslint-disable-next-line some-rule",
    "// eslint-disable-next-line",
  ])("finds %s", (line) => {
    expect(escapes(line)).toEqual([line]);
  });

  test("allows a single line with a reason", () => {
    expect(escapes("// eslint-disable-next-line some-rule -- checked above")).toEqual([]);
  });

  test("no file uses one", () => {
    const code = files.filter((file) => /\.(?:[cm]?[jt]s|tsx|jsx)$/.test(file) && file !== "tests/exceptions.test.ts");
    expect(code.length).toBeGreaterThan(0);
    expect(code.flatMap((file) => escapes(readFileSync(join(root, file), "utf8")).map((line) => `${file}: ${line}`))).toEqual([]);
  });

  test("workspace code is TypeScript, so the compiler sees all of it", () => {
    expect(files.filter((file) => /^(?:packages|apps)\/.*\.(?:[cm]?js|jsx)$/.test(file))).toEqual([]);
  });
});
