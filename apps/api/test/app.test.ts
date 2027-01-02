import { tmpdir } from "node:os";
import { FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { beforeEach, describe, expect, test } from "vitest";
import { createApi } from "../src/app.ts";
import { ErrorView, RoadmapView, SpinnersView, SwapOptionsView, ThisWeekView } from "../src/contract.ts";
import { createLocalApp } from "../src/local.ts";

const owner = OwnerIdText.parse("me");
const repository = new SqliteRepository(":memory:");
const deps = {
  repository,
  storage: new LocalProofStorage(tmpdir()), // these tests store no files
  listArchive,
  ids: randomIds,
  random: systemRandom,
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
  const { menu } = ThisWeekView.parse(await (await api.request("/this-week")).json());
  expect(menu.filter((each) => each.track !== null)).toMatchObject([{ track: track?.id, step: "mix" }]);
  expect((await api.request(`/tracks/${track?.id ?? ""}`, send("PATCH", { title: "Night Drive" }))).status).toBe(200);
  expect((await api.request("/tracks/current", send("PUT", { id: null }))).status).toBe(200);
  expect(await tracks()).toMatchObject([{ title: "Night Drive", isCurrent: false }]);
  expect((await api.request("/tracks/current", send("PUT", { id: track?.id }))).status).toBe(200);
  expect(await tracks()).toMatchObject([{ isCurrent: true }]);
});

test("rests a track, then lets it rest longer, picks it up and lets it go", async () => {
  const look = async () => ThisWeekView.parse(await (await api.request("/this-week")).json());
  await api.request("/tracks", send("POST", { title: "Slow Tide", kind: "original", from: "mix" }));
  const track = (await look()).tracks.find((each) => each.title === "Slow Tide")?.id;
  const rest = async () => (await look()).rests[0]?.id ?? "";
  const setDown = send("POST", { song: { type: "track", track }, weeks: 1, note: "Softer drums" });
  expect((await api.request("/rests", setDown)).status).toBe(200);
  expect((await look()).rests).toMatchObject([{
    title: "Slow Tide", isTrack: true, isReady: false, backOn: "2027-01-12", rested: 0, days: 7, note: "Softer drums", sounds: [], objective: { step: "mix" },
  }]);
  expect(await refusal(await api.request("/rests", setDown))).toEqual([409, "already_resting"]);
  expect((await api.request(`/rests/${await rest()}`, send("PUT", { weeks: 2, note: "" }))).status).toBe(200);
  expect((await look()).rests).toMatchObject([{ backOn: "2027-01-19", note: null }]);
  expect((await api.request(`/rests/${await rest()}/picked-up`, send("POST", { start: null }))).status).toBe(200);
  expect((await look()).rests).toEqual([]);
  await api.request("/rests", setDown);
  expect((await api.request(`/rests/${await rest()}`, { method: "DELETE" })).status).toBe(200);
  expect((await look()).rests).toEqual([]);
});

test("signs up only real browsers for notifications, and only with a key", async () => {
  const withKey = createApi(deps, () => Promise.resolve(owner), { pushKey: "public" });
  const keys = { p256dh: `B${"a".repeat(86)}`, auth: "a".repeat(22) };
  const device = (endpoint: string) => send("POST", { endpoint, keys });
  const apple = "https://web.push.apple.com/abc";
  expect(await (await withKey.request("/notifications")).json()).toEqual({ key: "public" });
  expect((await withKey.request("/notifications/devices", device(apple))).status).toBe(200);
  expect((await repository.read(owner)).devices).toMatchObject([{ address: apple }]);
  expect(await refusal(await withKey.request("/notifications/devices", device("https://example.com/abc")))).toEqual([400, "invalid_request"]);
  expect(await refusal(await withKey.request("/notifications/devices", send("POST", { endpoint: apple, keys: { ...keys, auth: "x" } })))).toEqual([400, "invalid_request"]);
  expect(await refusal(await api.request("/notifications/devices", device(apple)))).toEqual([400, "invalid_request"]);
});

