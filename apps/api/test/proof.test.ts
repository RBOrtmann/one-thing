import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { createApi } from "../src/app.ts";
import { ErrorView, ExportView, FileView, HistoryView, ThisWeekView } from "../src/contract.ts";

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
    picker: {
      appKey: "app-key",
      pickedFiles: {
        open: (link) => Promise.resolve(link === "expired" ? null : { size: sound.length, content: new Blob([sound]).stream() }),
      },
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

test("rests a sketch with all of its sounds", async () => {
  const sounds = [await uploaded("Loop.mp3"), await uploaded("Bass.mp3")];
  await complete({ objectiveId: "new-idea", note: "Mine", proofs: sounds.map(({ file }) => ({ type: "upload", file, waveform: null })) });
  const look = async () => ThisWeekView.parse(await (await api.request("/this-week")).json());
  const finished = async () => (await look()).menu.find((each) => each.id === "new-idea")?.completion;
  expect((await finished())?.rest).toEqual({ type: "can_rest", track: null });
  const song = { type: "completion", completion: (await finished())?.id, title: "Rain loop" };
  const rested = await api.request("/rests", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ song, weeks: 2, note: "Lower bass" }),
  });
  expect(rested.status).toBe(200);
  expect((await finished())?.rest).toEqual({ type: "resting", backOn: "2027-01-19" });
  expect((await look()).rests).toMatchObject([{
    title: "Rain loop", isTrack: false, isReady: false, setDownOn: "2027-01-05", backOn: "2027-01-19", rested: 0, days: 14,
    note: "Lower bass", sounds, objective: { id: "new-idea", kind: "ableton", step: null },
  }]);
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

describe("exporting", () => {
  const unpacked = async (path: string) => {
    const response = await api.request(path);
    const target = mkdtempSync(join(folder, "export-"));
    writeFileSync(join(target, "all.tar"), new Uint8Array(await response.arrayBuffer()));
    execFileSync("tar", ["-xf", "all.tar", "--warning=no-timestamp"], { cwd: target });
    const data: unknown = JSON.parse(readFileSync(join(target, "data.json"), "utf8"));
    return { headers: response.headers, data, read: (name: string) => readFileSync(join(target, name), "utf8"), names: readdirSync(target) };
  };

  test("holds every record and every proof file, under its own name", async () => {
    const mp3 = await uploaded("Nächte.mp3");
    await uploaded("Never used.mp3");
    await complete({ objectiveId: "new-idea", note: "Rough.", proofs: [{ type: "upload", file: mp3.file, waveform: null }] });
    expect(ExportView.parse(await (await api.request("/export")).json())).toEqual({ parts: [{ files: 1, size: sound.length }] });

    const { headers, data, read, names } = await unpacked("/export/1");
    expect(headers.get("Content-Disposition")).toBe('attachment; filename="one-thing-2027-01-05.tar"');
    expect(read("proof/2027-W01/Nächte.mp3")).toBe(sound);
    expect(names.toSorted()).toEqual(["all.tar", "data.json", "proof"]);
    expect(data).toMatchObject({
      exportedAt: "2027-01-05T15:00:00.000Z",
      timeZone: "America/New_York",
      weeks: [{ id: "2027-W01", status: "won" }],
      completions: [{ objectiveId: "new-idea", note: "Rough.", proofs: [{ file: mp3.file }] }],
      files: [{ file: mp3.file, path: "proof/2027-W01/Nächte.mp3", size: sound.length, part: 1 }],
    });
    expect(JSON.stringify(data)).not.toContain("Never used");
  });

  test("goes on without a file that is gone, and says which", async () => {
    const [gone, kept] = [await uploaded("Gone.mp3"), await uploaded("Kept.mp3")];
    const proofs = [gone, kept].map(({ file }) => ({ type: "upload", file, waveform: null }));
    await complete({ objectiveId: "new-idea", note: "", proofs });
    rmSync(join(folder, gone.file));
    const { read } = await unpacked("/export/1");
    expect(read("missing.txt")).toBe("These files are gone from the storage:\nproof/2027-W01/Gone.mp3\n");
    expect(read("proof/2027-W01/Kept.mp3")).toBe(sound);
  });

  test("comes in parts once there are many files, each with the full list", async () => {
    const files = await Promise.all(Array.from({ length: 41 }, () => uploaded("Loop.mp3")));
    await complete({ objectiveId: "new-idea", note: "", proofs: files.map(({ file }) => ({ type: "upload", file, waveform: null })) });
    expect(ExportView.parse(await (await api.request("/export")).json()).parts.map((part) => part.files)).toEqual([40, 1]);
    const { headers, data, read } = await unpacked("/export/2");
    expect(headers.get("Content-Disposition")).toBe('attachment; filename="one-thing-2027-01-05-part-2-of-2.tar"');
    expect(read("proof/2027-W01/Loop (41).mp3")).toBe(sound);
    expect(data).toHaveProperty("files.length", 41);
    for (const part of ["0", "3", "1.5", "nope"]) {
      expect(await refusal(await api.request(`/export/${part}`))).toEqual([404, "not_found"]);
    }
  });

  test("never holds another person's data, and nothing for anyone signed out", async () => {
    const { file } = await uploaded("a.mp3");
    await complete({ objectiveId: "new-idea", note: "", proofs: [{ type: "upload", file, waveform: null }] });
    who = stranger;
    expect((await unpacked("/export/1")).data).toMatchObject({ completions: [], files: [] });
    who = null;
    for (const path of ["/export", "/export/1"]) expect(await refusal(await api.request(path))).toEqual([401, "signed_out"]);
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
