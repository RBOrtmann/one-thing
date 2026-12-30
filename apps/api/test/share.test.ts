import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { afterAll, beforeEach, expect, test } from "vitest";
import { createApi } from "../src/app.ts";
import { ErrorView, FileView, HistoryView, SharedView, ShareView, ThisWeekView } from "../src/contract.ts";
import { createShares } from "../src/share.ts";

const owner = OwnerIdText.parse("me");
const folder = mkdtempSync(join(tmpdir(), "one-thing-share-"));
let api: ReturnType<typeof createApi>;
let friend: ReturnType<typeof createShares>;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  const deps = {
    repository, listArchive, ids: randomIds, random: systemRandom, storage: new LocalProofStorage(folder),
    clock: new FakeClock("2027-01-05T15:00:00Z"), timeZone: TimeZoneText.parse("America/New_York"),
  };
  api = createApi(deps, () => Promise.resolve(owner));
  friend = createShares(deps);
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const send = (method: string, body: unknown) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const upload = async (name: string, body: string | Buffer<ArrayBuffer>) => {
  const headers = { "Content-Type": "application/octet-stream", "Content-Length": String(Buffer.byteLength(body)) };
  return FileView.parse(await (await api.request(`/uploads?name=${encodeURIComponent(name)}`, { method: "POST", headers, body })).json());
};
const complete = async (objectiveId: string, files: readonly FileView[], more: readonly unknown[] = []) => {
  const proofs = [...files.map(({ file }) => ({ type: "upload", file, waveform: null })), ...more];
  expect((await api.request("/completions", send("POST", { objectiveId, note: "A private note", proofs }))).status).toBe(200);
  return latest();
};
const latest = async () => {
  const completion = HistoryView.parse(await (await api.request("/history")).json()).weeks[0]?.completions[0];
  if (completion === undefined) throw new Error("Nothing is completed");
  return completion;
};
const setShared = (id: string, shared: unknown) => api.request(`/completions/${id}/shared`, send("PUT", { shared }));
const share = async (id: string) => ShareView.parse(await (await setShared(id, true)).json()).share ?? "";

