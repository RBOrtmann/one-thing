import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { createApi } from "../src/app.ts";
import { createConnector } from "../src/connector.ts";

const owner = OwnerIdText.parse("me");
const folder = mkdtempSync(join(tmpdir(), "one-thing-connector-"));
afterAll(() => {
  rmSync(folder, { recursive: true });
});
let who: typeof owner | null;
let clock: FakeClock;
let api: ReturnType<typeof createApi>;
let connector: ReturnType<typeof createConnector>;
let repository: SqliteRepository;

beforeEach(async () => {
  who = owner;
  clock = new FakeClock("2027-01-05T15:00:00Z");
  repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  const deps = {
    repository, clock, listArchive, ids: randomIds, random: systemRandom,
    storage: new LocalProofStorage(folder),
    timeZone: TimeZoneText.parse("America/New_York"),
  };
  api = createApi(deps, () => Promise.resolve(who));
  connector = createConnector(deps, () => Promise.resolve(who));
});

const post = (body: unknown, headers: Record<string, string> = {}) =>
  connector.request("/", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const ask = async (method: string, params?: unknown): Promise<unknown> => {
  const response = await post({ jsonrpc: "2.0", id: 7, method, params }, { "MCP-Protocol-Version": "2025-11-25" });
  expect(response.status).toBe(200);
  return response.json();
};
const send = (path: string, body: unknown) =>
  api.request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const ToolAnswer = z.object({ result: z.object({ content: z.tuple([z.object({ type: z.literal("text"), text: z.string() })]), isError: z.boolean().optional() }) });
const thisWeek = async (): Promise<unknown> => {
  const { result } = ToolAnswer.parse(await ask("tools/call", { name: "get_this_week", arguments: {} }));
  expect(result.isError).toBeUndefined();
  return JSON.parse(result.content[0].text);
};

describe("the handshake", () => {
  test("agrees on the version Claude asks for, or offers the newest one it knows", async () => {
    const hello = (protocolVersion: string) => ask("initialize", { protocolVersion, capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(await hello("2025-06-18")).toMatchObject({ jsonrpc: "2.0", id: 7, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "one-thing" } } });
    expect(await hello("2024-11-05")).toMatchObject({ result: { protocolVersion: "2025-11-25" } });
    const ready = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect([ready.status, await ready.text()]).toEqual([202, ""]);
    expect(await ask("ping")).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
  });

  test("turns down the newer protocol without a handshake, so Claude falls back to this one", async () => {
    const response = await post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { "MCP-Protocol-Version": "2026-07-28" });
    expect([response.status, await response.json()]).toMatchObject([400, { error: { code: -32600 } }]);
  });
});

test("has one tool, which only reads", async () => {
  expect(await ask("tools/list")).toMatchObject({
    result: { tools: [{ name: "get_this_week", inputSchema: { type: "object", additionalProperties: false }, annotations: { readOnlyHint: true } }] },
  });
  for (const name of ["complete_objective", "get_file", "toString"]) {
    expect(await ask("tools/call", { name, arguments: {} })).toMatchObject({ error: { code: -32602 } });
  }
});

