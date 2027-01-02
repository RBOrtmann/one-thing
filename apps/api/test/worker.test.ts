import { execFile, execFileSync } from "node:child_process";
import { createECDH, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Miniflare, Response as RuntimeResponse, type RequestInit } from "miniflare";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { unstable_readConfig } from "wrangler";
import { z } from "zod";
import { FakeAccess } from "../../../packages/adapters/test/fake-access.ts";
import { FakeDropbox } from "../../../packages/adapters/test/fake-dropbox.ts";
import { ErrorView, FileView, HistoryView, NotificationsView, SharedView, ShareView, ThisWeekView } from "../src/contract.ts";

// What `wrangler deploy` would send, in Cloudflare's own local runtime, with its D1. Dropbox and Cloudflare's sign-in are stand-ins.
const root = join(import.meta.dirname, "../../..");
const { assets, compatibility_date: compatibilityDate } = unstable_readConfig({ config: join(root, "wrangler.jsonc") });
const folder = mkdtempSync(join(tmpdir(), "one-thing-worker-"));
const access = new FakeAccess();
const dropbox = new FakeDropbox();
const picked = "RIFF1234WAVEfmt ";
/** What Apple's push service was asked to send. */
const pushed: string[] = [];
const running: Miniflare[] = [];
let script: string;

beforeAll(async () => {
  await promisify(execFile)("npx", ["wrangler", "deploy", "--dry-run", "--outdir", folder], {
    cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
  });
  script = readFileSync(join(folder, "worker.js"), "utf8");
}, 60_000);
afterAll(async () => {
  await Promise.all(running.map((each) => each.dispose()));
  rmSync(folder, { recursive: true });
});

/** `token` is what Cloudflare adds to every request of someone who signed in. */
function start(token: string | null, settings: Record<string, string> = {}) {
  const env = {
    ACCESS_TEAM: access.team, ACCESS_AUDIENCE: access.audience, OWNER_EMAIL: "owner@example.com", DROPBOX_APP_KEY: "app-key", DROPBOX_REFRESH_TOKEN: "refresh",
    TIME_ZONE: "America/New_York", ...settings,
  };
  const runtime = new Miniflare({
    workers: [{
      config: {
        name: "one-thing",
        compatibilityDate: compatibilityDate ?? "",
        assets: {
          directory: join(root, assets?.directory ?? ""),
          hasUserWorker: true,
          notFoundHandling: assets?.not_found_handling ?? "none",
          runWorkerFirst: assets?.run_worker_first ?? false,
        },
        manifest: { mainModule: "worker.js", modulesRoot: folder, modules: { "worker.js": { type: "esm", contents: script } } },
        env: {
          ...Object.fromEntries(Object.entries(env).map(([name, value]) => [name, { type: "text" as const, value }])),
          DB: { type: "d1", id: "DB" },
        },
      },
      dev: {
        rootPath: folder,
        outboundService: {
          type: "fetcher",
          handler: async (sent) => {
            if (new URL(sent.url).hostname === "web.push.apple.com") {
              pushed.push(sent.url);
              return new RuntimeResponse(null, { status: 201 });
            }
            if (new URL(sent.url).hostname === "dl.dropboxusercontent.com") return new RuntimeResponse(picked, { headers: { "Content-Length": String(picked.length) } });
            const answer = sent.url === `${access.team}/cdn-cgi/access/certs` ? await access.certs() : await dropbox.fetch(sent.url, {
              method: sent.method, headers: [...sent.headers], body: await sent.arrayBuffer(),
            });
            return new RuntimeResponse(await answer.arrayBuffer(), { status: answer.status, headers: [...answer.headers] });
          },
        },
      },
    }],
  });
  running.push(runtime);
  const request = (path: string, { headers = {}, ...init }: Omit<RequestInit, "headers"> & { headers?: Record<string, string> } = {}) =>
    runtime.dispatchFetch(`https://one-thing.example${path}`, {
      ...init, headers: { ...headers, ...(token === null ? {} : { "Cf-Access-Jwt-Assertion": token }) },
    });
  const tables = async () => {
    const db = await runtime.getD1Database("DB");
    return (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_cf%' ESCAPE '\\'").all()).results;
  };
  /** Someone without any sign-in. */
  const friend = (path: string, headers: Record<string, string> = {}) => runtime.dispatchFetch(`https://one-thing.example${path}`, { headers });
  /** What Cloudflare does every hour. */
  const hourly = async (at: string) => (await runtime.getWorker()).scheduled({ cron: "0 * * * *", scheduledTime: new Date(at) });
  return { request, friend, tables, hourly, database: () => runtime.getD1Database("DB") };
}

test("plays the whole way through: the week, an upload to Dropbox, a win, and seeking in the history", async () => {
  const { request, tables } = start(await access.token({ email: "Owner@example.com" }));
  // Several requests arrive at once on the very first visit.
  const first = await Promise.all([1, 2, 3].map(async () => ThisWeekView.parse(await (await request("/api/this-week")).json())));
  expect(first.map((week) => week.menu.length > 0)).toEqual([true, true, true]);

  expect(await tables()).not.toEqual([]);

  const uploaded = await request("/api/uploads?name=Loop.mp3", {
    method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: "ID3 0123456789",
  });
  const file = FileView.parse(await uploaded.json());
  expect([...dropbox.files.keys()]).toEqual([`/proof/${file.file}`]);
  expect(dropbox.announced).toBe("14");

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

  // In Cloudflare's runtime, because the download uses a kind of pipe that only exists there.
  const everything = await request("/api/export/1");
  const names = execFileSync("tar", ["-t"], { input: new Uint8Array(await everything.arrayBuffer()), encoding: "utf8" });
  expect(names.trim().split("\n")).toEqual(["data.json", `proof/${history.weeks[0]?.id ?? ""}/Loop.mp3`]);
}, 30_000);

test("copies a file picked from Dropbox into the app's own folder, and says how long it is", async () => {
  const { request } = start(await access.token({ email: "owner@example.com" }));
  expect(await (await request("/api/picker")).json()).toEqual({ appKey: "app-key" });
  const pick = (link: string) => request("/api/uploads/picked", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Loop.wav", link }),
  });
  const file = FileView.parse(await (await pick("https://dl.dropboxusercontent.com/1/view/abc/Loop.wav")).json());
  expect(file).toMatchObject({ type: "audio", size: picked.length });
  expect(dropbox.files.get(`/proof/${file.file}`)?.toString()).toBe(picked);
  // Cloudflare passes the download on as it arrives, and still knows its length.
  expect(dropbox.announced).toBe(String(picked.length));
  expect((await pick("https://example.com/Loop.wav")).status).toBe(400);
}, 30_000);

