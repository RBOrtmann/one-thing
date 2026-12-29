import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CompletionIdText, FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, systemRandom, TimeZoneText, WebLinkText } from "@one-thing/adapters";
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
const call = async (name: string): Promise<unknown> => {
  const { result } = ToolAnswer.parse(await ask("tools/call", { name, arguments: {} }));
  expect(result.isError).toBeUndefined();
  return JSON.parse(result.content[0].text);
};
const thisWeek = () => call("get_this_week");
const upload = async (name: string) => {
  const stored = await api.request(`/uploads?name=${encodeURIComponent(name)}`, {
    method: "POST", headers: { "Content-Type": "application/octet-stream", "Content-Length": "9" }, body: "ID3 sound",
  });
  return z.object({ file: z.string() }).parse(await stored.json()).file;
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

test("has three tools, which only read", async () => {
  const reads = { inputSchema: { type: "object", additionalProperties: false }, annotations: { readOnlyHint: true, destructiveHint: false } };
  expect(await ask("tools/list")).toMatchObject({
    result: { tools: [{ name: "get_this_week", ...reads }, { name: "get_history", ...reads }, { name: "get_roadmap", ...reads }] },
  });
  for (const name of ["complete_objective", "swap_objective", "add_objective", "get_file", "toString"]) {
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
    const file = await upload("Mix.mp3");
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

describe("get_history", () => {
  test("lists past weeks newest first, with what was completed and the names of its proof", async () => {
    await send("/tracks", { title: "Night Drive", kind: "original", from: "mix" });
    const { objectives } = await repository.read(owner);
    const mix = objectives.find((each) => each.trackStep === "mix" && each.trackId !== null);
    clock.set("2027-01-06T02:00:00Z"); // still January 5 here
    const file = await upload("Night Drive mix 1.mp3");
    expect((await send("/completions", { objectiveId: mix?.id, note: "A private thought", proofs: [{ type: "upload", file, waveform: null }] })).status).toBe(200);
    const first = {
      monday: "2027-01-04", sunday: "2027-01-10", status: "won",
      completed: [{
        title: mix?.title, kind: "ableton", on: "2027-01-05", wonTheWeek: true, track: { title: "Night Drive", step: "mix" },
        proof: [{ type: "audio", name: "Night Drive mix 1.mp3" }],
      }],
    };
    expect(await call("get_history")).toEqual({ weeks: [first], olderWeeks: 0 });
    clock.set("2027-01-19T15:00:00Z");
    const history = await call("get_history");
    expect(history).toEqual({ weeks: [{ monday: "2027-01-11", sunday: "2027-01-17", status: "missed", completed: [] }, first], olderWeeks: 0 });
    for (const secret of ["private thought", file, mix?.id ?? "?", "ownerId"]) expect(JSON.stringify(history)).not.toContain(secret);
  });

  test("names only the completion that won, not what was finished after it", async () => {
    await call("get_this_week");
    const { objectives } = await repository.read(owner);
    const idea = objectives.find((each) => each.progress === "repeatable" && each.acceptedProofs.includes("audio"));
    for (const name of ["First.mp3", "Second.mp3"]) {
      const proofs = [{ type: "upload", file: await upload(name), waveform: null }];
      expect((await send("/completions", { objectiveId: idea?.id, note: "", proofs })).status).toBe(200);
      clock.set("2027-01-06T15:00:00Z");
    }
    expect(await call("get_history")).toMatchObject({
      weeks: [{ status: "won", completed: [{ on: "2027-01-06", wonTheWeek: false, proof: [{ name: "Second.mp3" }] }, { on: "2027-01-05", wonTheWeek: true, proof: [{ name: "First.mp3" }] }] }],
    });
  });

  test("says that a link was the proof, but not where it leads, and what didn't win", async () => {
    await call("get_this_week");
    const { version, weeks, objectives } = await repository.read(owner);
    const [idea, name] = objectives;
    const [week] = weeks;
    if (idea === undefined || name === undefined || week === undefined) throw new Error("expected a week and two objectives");
    const completion = {
      id: CompletionIdText.parse("c1"), ownerId: owner, weekId: week.id, objectiveId: name.id, title: "Claimed the name", kind: "release_setup", countsAsAbleton: false,
      completedAt: clock.now(), note: null, proofs: [{ type: "link", url: WebLinkText.parse("https://example.com/me") }, { type: "note", text: "Hidden words" }],
    } as const;
    await repository.save(owner, version, { completion });
    const history = await call("get_history");
    expect(history).toMatchObject({ weeks: [{ status: "open", completed: [{ title: "Claimed the name", wonTheWeek: false, track: null, proof: [{ type: "link" }, { type: "note" }] }] }] });
    for (const secret of ["example.com", "Hidden words"]) expect(JSON.stringify(history)).not.toContain(secret);
  });

  test("stops at a year of weeks, and counts the rest", async () => {
    await call("get_this_week");
    clock.set("2028-02-01T15:00:00Z"); // 56 weeks later
    const { weeks, olderWeeks } = z.object({ weeks: z.array(z.object({ monday: z.string() })), olderWeeks: z.number() }).parse(await call("get_history"));
    expect([weeks.length, weeks[0]?.monday, olderWeeks]).toEqual([52, "2028-01-24", 4]);
  });
});

describe("get_roadmap", () => {
  const Roadmap = z.object({
    stages: z.array(z.object({
      title: z.string(), status: z.string(),
      objectives: z.array(z.strictObject({ title: z.string(), kind: z.string(), size: z.string(), optional: z.boolean(), done: z.boolean(), waitsFor: z.array(z.string()) })),
    })),
    anyWeek: z.array(z.strictObject({ title: z.string(), kind: z.string(), size: z.string() })),
  });

  test("shows the stages in order, what is done and what has to wait", async () => {
    const before = await repository.read(owner);
    const stage = before.milestones[0];
    const waiting = before.objectives.find((each) => each.milestoneId === stage?.id && each.prerequisites.length > 0);
    const first = before.objectives.find((each) => each.id === waiting?.prerequisites[0]);
    if (waiting === undefined || first === undefined) throw new Error("expected a step that waits");
    const find = async (title: string) => {
      const { stages } = Roadmap.parse(await call("get_roadmap"));
      return stages.flatMap((each) => each.objectives).find((each) => each.title === title);
    };
    const { stages, anyWeek } = Roadmap.parse(await call("get_roadmap"));
    expect(stages.map((each) => each.title)).toEqual(before.milestones.map((each) => each.title));
    expect(stages.map((each) => each.status).slice(0, 2)).toEqual(["current", "later"]);
    expect(anyWeek.map((each) => each.title)).toEqual(before.objectives.filter((each) => each.progress === "repeatable").map((each) => each.title));
    expect(await find(waiting.title)).toEqual({
      title: waiting.title, kind: waiting.kind, size: waiting.size, optional: waiting.optional, done: false, waitsFor: expect.arrayContaining([first.title]) as unknown,
    });
    await repository.save(owner, before.version, { objectives: [{ ...first, progress: "done" }] });
    expect(await find(first.title)).toMatchObject({ done: true, waitsFor: [] });
    expect((await find(waiting.title))?.waitsFor).not.toContain(first.title);
  });

  test("leaves out what I took off, the notes on a stage and every ID", async () => {
    const { version, objectives, milestones } = await repository.read(owner);
    const [gone] = objectives;
    const [stage] = milestones;
    if (gone === undefined || stage === undefined) throw new Error("expected a roadmap");
    await repository.save(owner, version, { removed: [{ ...gone, title: "Taken off" }] });
    vi.spyOn(repository, "read").mockResolvedValue({ ...(await repository.read(owner)), milestones: [{ ...stage, note: "A private thought" }] });
    const text = JSON.stringify(await call("get_roadmap"));
    for (const secret of ["Taken off", "A private thought", "ownerId", "milestoneId", "position"]) expect(text).not.toContain(secret);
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