describe("get_this_week", () => {
  test("says what the week offers, how long is left and what is being finished", async () => {
    await send("/tracks", { title: "Night Drive", kind: "original", from: "mix" });
    expect(await thisWeek()).toMatchObject({
      monday: "2027-01-04", sunday: "2027-01-10", status: "open", daysLeft: 6,
      ableton: { month: "2027-01", required: 2, won: 0, mode: "mixed" },
      menu: expect.arrayContaining([
        { title: "Mix “Night Drive”, and compare it with two reference tracks", kind: "ableton", size: "normal", acceptedProofs: ["audio"], completed: false },
      ]) as unknown,
      currentTrack: { title: "Night Drive", steps: [{ step: "arrange", done: true }, { step: "mix", done: false }, { step: "master", done: false }, { step: "publish", done: false }] },
      releases: { last: null, onSoundCloudThisMonth: false },
    });
  });

  test("names the track I'm finishing, not one I set aside, and counts an Ableton win", async () => {
    await send("/tracks", { title: "Old Bootleg", kind: "remix", from: "mix" });
    await send("/tracks", { title: "Night Drive", kind: "original", from: "mix" });
    expect(await thisWeek()).toMatchObject({ currentTrack: { title: "Night Drive" } });
    const stored = await api.request("/uploads?name=Mix.mp3", {
      method: "POST", headers: { "Content-Type": "application/octet-stream", "Content-Length": "9" }, body: "ID3 sound",
    });
    const { file } = z.object({ file: z.string() }).parse(await stored.json());
    const { objectives, tracks } = await repository.read(owner);
    const mix = objectives.find((each) => each.trackStep === "mix" && each.trackId === tracks.find((track) => track.title === "Night Drive")?.id);
    const done = await send("/completions", { objectiveId: mix?.id, note: "", proofs: [{ type: "upload", file, waveform: null }] });
    expect(done.status).toBe(200);
    expect(await thisWeek()).toMatchObject({
      status: "won", ableton: { won: 1 }, menu: expect.arrayContaining([expect.objectContaining({ title: mix?.title, completed: true })]) as unknown,
    });
    await api.request("/tracks/current", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: null }) });
    expect(await thisWeek()).toMatchObject({ currentTrack: null });
  });

  test("lists setup tasks apart in a week that only Ableton can win", async () => {
    clock.set("2027-01-19T15:00:00Z");
    expect(await thisWeek()).toMatchObject({
      ableton: { won: 0, mode: "ableton_only" },
      canBeDoneWithoutWinning: expect.arrayContaining([expect.objectContaining({ title: expect.any(String) as unknown, size: "normal" })]) as unknown,
    });
  });

  test("shows a win and a release, without the link, the note or any IDs", async () => {
    await send("/tracks", { title: "Night Drive", kind: "original", from: "publish" });
    const { objectives } = await repository.read(owner);
    const publish = objectives.find((each) => each.trackStep === "publish" && each.trackId !== null);
    const done = await send("/completions", {
      objectiveId: publish?.id, note: "A private thought", proofs: [{ type: "link", url: "https://soundcloud.com/someone/night-drive" }],
    });
    expect(done.status).toBe(200);
    const week = await thisWeek();
    expect(week).toMatchObject({ status: "won", currentTrack: null, releases: { last: { title: "Night Drive", on: "2027-01-05" }, onSoundCloudThisMonth: true } });
    const text = JSON.stringify(week);
    for (const secret of ["http", "private thought", "ownerId", publish?.id ?? "?"]) expect(text).not.toContain(secret);
  });

  test("refuses arguments it doesn't know", async () => {
    expect(await ask("tools/call", { name: "get_this_week", arguments: { week: "2026-W01" } })).toMatchObject({ error: { code: -32602 } });
    expect(await ask("tools/call", { name: "get_this_week" })).toHaveProperty("result");
    expect(await ask("tools/call")).toMatchObject({ error: { code: -32602 } });
  });

  test("tells Claude when there is no week to read", async () => {
    vi.spyOn(repository, "read").mockResolvedValue({ ...(await repository.read(owner)), objectives: [] });
    const { result } = ToolAnswer.parse(await ask("tools/call", { name: "get_this_week" }));
    expect(result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining("not_enough_objectives") as unknown }] });
  });
});

describe("refuses", () => {
  const list = { jsonrpc: "2.0", id: 1, method: "tools/list" };

  test("anyone signed out", async () => {
    who = null;
    expect((await post(list)).status).toBe(401);
    expect((await connector.request("/")).status).toBe(401);
  });

  test("other websites", async () => {
    expect((await post(list, { Origin: "https://example.com" })).status).toBe(403);
    expect((await post(list, { Origin: "https://claude.ai" })).status).toBe(200);
  });

  test("anything that isn't one message, and methods it doesn't have", async () => {
    for (const body of [[list], { method: "tools/list" }, { ...list, id: null }, "tools/list"]) expect((await post(body)).status).toBe(400);
    expect((await post(list, { "Content-Type": "text/plain" })).status).toBe(400);
    expect(await ask("resources/list")).toMatchObject({ error: { code: -32601 } });
    for (const method of ["GET", "DELETE"]) expect((await connector.request("/", { method })).status).toBe(405);
  });

  test("to say what went wrong inside", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(repository, "read").mockRejectedValue(new Error("secret detail"));
    const response = await post({ ...list, method: "tools/call", params: { name: "get_this_week" } });
    expect([response.status, await response.text()]).toEqual([500, expect.not.stringContaining("secret")]);
  });
});
