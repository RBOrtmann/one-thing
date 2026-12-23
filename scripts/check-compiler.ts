// Fails if a dependency change swaps the compiler. See docs/typescript.md.
import { execFileSync } from "node:child_process";

const version = execFileSync("tsc", ["--version"], { encoding: "utf8" }).trim();
console.log(`tsc: ${version}`);
if (!version.startsWith("Version 7.")) {
  console.error("Type checking must use TypeScript 7.");
  process.exit(1);
}