test.each<[string, () => Promise<string | null>]>([
  ["nobody signed in", () => Promise.resolve(null)],
  ["someone else signed in", () => access.token({ email: "stranger@example.com" })],
  ["the sign-in was for another app", () => access.token({ aud: ["another-app"] })],
  ["the sign-in is forged", () => new FakeAccess().token()],
])("refuses everything if %s", async (_, token) => {
  const { request, tables } = start(await token());
  const calls = dropbox.calls.length;
  for (const path of ["/api", "/api/this-week", "/api/history", "/api/files/some-file", "/api/export", "/api/export/1", "/api/anything"]) {
    // A header or cookie without a signature doesn't help.
    const response = await request(path, {
      headers: { "Cf-Access-Authenticated-User-Email": "owner@example.com", Cookie: "CF_Authorization=a.b.c" },
    });
    expect([response.status, ErrorView.parse(await response.json()).error]).toEqual([401, "signed_out"]);
  }
  expect(dropbox.calls).toHaveLength(calls);
  expect(await tables()).toEqual([]);
}, 30_000);

test("a link opens one achievement without a sign-in, and nothing else", async () => {
  const { request, friend } = start(await access.token());
  await request("/api/this-week");
  const uploaded = await request("/api/uploads?name=Loop.mp3", {
    method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: "ID3 0123456789",
  });
  const { file } = FileView.parse(await uploaded.json());
  const json = { "Content-Type": "application/json" };
  await request("/api/completions", {
    method: "POST", headers: json, body: JSON.stringify({ objectiveId: "new-idea", note: "", proofs: [{ type: "upload", file, waveform: null }] }),
  });
  const completion = HistoryView.parse(await (await request("/api/history")).json()).weeks[0]?.completions[0]?.id ?? "";
  const setShared = async (shared: boolean) =>
    ShareView.parse(await (await request(`/api/completions/${completion}/shared`, { method: "PUT", headers: json, body: JSON.stringify({ shared }) })).json()).share;
  const link = `/share/${await setShared(true) ?? ""}`;

  const page = await friend(link, { "Sec-Fetch-Mode": "navigate" });
  expect([page.status, await page.text()]).toEqual([200, expect.stringContaining('property="og:title" content="Start a new 8-bar idea"')]);
  expect(SharedView.parse(await (await friend(`${link}/about`)).json()).proofs).toHaveLength(1);
  const part = await friend(`${link}/files/0`, { Range: "bytes=4-6" });
  expect([part.status, part.headers.get("Content-Range"), await part.text()]).toEqual([206, "bytes 4-6/14", "012"]);
  // What the page and its preview are made of is public too.
  for (const [path, type] of [["app/share.js", "javascript"], ["app/share.css", "css"], ["art/steps.png", "image/png"], ["art/icon.png", "image/png"]] as const) {
    const asset = await friend(`/share/${path}`);
    expect([path, asset.status, asset.headers.get("Content-Type")]).toEqual([path, 200, expect.stringContaining(type)]);
    await asset.arrayBuffer();
  }

  // An iPhone asks for the app's icon without the sign-in, and shows a letter when it doesn't get it.
  const web = join(root, "apps/web");
  const touchIcon = /rel="apple-touch-icon" href="([^"]+)"/.exec(readFileSync(join(web, "index.html"), "utf8"))?.[1];
  const { icons } = z.object({ icons: z.array(z.object({ src: z.string() })) }).parse(JSON.parse(readFileSync(join(web, "public/manifest.webmanifest"), "utf8")));
  for (const icon of [touchIcon, ...icons.map((each) => each.src)]) expect(icon).toBe("/share/art/icon.png");

  const elsewhere = [
    "/api/this-week", "/api/history", `/api/files/${file}`, `/api/completions/${completion}/shared`, "/share/../api/history", "/share/%2e%2e/api/history",
    "/api/share/x", "//share/../api/history", "/sharex", "/share/..%2fapi/history", "/share//api/history", "/share/api/history", "/share/mcp",
  ];
  for (const path of elsewhere) {
    const response = await friend(path);
    const text = await response.text();
    expect(text, path).not.toMatch(/new-idea|8-bar|Loop\.mp3/);
    if (path.startsWith("/api")) expect([path, response.status]).toEqual([path, 401]);
  }

  await setShared(false);
  for (const path of [link, `${link}/about`, `${link}/files/0`]) expect((await friend(path)).status).toBe(404);
}, 30_000);

