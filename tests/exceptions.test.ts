import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter((file) => file !== "" && existsSync(join(root, file)));

/** Ways around the rules that ESLint can't report, because they switch ESLint or the compiler off. */
function escapes(code: string): string[] {
  const forbidden = [
    /\/\*[\s*]*eslint(?!-disable-(?:next-)?line)[^\n]*/g,
    /@ts-(?:nocheck|ignore)[^\n]*/g,
    /\/\/\/\s*<[^\n]*/g,
    /eslint-disable-(?:next-)?line(?![^\n]*\S -- \S)[^\n]*/g,
  ];
  return forbidden.flatMap((pattern) => [...code.matchAll(pattern)].map((match) => match[0]));
}

describe("exceptions to the coding rules", () => {
  // The "~" is removed first. It keeps these samples from failing the scan of this file.
  test.each([
    "/~* eslint-disable */",
    "/~* eslint no-restricted-imports: off */",
    "// @~ts-nocheck",
    "// @~ts-ignore",
    `//~/ <reference types="node" />`,
    "// eslint-~disable-next-line some-rule",
    "// eslint-~disable-next-line",
    "/~*\n  eslint-disable\n*/",
    "/~**\n * eslint-disable\n */",
    `/* files */ //~/ <reference types="node" />`,
  ])("finds %j", (sample) => {
    expect(escapes(sample.replace("~", ""))).not.toEqual([]);
  });

  test("allows a single line with a reason", () => {
    expect(escapes("// eslint-disable-next-line some-rule -- checked above")).toEqual([]);
  });

  test("@ts-expect-error is only for tests", () => {
    const outside = files.filter((file) => /\.tsx?$/.test(file) && !/(?:^|\/)tests?\//.test(file));
    expect(outside.length).toBeGreaterThan(0);
    expect(outside.filter((file) => readFileSync(join(root, file), "utf8").includes("@ts-expect-error"))).toEqual([]);
  });

  test("no file uses one", () => {
    const code = files.filter((file) => /\.(?:[cm]?[jt]s|tsx|jsx)$/.test(file));
    expect(code.length).toBeGreaterThan(0);
    expect(code.flatMap((file) => escapes(readFileSync(join(root, file), "utf8")).map((line) => `${file}: ${line}`))).toEqual([]);
  });

  test("workspace code is .ts or .tsx, so the compiler and ESLint see all of it", () => {
    expect(files.filter((file) => /^(?:packages|apps)\/.*\.(?:[cm]js|[cm]ts|js|jsx)$/.test(file))).toEqual([]);
  });
});
