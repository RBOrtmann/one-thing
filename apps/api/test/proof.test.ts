import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { createApi } from "../src/app.ts";
import { ErrorView, FileView, HistoryView } from "../src/contract.ts";

const owner = OwnerIdText.parse("me");
const stranger = OwnerIdText.parse("someone-else");
const folder = mkdtempSync(join(tmpdir(), "one-thing-api-"));
const sound = "ID3 0123456789";
let who: typeof owner | null;
let api: ReturnType<typeof createApi>;
let withoutPicker: typeof api;

beforeEach(async () => {
  who = owner;
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  await repository.addRoadmap(stranger, seedRoadmap(stranger));
  const deps = {
    repository, listArchive, ids: randomIds, random: systemRandom,
    storage: new LocalProofStorage(folder),
    clock: new FakeClock("2027-01-05T15:00:00Z"),
    timeZone: TimeZoneText.parse("America/New_York"),
  };
  withoutPicker = createApi(deps, () => Promise.resolve(who));
  api = createApi(deps, () => Promise.resolve(who), {
    appKey: "app-key",
    pickedFiles: {
      open: (link) => Promise.resolve(link === "expired" ? null : { size: sound.length, content: new Blob([sound]).stream() }),
    },
  });
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const upload = (name: string, body: string | Buffer<ArrayBuffer>, headers: Record<string, string> = {}) =>
  api.request(`/uploads?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", "Content-Length": String(Buffer.byteLength(body)), ...headers },
    body,
  });
const uploaded = async (name: string, body: string | Buffer<ArrayBuffer> = sound) => FileView.parse(await (await upload(name, body)).json());
const complete = (body: unknown) =>
  api.request("/completions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const refusal = async (response: Response) => [response.status, ErrorView.parse(await response.json()).error];

test("uploads, completes, and shows it in the history", async () => {
  const mp3 = await uploaded("Nächte & Tage.mp3");
  const response = await complete({
    objectiveId: "new-idea", note: "", proofs: [{ type: "upload", file: mp3.file, waveform: null }],
  });
  expect(await response.json()).toEqual({ week: "2027-W01", wonWeek: true });
  const history = HistoryView.parse(await (await api.request("/history")).json());
  expect(history.weeks).toMatchObject([
    { id: "2027-W01", status: "won", completions: [{ objectiveId: "new-idea", title: "Start a new 8-bar idea", note: null, proofs: [mp3] }] },
  ]);
});

test("lists the contents of an uploaded ZIP, and sends it as a download", async () => {
  const zip = readFileSync(join(import.meta.dirname, "../../../packages/adapters/test/fixtures/sound-design-session.zip"));
  const stored = await uploaded("session.zip", zip);
  const response = await api.request(`/files/${stored.file}`);
  expect((await response.arrayBuffer()).byteLength).toBe(zip.length);
  const { headers } = response;
  expect(headers.get("Content-Disposition")).toBe("attachment; filename*=UTF-8''session.zip");
  expect(headers.get("Content-Type")).toBe("application/zip");
  expect(stored).toMatchObject({
    type: "archive", entries: ["Racks/Warm bass.adg", "Racks/Höhen.adv", "Samples/Kick 01.wav"],
  });
});

describe("picking from Dropbox", () => {
  const pick = (body: unknown, app = api) =>
    app.request("/uploads/picked", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  test("keeps a copy, which can be proof like any upload", async () => {
    const file = FileView.parse(await (await pick({ name: "Loop.mp3", link: "fresh" })).json());
    expect(file).toMatchObject({ type: "audio", name: "Loop.mp3", size: sound.length });
    const done = await complete({ objectiveId: "new-idea", note: "", proofs: [{ type: "upload", file: file.file, waveform: null }] });
    expect(done.status).toBe(200);
    expect(await (await api.request(`/files/${file.file}`)).text()).toBe(sound);
  });

  test("says when a link has expired, and refuses anything else", async () => {
    expect(await refusal(await pick({ name: "Loop.mp3", link: "expired" }))).toEqual([400, "picked_link_expired"]);
    expect(await refusal(await pick({ name: "Loop.mp3" }))).toEqual([400, "invalid_request"]);
  });

  test("tells the web app whether files can be picked", async () => {
    expect(await (await api.request("/picker")).json()).toEqual({ appKey: "app-key" });
    expect(await (await withoutPicker.request("/picker")).json()).toEqual({ appKey: null });
    expect(await refusal(await pick({ name: "Loop.mp3", link: "fresh" }, withoutPicker))).toEqual([400, "invalid_request"]);
    who = null;
    expect(await refusal(await pick({ name: "Loop.mp3", link: "fresh" }))).toEqual([401, "signed_out"]);
  });
});

describe("downloading", () => {
  test("sends the whole file with safe headers", async () => {
    const { file } = await uploaded("Nächte.mp3");
    const response = await api.request(`/files/${file}`);
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "accept-ranges": "bytes",
      "content-disposition": "inline; filename*=UTF-8''N%C3%A4chte.mp3",
      "content-length": "14",
      "content-type": "audio/mpeg",
      "x-content-type-options": "nosniff",
    });
    expect(await response.text()).toBe(sound);
  });

  test("sends the part that was asked for", async () => {
    const { file } = await uploaded("a.mp3");
    const response = await api.request(`/files/${file}`, { headers: { Range: "bytes=4-7" } });
    expect([response.status, response.headers.get("Content-Range"), response.headers.get("Content-Length")]).toEqual([
      206, "bytes 4-7/14", "4",
    ]);
    expect(await response.text()).toBe("0123");
    const beyond = await api.request(`/files/${file}`, { headers: { Range: "bytes=14-" } });
    expect([beyond.status, beyond.headers.get("Content-Range")]).toEqual([416, "bytes */14"]);
  });

  test("refuses unknown files, other people's files, and anyone signed out", async () => {
    const { file } = await uploaded("a.mp3");
    for (const path of ["nope", "..%2F..%2Fpackage.json"]) {
      expect(await refusal(await api.request(`/files/${path}`))).toEqual([404, "not_found"]);
    }
    who = stranger;
    expect(await refusal(await api.request(`/files/${file}`))).toEqual([404, "not_found"]);
    who = null;
    expect(await refusal(await api.request(`/files/${file}`))).toEqual([401, "signed_out"]);
    expect(await refusal(await upload("a.mp3", sound))).toEqual([401, "signed_out"]);
  });
});

describe("refuses", () => {
  test("an oversized file before reading it", async () => {
    expect(await refusal(await upload("a.mp3", sound, { "Content-Length": "90000001" }))).toEqual([413, "file_too_large"]);
  });

  test("the wrong kind of file", async () => {
    expect(await refusal(await upload("song.als", sound))).toEqual([400, "file_type_not_accepted"]);
  });

  test("an upload another website could send, or one without a name or size", async () => {
    expect(await refusal(await upload("a.mp3", sound, { "Content-Type": "text/plain" }))).toEqual([400, "invalid_request"]);
    const nameless = { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: sound };
    expect(await refusal(await api.request("/uploads", nameless))).toEqual([400, "invalid_request"]);
    expect(await refusal(await api.request("/uploads?name=a.mp3", nameless))).toEqual([400, "invalid_request"]);
  });

  test("a completion without proof, or with a shape it doesn't know", async () => {
    expect(await refusal(await complete({ objectiveId: "new-idea", note: "", proofs: [] }))).toEqual([400, "proof_required"]);
    expect(await refusal(await complete({ objectiveId: "new-idea" }))).toEqual([400, "invalid_request"]);
    const unknown = { objectiveId: "new-idea", note: "", proofs: [{ type: "promise" }] };
    expect(await refusal(await complete(unknown))).toEqual([400, "invalid_request"]);
  });
});
