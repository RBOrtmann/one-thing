// Checks that relative links and anchors in Markdown files work, and that Mermaid diagrams render.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = join(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.md"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter((file) => file !== "" && existsSync(join(root, file)));
const problems: string[] = [];

const read = (file: string): string => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
const withoutCode = (text: string): string => text.replace(/^ *```[\s\S]*?^ *```/gm, "");

/** The anchors GitHub makes from headings. */
function anchors(text: string): Set<string> {
  const found = new Set<string>();
  for (const [, heading = ""] of withoutCode(text).matchAll(/^#{1,6} +(.+)$/gm)) {
    const slug = heading
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .replaceAll(" ", "-");
    let unique = slug;
    for (let count = 1; found.has(unique); count += 1) unique = `${slug}-${count}`;
    found.add(unique);
  }
  return found;
}

let links = 0;
for (const file of files) {
  const text = withoutCode(read(file)).replace(/`[^`\n]*`/g, (code) => (code.includes("](") ? "" : code));
  const targets = [
    ...[...text.matchAll(/\]\((<[^>\n]*>|[^)\s]+)(?:\s+["'][^)]*)?\)/g)].map((match) => match[1] ?? ""),
    ...[...text.matchAll(/^ *\[[^\]]+\]: *(\S+)/gm)].map((match) => match[1] ?? ""),
    ...[...text.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((match) => match[1] ?? ""),
  ];
  for (const target of targets.map((each) => each.replace(/^<(.*)>$/, "$1"))) {
    if (/^[a-z]+:/.test(target)) continue;
    links += 1;
    const [path = "", anchor] = target.split("#");
    const linked = path === "" ? file : normalize(join(dirname(file), decodeURIComponent(path)));
    if (!existsSync(join(root, linked))) {
      problems.push(`${file}: "${target}" does not exist`);
    } else if (anchor !== undefined && linked.endsWith(".md") && !anchors(read(linked)).has(anchor)) {
      problems.push(`${file}: "${target}" has no such heading`);
    }
  }
}

const diagrams = files.flatMap((file) =>
  [...read(file).matchAll(/^ *```mermaid *\n([\s\S]*?)^ *```/gm)].map((match, index) => ({
    name: `${file}, diagram ${index + 1}`,
    source: match[1] ?? "",
  })),
);

// A diagram that is written another way or never closed would be skipped, so that is a problem in itself.
for (const file of files) {
  const fences = [...read(file).matchAll(/^.*(?:`{3,}|~{3,})[ \t]*mermaid\b.*$/gim)].map((match) => match[0]);
  for (const fence of fences) {
    if (!/^ *```mermaid *$/.test(fence)) problems.push(`${file}: write "${fence.trim()}" as "\`\`\`mermaid"`);
  }
  const drawn = diagrams.filter((diagram) => diagram.name.startsWith(`${file}, `)).length;
  if (fences.length !== drawn) problems.push(`${file}: ${fences.length} diagrams start, but ${drawn} are complete`);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const dist = dirname(fileURLToPath(import.meta.resolve("mermaid")));
  await page.route("http://docs.test/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") await route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
    else await route.fulfill({ path: join(dist, pathname) });
  });
  await page.goto("http://docs.test/");
  for (const { name, source } of diagrams) {
    const error = await page.evaluate<string | null>(`
      import("/mermaid.esm.min.mjs").then(async ({ default: mermaid }) => {
        mermaid.initialize({ startOnLoad: false });
        const { svg } = await mermaid.render("diagram", ${JSON.stringify(source)});
        return svg.includes("<svg") ? null : "nothing was drawn";
      }).catch((error) => String(error))
    `);
    if (error !== null) problems.push(`${name}: ${error}`);
  }
} finally {
  await browser.close();
}

console.log(`${files.length} pages, ${links} links, ${diagrams.length} diagrams`);
for (const problem of problems) console.error(problem);
if (problems.length > 0) process.exit(1);