test("a friend sees the achievement and plays it, and learns nothing else", async () => {
  const sound = await upload("Night drive.mp3", "ID3 0123456789");
  const completion = await complete("new-idea", [sound]);
  expect(completion).toMatchObject({ canShare: true, share: null });
  const id = await share(completion.id);
  expect((await latest()).share).toBe(id);
  expect(await share(completion.id)).toBe(id);

  const text = await (await friend.request(`/${id}/about`)).text();
  expect(SharedView.strict().parse(JSON.parse(text))).toEqual({
    objectiveId: "new-idea", title: "Start a new 8-bar idea", kind: "ableton", step: null, monday: "2027-01-04", sunday: "2027-01-10",
    proofs: [{ type: "audio", file: "0", name: "Night drive.mp3", size: 14, waveform: null }],
  });
  for (const secret of ["private note", sound.file, completion.id]) expect(text).not.toContain(secret);

  const part = await friend.request(`/${id}/files/0`, { headers: { Range: "bytes=4-6" } });
  expect([part.status, part.headers.get("Content-Range"), await part.text()]).toEqual([206, "bytes 4-6/14", "012"]);
  const missing = await friend.request(`/${id}/files/9`);
  for (const { headers } of [part, missing, await friend.request(`/${id}/about`)]) {
    expect(headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect([headers.get("Referrer-Policy"), headers.get("X-Robots-Tag"), headers.get("X-Content-Type-Options")]).toEqual(["no-referrer", "noindex, nofollow", "nosniff"]);
  }
  expect([part.headers.get("Cache-Control"), missing.headers.get("Cache-Control")]).toEqual(["private, no-cache", "no-store"]);
  for (const place of ["1", "-1", "00000", "x", sound.file]) expect((await friend.request(`/${id}/files/${place}`)).status).toBe(404);
});

test("this week says what can be shared, and which link it has", async () => {
  const onMenu = async () => ThisWeekView.parse(await (await api.request("/this-week")).json()).menu;
  const item = (await onMenu()).find((each) => each.acceptedProofs.includes("audio"));
  if (item === undefined) throw new Error("Nothing on the menu accepts a sound");
  expect(item.completion).toBeNull();
  const { id } = await complete(item.id, [await upload("a.mp3", "ID3 0")]);
  const completion = async () => (await onMenu()).find((each) => each.id === item.id)?.completion;
  expect(await completion()).toMatchObject({ id, canShare: true, share: null });
  const link = await share(id);
  expect(await completion()).toMatchObject({ id, canShare: true, share: link });
  await setShared(id, false);
  expect(await completion()).toMatchObject({ canShare: true, share: null });
});

test("the page has what Messages needs for a preview, and can't be broken by a title", async () => {
  await api.request("/objectives/new-idea", send("PATCH", { title: `Loop "one" <script>alert(1)</script>` }));
  const id = await share((await complete("new-idea", [await upload("a.mp3", "ID3 0")])).id);
  const response = await friend.request(`https://one-thing.example/${id}`);
  const page = await response.text();
  expect(response.status).toBe(200);
  expect(page).toContain(`<meta property="og:title" content="Loop &quot;one&quot; &lt;script&gt;alert(1)&lt;/script&gt;" />`);
  expect(page).toContain(`<meta property="og:image" content="https://one-thing.example/share/art/metronome.png" />`);
  expect(page).not.toContain("<script>alert");
  expect(page).not.toContain("private note");
  expect(response.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
});

test("a link that is turned off, and one that never existed, show nothing", async () => {
  const completion = await complete("new-idea", [await upload("a.mp3", "ID3 0")]);
  const id = await share(completion.id);
  expect(await (await setShared(completion.id, false)).json()).toEqual({ share: null });
  expect((await latest()).share).toBeNull();
  for (const each of [id, crypto.randomUUID(), completion.id, "..%2fapi", "a b"]) {
    const page = await friend.request(`/${each}`);
    expect([page.status, (await page.text()).includes("Start a new")]).toEqual([404, false]);
    for (const path of ["/about", "/files/0"]) expect((await friend.request(`/${each}${path}`)).status).toBe(404);
  }
  expect(await share(completion.id)).not.toBe(id);
});

test("leaves out notes and PDFs, and refuses to share only those", async () => {
  await api.request("/this-week");
  await api.request("/objectives/new-idea", send("PUT", { title: "Any proof", size: "normal", acceptedProofs: ["audio", "document", "note", "link"], place: { type: "any_week" } }));
  const pdf = () => upload("splits.pdf", "%PDF-1.7");
  const link = { type: "link", url: "https://example.com/song" };
  const note = { type: "note", text: "A private note" };
  const id = await share((await complete("new-idea", [await pdf()], [note, link])).id);
  const text = await (await friend.request(`/${id}/about`)).text();
  expect(SharedView.parse(JSON.parse(text)).proofs).toEqual([link]);
  expect(text).not.toContain("splits");
  // A link has a place in the list too, but no file.
  expect((await friend.request(`/${id}/files/0`)).status).toBe(404);

  const second = await complete("new-idea", [await pdf()], [note]);
  expect(second).toMatchObject({ canShare: false, share: null });
  const refused = await setShared(second.id, true);
  expect([refused.status, ErrorView.parse(await refused.json()).error]).toEqual([400, "nothing_to_share"]);
});

test("a photo is sent whole, without where it was taken", async () => {
  await api.request("/objectives/new-idea", send("PUT", { title: "Any proof", size: "normal", acceptedProofs: ["document"], place: { type: "any_week" } }));
  const place = "Exif\0\0 GPS 40.7128 N, 74.0060 W";
  const photo = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, place.length + 2]), Buffer.from(place, "latin1"), Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]),
  ]);
  const id = await share((await complete("new-idea", [await upload("IMG_1.jpeg", photo)])).id);
  const response = await friend.request(`/${id}/files/0`, { headers: { Range: "bytes=4-9" } });
  const sent = Buffer.from(await response.arrayBuffer());
  expect([response.status, response.headers.get("Content-Type"), sent.length]).toEqual([200, "image/jpeg", photo.length]);
  expect(sent.toString("latin1")).not.toContain("GPS");
  expect(sent.subarray(-9)).toEqual(photo.subarray(-9));
});

test("a note can be changed later, and still isn't shared", async () => {
  const { id } = await complete("new-idea", [await upload("Later.mp3", "ID3 0123456789")]);
  const link = await share(id);
  const edit = (completion: string, input: unknown) => api.request(`/completions/${completion}/note`, send("PUT", input));
  expect((await edit(id, { text: "Written later", before: "A private note" })).status).toBe(200);
  expect((await latest()).note).toBe("Written later");
  expect(await (await friend.request(`/${link}/about`)).text()).not.toContain("Written later");
  const stale = await edit(id, { text: "From another window", before: "A private note" });
  expect([stale.status, await stale.json()]).toEqual([409, { error: "changed_elsewhere" }]);
  expect((await edit(id, { text: "No before" })).status).toBe(400);
  expect((await edit("unknown", { text: "a", before: "" })).status).toBe(404);
});

test("sharing answers only to a proper request", async () => {
  expect((await setShared("unknown", true)).status).toBe(404);
  expect((await setShared("unknown", "yes")).status).toBe(400);
  expect((await api.request("/completions/unknown/shared", { method: "PUT", body: `{"shared":true}` })).status).toBe(400);
});
