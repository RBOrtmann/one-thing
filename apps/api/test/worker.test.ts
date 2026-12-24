import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Miniflare, Response as RuntimeResponse, type RequestInit } from "miniflare";
import { afterAll, beforeAll, expect, test } from "vitest";
import { FakeDropbox } from "../../../packages/adapters/test/fake-dropbox.ts";
import { buildWorker } from "../../../scripts/build-worker.ts";
import { ErrorView, FileView, HistoryView, ThisWeekView } from "../src/contract.ts";

// The real bundle in Cloudflare's own local runtime, with its D1 and Access. Only Dropbox is a stand-in.
const folder = mkdtempSync(join(tmpdir(), "one-thing-worker-"));
const dropbox = new FakeDropbox();
const running: Miniflare[] = [];
let script: string;

beforeAll(async () => {
  script = readFileSync(await buildWorker(folder), "utf8");
}, 60_000);
afterAll(async () => {
  await Promise.all(running.map((each) => each.dispose()));
  rmSync(folder, { recursive: true });
});

type Access = { aud: string; identity?: Record<string, unknown> };
const owner: Access = { aud: "audience", identity: { email: "Owner@example.com" } };

function start(access: Access | null, settings: Record<string, string> = {}) {
  const env = {
    ACCESS_AUDIENCE: "audience", OWNER_EMAIL: "owner@example.com", DROPBOX_APP_KEY: "app-key", DROPBOX_REFRESH_TOKEN: "refresh",
    TIME_ZONE: "America/New_York", ...settings,
  };
  const runtime = new Miniflare({
    workers: [{
      config: {
        name: "one-thing",
        compatibilityDate: "2026-12-01",
        manifest: { mainModule: "worker.js", modulesRoot: folder, modules: { "worker.js": { type: "esm", contents: script } } },
        env: {
          ...Object.fromEntries(Object.entries(env).map(([name, value]) => [name, { type: "text" as const, value }])),
          DB: { type: "d1", id: "DB" },
        },
        ...(access === null ? {} : { access: { dev: access } }),
      },
      dev: {
        rootPath: folder,
        outboundService: {
          type: "fetcher",
          handler: async (sent) => {
            const answer = await dropbox.fetch(sent.url, {
              method: sent.method, headers: [...sent.headers], body: await sent.arrayBuffer(),
            });
            return new RuntimeResponse(await answer.arrayBuffer(), { status: answer.status, headers: [...answer.headers] });
          },
        },
      },
    }],
  });
  running.push(runtime);
  const request = (path: string, init?: RequestInit) => runtime.dispatchFetch(`https://one-thing.example${path}`, init);
  const tables = async () => {
    const db = await runtime.getD1Database("DB");
    return (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\'").all()).results;
  };
  return { request, tables };
}

test("plays the whole way through: the week, an upload to Dropbox, a win, and seeking in the history", async () => {
  const { request, tables } = start(owner);
  // Several requests arrive at once on the very first visit.
  const first = await Promise.all([1, 2, 3].map(async () => ThisWeekView.parse(await (await request("/api/this-week")).json())));
  expect(first.map((week) => week.menu.length > 0)).toEqual([true, true, true]);

  expect(await tables()).not.toEqual([]);

  const uploaded = await request("/api/uploads?name=Loop.mp3", {
    method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: "ID3 0123456789",
  });
  const file = FileView.parse(await uploaded.json());
  expect([...dropbox.files.keys()]).toEqual([`/proof/${file.file}`]);

  const completed = await request("/api/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectiveId: "new-idea", note: "", proofs: [{ type: "upload", file: file.file, waveform: null }] }),
  });
  expect(completed.status).toBe(200);
  const history = HistoryView.parse(await (await request("/api/history")).json());
  expect(history.weeks[0]?.completions).toMatchObject([{ objectiveId: "new-idea", proofs: [file] }]);

  const part = await request(`/api/files/${file.file}`, { headers: { Range: "bytes=4-6" } });
  expect([part.status, part.headers.get("Content-Range"), await part.text()]).toEqual([206, "bytes 4-6/14", "012"]);
}, 30_000);

test.each<[string, Access | null]>([
  ["nobody signed in", null],
  ["someone else signed in", { aud: "audience", identity: { email: "stranger@example.com" } }],
  ["the sign-in was for another app", { ...owner, aud: "another-app" }],
  ["the sign-in has no email address", { aud: "audience" }],
])("refuses everything if %s", async (_, access) => {
  const { request, tables } = start(access);
  const calls = dropbox.calls.length;
  for (const path of ["/api/this-week", "/api/history", "/api/files/some-file", "/anything"]) {
    // Headers and cookies anyone can send don't help.
    const response = await request(path, {
      headers: { "Cf-Access-Authenticated-User-Email": "owner@example.com", "Cf-Access-Jwt-Assertion": "a.b.c", Cookie: "CF_Authorization=a.b.c" },
    });
    expect([response.status, ErrorView.parse(await response.json()).error]).toEqual([401, "signed_out"]);
  }
  expect(dropbox.calls).toHaveLength(calls);
  expect(await tables()).toEqual([]);
}, 30_000);

test("refuses to run with a setting missing, and doesn't say which", async () => {
  const response = await start(owner, { OWNER_EMAIL: "" }).request("/api/this-week");
  expect([response.status, await response.json()]).toEqual([500, { error: "server_error" }]);
}, 30_000);
