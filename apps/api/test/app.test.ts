import { tmpdir } from "node:os";
import { FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { beforeEach, describe, expect, test } from "vitest";
import { createApi } from "../src/app.ts";
import { ErrorView, RoadmapView, SwapOptionsView, ThisWeekView } from "../src/contract.ts";
import { createLocalApp } from "../src/local.ts";

const owner = OwnerIdText.parse("me");
const repository = new SqliteRepository(":memory:");
const deps = {
  repository,
  storage: new LocalProofStorage(tmpdir()), // these tests store no files
  listArchive,
  ids: randomIds,
  clock: new FakeClock("2027-01-05T15:00:00Z"),
  timeZone: TimeZoneText.parse("America/New_York"),
};
const api = createApi(deps, () => Promise.resolve(owner));
const send = (method: string, body: unknown, type = "application/json") => ({
  method,
  headers: { "Content-Type": type },
  body: JSON.stringify(body),
});
const refusal = async (response: Response) => [response.status, ErrorView.parse(await response.json()).error];

beforeEach(async () => {
  await repository.addRoadmap(owner, seedRoadmap(owner));
});

test("answers with this week, without internal details", async () => {
  const response = await api.request("/this-week");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  const body: unknown = await response.json();
  expect(ThisWeekView.strict().parse(body)).toMatchObject({ id: "2027-W01", status: "open", monday: "2027-01-04" });
  expect(JSON.stringify(body)).not.toContain("ownerId");
});

test("swaps an item for one of the options it offered", async () => {
  await api.request("/this-week");
  const options = SwapOptionsView.parse(await (await api.request("/menu/check-spotify-names/options")).json()).objectives;
  expect(options.map((each) => each.id)).toContain("search-name");
  const swapped = await api.request("/menu/swap", send("POST", { replaced: "check-spotify-names", replacement: "search-name" }));
  expect(swapped.status).toBe(200);
  const menu = ThisWeekView.parse(await (await api.request("/this-week")).json()).menu.map((each) => each.id);
  expect(menu).toContain("search-name");
  expect(menu).not.toContain("check-spotify-names");
});

test("renames an objective", async () => {
  const response = await api.request("/objectives/new-idea", send("PATCH", { title: "Start a 16-bar idea" }));
  expect(response.status).toBe(200);
  expect(JSON.stringify(await (await api.request("/this-week")).json())).toContain("Start a 16-bar idea");
});

test("starts, renames and sets aside a track", async () => {
  const tracks = async () => ThisWeekView.parse(await (await api.request("/this-week")).json()).tracks;
  const started = await api.request("/tracks", send("POST", { title: "Loop 3", kind: "original", from: "mix" }));
  expect(started.status).toBe(200);
  const [track] = await tracks();
  expect(track).toMatchObject({ title: "Loop 3", isCurrent: true, steps: [{ step: "arrange", done: true }, { step: "mix", done: false }, {}, {}] });
  expect((await api.request(`/tracks/${track?.id ?? ""}`, send("PATCH", { title: "Night Drive" }))).status).toBe(200);
  expect((await api.request("/tracks/current", send("PUT", { id: null }))).status).toBe(200);
  expect(await tracks()).toMatchObject([{ title: "Night Drive", isCurrent: false }]);
  expect((await api.request("/tracks/current", send("PUT", { id: track?.id }))).status).toBe(200);
  expect(await tracks()).toMatchObject([{ isCurrent: true }]);
});

describe("refuses", () => {
  test("anyone it doesn't know, on every route", async () => {
    const closed = createApi(deps, () => Promise.resolve(null));
    for (const path of ["/this-week", "/menu/new-idea/options", "/nowhere"]) {
      expect(await refusal(await closed.request(path))).toEqual([401, "signed_out"]);
    }
    expect(await refusal(await closed.request("/objectives/new-idea", send("PATCH", { title: "Mine" })))).toEqual([401, "signed_out"]);
  });

  test.each([
    ["a missing field", send("POST", { replaced: "new-idea" })],
    ["an invalid ID", send("POST", { replaced: "../x", replacement: "mix-pass" })],
    ["the wrong type", send("POST", { replaced: 1, replacement: 2 })],
    ["text that isn't JSON", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" }],
    ["a body another website could send", send("POST", { replaced: "new-idea", replacement: "mix-pass" }, "text/plain")],
  ])("%s", async (_name, request) => {
    expect(await refusal(await api.request("/menu/swap", request))).toEqual([400, "invalid_request"]);
  });

  test("a track it can't use", async () => {
    const begin = (body: unknown) => api.request("/tracks", send("POST", body));
    expect(await refusal(await begin({ title: " ", kind: "original", from: "mix" }))).toEqual([400, "title_required"]);
    expect(await refusal(await begin({ title: "A", kind: "cover", from: "mix" }))).toEqual([400, "invalid_request"]);
    expect(await refusal(await begin({ title: "A", kind: "remix", from: "sleep" }))).toEqual([400, "invalid_request"]);
    expect(await refusal(await api.request("/tracks/current", send("PUT", { id: "nope" })))).toEqual([404, "track_unknown"]);
    expect(await refusal(await api.request("/tracks/current", send("PUT", {})))).toEqual([400, "invalid_request"]);
    expect(await refusal(await api.request("/tracks/nope", send("PATCH", { title: "A" })))).toEqual([404, "track_unknown"]);
  });

  test("a swap that breaks the menu rules", async () => {
    await api.request("/this-week");
    const swap = send("POST", { replaced: "bounce-old-project", replacement: "mix-pass" });
    expect(await refusal(await api.request("/menu/swap", swap))).toEqual([409, "breaks_menu_rules"]);
  });

  test("an empty title and an unknown objective", async () => {
    expect(await refusal(await api.request("/objectives/new-idea", send("PATCH", { title: " " })))).toEqual([400, "title_required"]);
    expect(await refusal(await api.request("/objectives/nope", send("PATCH", { title: "A" })))).toEqual([404, "objective_unknown"]);
  });
});

test("the local app answers only to this computer's own names", async () => {
  const app = await createLocalApp(deps);
  expect((await app.request("http://localhost:8787/api/this-week")).status).toBe(200);
  expect((await app.request("http://evil.example:8787/api/this-week")).status).toBe(404);
});

test("sends the roadmap, with what each step waits for", async () => {
  const { stages, anyWeek } = RoadmapView.parse(await (await api.request("/roadmap")).json());
  expect(stages.map((each) => each.status)).toEqual(["current", "later", "later", "later", "later"]);
  expect(stages[0]?.steps).toMatchObject([
    { objective: { id: "short-original" }, isDone: false, waitsFor: [] },
    { objective: { id: "publish-short-original" }, isDone: false, waitsFor: [expect.any(String)] },
  ]);
  expect(stages[1]?.steps.filter((each) => each.isDone)).toHaveLength(3);
  expect(stages[1]?.steps.filter((each) => each.isOptional).map((each) => each.objective.id)).toEqual(["shortlist-designers"]);
  expect(anyWeek).toHaveLength(10);
});