describe("the Claude connector", () => {
  const audience = "connector-audience";
  const call = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_this_week" } }) };

  test("answers with its own sign-in, which doesn't open the app", async () => {
    const { request, tables } = start(await access.token({ aud: [audience] }), { CONNECTOR_AUDIENCE: audience });
    for (const path of ["/api/this-week", "/api/completions", "/api/files/some-file", "/api/export/1", "/api//mcp"]) {
      expect((await request(path)).status).toBe(401);
    }
    expect(await tables()).toEqual([]);
    const answer = await request("/mcp", call);
    expect([answer.status, await answer.text()]).toEqual([200, expect.stringContaining("daysLeft")]);
  }, 30_000);

  test.each<[string, () => Promise<string | null>]>([
    ["nobody signed in", () => Promise.resolve(null)],
    ["someone else signed in", () => access.token({ aud: [audience], email: "stranger@example.com" })],
    ["the sign-in was for the app itself", () => access.token()],
    ["the sign-in is forged", () => new FakeAccess().token({ aud: [audience] })],
  ])("refuses if %s", async (_, token) => {
    const { request, tables } = start(await token(), { CONNECTOR_AUDIENCE: audience });
    for (const path of ["/mcp", "/mcp/", "/mcp/anything"]) expect((await request(path, call)).status).toBe(401);
    expect(await tables()).toEqual([]);
  }, 30_000);

  test("is off without a sign-in of its own, and can't share the app's", async () => {
    const token = await access.token();
    expect((await start(token).request("/mcp", call)).status).toBe(404);
    expect((await start(token, { CONNECTOR_AUDIENCE: access.audience }).request("/mcp", call)).status).toBe(500);
  }, 30_000);
});