describe("refuses", () => {
  test("a rest it can't use", async () => {
    const rest = (body: unknown) => api.request("/rests", send("POST", body));
    expect(await refusal(await rest({ song: { type: "track", track: "nope" }, weeks: 1, note: "" }))).toEqual([404, "track_unknown"]);
    expect(await refusal(await rest({ song: { type: "track", track: "nope" }, weeks: 3, note: "" }))).toEqual([400, "invalid_request"]);
    expect(await refusal(await rest({ song: { type: "completion", completion: "nope", title: "A" }, weeks: 1, note: "" }))).toEqual([404, "completion_unknown"]);
    expect(await refusal(await api.request("/rests/nope", { method: "DELETE" }))).toEqual([404, "rest_unknown"]);
    expect(await refusal(await api.request("/rests/nope/picked-up", send("POST", { start: { kind: "cover", from: "mix" } })))).toEqual([400, "invalid_request"]);
  });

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

describe("editing the roadmap", () => {
  const roadmap = async () => RoadmapView.parse(await (await api.request("/roadmap")).json());
  const stickers = {
    title: "Readout stickers", size: "tiny", acceptedProofs: ["document", "note"],
    place: { type: "stage", milestoneId: "collect-earnings", kind: "release_setup", optional: true, prerequisites: ["join-pro"] },
  };
  const steps = async () => (await roadmap()).stages.find((each) => each.id === "collect-earnings")?.steps ?? [];

  test("adds, edits, moves, removes and puts back", async () => {
    expect((await api.request("/objectives", send("POST", stickers))).status).toBe(200);
    const added = (await steps()).at(-1);
    const id = added?.objective.id ?? "";
    expect(added).toMatchObject({ objective: { title: "Readout stickers", size: "tiny" }, isOptional: true, prerequisites: ["join-pro"] });

    expect((await api.request(`/objectives/${id}`, send("PUT", { ...stickers, title: "Readout posters" }))).status).toBe(200);
    const order = [id, ...(await steps()).map((each) => each.objective.id).filter((each) => each !== id)];
    expect((await api.request("/roadmap/order", send("PUT", { stage: "collect-earnings", objectives: order }))).status).toBe(200);
    expect((await steps())[0]?.objective).toMatchObject({ id, title: "Readout posters" });

    expect((await api.request(`/objectives/${id}/removed`, send("PUT", { removed: true }))).status).toBe(200);
    expect((await roadmap()).removed.map((each) => each.id)).toEqual([id]);
    expect((await api.request(`/objectives/${id}/removed`, send("PUT", { removed: false }))).status).toBe(200);
    expect((await steps())[0]?.objective.id).toBe(id);
  });

  test.each([
    ["no proof", "POST", "/objectives", { ...stickers, acceptedProofs: [] }, 400, "invalid_request"],
    ["an unknown kind of proof", "POST", "/objectives", { ...stickers, acceptedProofs: ["video"] }, 400, "invalid_request"],
    ["a place that isn't one", "PUT", "/objectives/join-pro", { ...stickers, place: { type: "someday" } }, 400, "invalid_request"],
    ["an unknown stage", "POST", "/objectives", { ...stickers, place: { ...stickers.place, milestoneId: "x" } }, 404, "stage_unknown"],
    ["waiting for itself", "PUT", "/objectives/join-pro", stickers, 400, "waits_in_circle"],
    ["editing what is done", "PUT", "/objectives/artist-name", stickers, 409, "objective_done"],
    ["an old order", "PUT", "/roadmap/order", { stage: "collect-earnings", objectives: ["join-pro"] }, 409, "changed_elsewhere"],
    ["removing without saying so", "PUT", "/objectives/join-pro/removed", {}, 400, "invalid_request"],
  ])("refuses %s", async (_, method, path, input, status, error) => {
    expect(await refusal(await api.request(path, send(method, input)))).toEqual([status, error]);
  });

  test("refuses a request that a form on another website could send", async () => {
    expect(await refusal(await api.request("/objectives", send("POST", stickers, "text/plain")))).toEqual([400, "invalid_request"]);
  });
});

describe("the spinners", () => {
  const lists = { ideas: ["Trap, 130-150", "House, 124", "Rap"], twists: ["No hi-hats", "Mono"] };
  const input = { ...lists, before: lists };
  const look = async (type: string) => {
    const { spinners } = SpinnersView.strict().parse(await (await api.request("/spinners")).json());
    return spinners.find((each) => each.type === type);
  };

  test("spins twice a day, from lists that come back as they were written", async () => {
    const before = await look("loop");
    expect((await api.request("/spinners/loop", send("PUT", { ...lists, before }))).status).toBe(200);
    expect(await look("loop")).toEqual({ type: "loop", ...lists, spin: null, today: "2027-01-05", left: 2 });
    expect((await api.request("/spins", send("POST", { type: "loop" }))).status).toBe(200);
    expect(await look("loop")).toMatchObject({ spin: { day: "2027-01-05" }, left: 1 });
    expect((await api.request("/spins", send("POST", { type: "loop" }))).status).toBe(200);
    expect(await refusal(await api.request("/spins", send("POST", { type: "loop" })))).toEqual([409, "no_spins_left"]);
    expect(await look("sound")).toMatchObject({ spin: null, left: 2 });
  });

  test("refuses lists that were based on older ones", async () => {
    expect(await refusal(await api.request("/spinners/loop", send("PUT", { ...input, twists: ["a", "b"], before: { ...lists, twists: ["c", "d"] } })))).toEqual([409, "changed_elsewhere"]);
  });

  test.each([
    ["an unknown spinner", "POST", "/spins", { type: "lunch" }, "invalid_request"],
    ["lists for an unknown spinner", "PUT", "/spinners/lunch", input, "invalid_request"],
    ["a list that isn't one", "PUT", "/spinners/loop", { ...input, ideas: "Trap" }, "invalid_request"],
    ["lists without the ones before", "PUT", "/spinners/loop", lists, "invalid_request"],
    ["a list that is too short", "PUT", "/spinners/loop", { ...input, twists: [] }, "list_too_short"],
    ["a tempo that can't be right", "PUT", "/spinners/loop", { ...input, ideas: ["Trap, 150-130", "Rap"] }, "invalid_tempo"],
  ])("refuse %s", async (_, method, path, sent, error) => {
    expect(await refusal(await api.request(path, send(method, sent)))).toEqual([400, error]);
  });
});