describe("notifications", () => {
  const key = JSON.stringify(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }));
  const phone = createECDH("prime256v1");
  phone.generateKeys();
  const json = { "Content-Type": "application/json" };
  const device = JSON.stringify({
    endpoint: "https://web.push.apple.com/phone", keys: { p256dh: phone.getPublicKey("base64url"), auth: Buffer.alloc(16, 1).toString("base64url") },
  });

  const signedUp = async () => {
    const online = start(await access.token(), { PUSH_KEY: key });
    expect((await online.request("/api/notifications/devices", { method: "POST", headers: json, body: device })).status).toBe(200);
    pushed.length = 0;
    return online;
  };

  test("say in the evening that a song is ready, and never show the private key", async () => {
    const { request, hourly, database } = await signedUp();
    const offered = await (await request("/api/notifications")).text();
    expect(NotificationsView.parse(JSON.parse(offered)).key).toMatch(/^B[\w-]{86}$/);
    expect(offered).not.toContain('"d"');
    await request("/api/this-week");
    expect((await request("/api/tracks", { method: "POST", headers: json, body: JSON.stringify({ title: "Rain", kind: "original", from: "mix" }) })).status).toBe(200);
    const [track] = ThisWeekView.parse(await (await request("/api/this-week")).json()).tracks;
    const rested = await request("/api/rests", {
      method: "POST", headers: json, body: JSON.stringify({ song: { type: "track", track: track?.id }, weeks: 1, note: "" }),
    });
    expect(rested.status).toBe(200);

    await (await database()).prepare("UPDATE rests SET set_down_on = '2027-01-05', back_on = '2027-01-12'").run();
    await hourly("2027-01-11T23:00:00Z");
    expect(pushed).toEqual([]);
    await hourly("2027-01-12T23:00:00Z"); // a Tuesday, at 6 PM
    await hourly("2027-01-13T00:00:00Z");
    expect(pushed).toEqual(["https://web.push.apple.com/phone"]);
  }, 30_000);

  test("say on Thursday and Sunday evening that the week is still open", async () => {
    const { hourly } = await signedUp();
    await hourly("2027-01-06T23:00:00Z");
    expect(pushed).toEqual([]);
    for (const evening of ["2027-01-07T23:00:00Z", "2027-01-08T00:00:00Z", "2027-01-10T23:00:00Z", "2027-01-11T00:00:00Z"]) await hourly(evening);
    expect(pushed).toEqual(["https://web.push.apple.com/phone", "https://web.push.apple.com/phone"]);
  }, 30_000);

  test("are off without a key", async () => {
    const { request, hourly } = start(await access.token());
    expect(await (await request("/api/notifications")).json()).toEqual({ key: null });
    expect((await request("/api/notifications/devices", { method: "POST", headers: json, body: device })).status).toBe(400);
    expect(await hourly("2027-01-07T23:00:00Z")).toMatchObject({ outcome: "ok" });
  }, 30_000);
});

test("sends the web app for every page, and never in place of the API", async () => {
  const { request } = start(await access.token());
  for (const path of ["/", "/history", "/roadmap"]) {
    const page = await request(path, { headers: { "Sec-Fetch-Mode": "navigate" } });
    expect([page.status, page.headers.get("X-Frame-Options"), await page.text()]).toEqual([200, "DENY", expect.stringContaining("<title>One Thing</title>")]);
  }
  const manifest = await request("/manifest.webmanifest");
  expect(await manifest.json()).toMatchObject({ start_url: "/", display: "standalone" });
  for (const path of ["/api", "/api/anything"]) {
    const unknown = await request(path, { headers: { "Sec-Fetch-Mode": "navigate" } });
    expect([unknown.status, ErrorView.parse(await unknown.json()).error]).toEqual([404, "not_found"]);
  }
}, 30_000);

test("refuses to run with a setting missing, and doesn't say which", async () => {
  const response = await start(await access.token(), { OWNER_EMAIL: "" }).request("/api/this-week");
  expect([response.status, await response.json()]).toEqual([500, { error: "server_error" }]);
}, 30_000);
