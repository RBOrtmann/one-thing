import { zipSync } from "fflate";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  completeWithProof, copyPickedFile, findFile, getHistory, getThisWeek, pickedLimit, uploadFile, uploadLimit, type Bytes, type FileProof,
  type ProofDependencies, type ProofInput, type Waveform,
} from "@one-thing/domain";
import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { FakeClock, FileRefText, listArchive, ObjectiveIdText, OwnerIdText, randomIds, seedRoadmap, TimeZoneText } from "../src/index.ts";
import { LocalProofStorage, SqliteRepository } from "../src/local.ts";
import { bytes } from "./proof-storage-contract.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const stranger = OwnerIdText.parse("someone-else");
const id = (text: string) => ObjectiveIdText.parse(text);
const root = mkdtempSync(join(tmpdir(), "one-thing-proof-"));
const fixture = (name: string): Uint8Array => readFileSync(join(import.meta.dirname, "fixtures", name));
let clock: FakeClock;
let deps: ProofDependencies;
let folder: string;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z");
  folder = mkdtempSync(join(root, "run-"));
  deps = {
    repository, clock, listArchive, ids: randomIds,
    storage: new LocalProofStorage(folder),
    timeZone: TimeZoneText.parse("America/New_York"),
  };
});
afterAll(() => {
  rmSync(root, { recursive: true });
});

const upload = (name = "sketch.mp3", content: string | Uint8Array = "ID3 and then some sound") => {
  const whole = Buffer.from(content);
  return uploadFile(deps, owner, { name, size: whole.length, content: inPieces(whole) });
};
const asProof = (each: FileProof, waveform: Waveform | null = null): ProofInput => ({ type: "upload", file: each.file, waveform });
const complete = (objective: string, proofs: readonly ProofInput[], note = "") =>
  completeWithProof(deps, owner, { objectiveId: id(objective), proofs, note });
const inPieces = async function* (whole: Uint8Array): AsyncGenerator<Uint8Array> {
  for (let at = 0; at < whole.length; at += 8) yield await Promise.resolve(whole.subarray(at, at + 8));
};
/** A sound of this many bytes. */
const sized = async function* (size: number): AsyncGenerator<Uint8Array> {
  const chunk = Buffer.alloc(1_000_000, "x");
  yield* bytes("ID3");
  for (let left = size - 3; left > 0; left -= chunk.length) yield await Promise.resolve(chunk.subarray(0, left));
};
/** Makes something else get saved in between, the next `times` times that anything is saved. */
const interrupt = (times: number) => {
  const { repository } = deps;
  let left = times;
  deps = {
    ...deps,
    repository: {
      read: (who) => repository.read(who),
      readShared: (share) => repository.readShared(share),
      addRoadmap: (who, roadmap) => repository.addRoadmap(who, roadmap),
      save: async (who, version, changes) => {
        if (left > 0) {
          left -= 1;
          await repository.save(who, version, {});
        }
        return repository.save(who, version, changes);
      },
    },
  };
};
const failure = (code: string) => ({ ok: false, error: expect.objectContaining({ code }) as unknown });

describe("uploading", () => {
  test("stores the file and remembers its name and size", async () => {
    const proof = must(await upload(" Night drive.mp3 "));
    expect(proof).toMatchObject({ type: "audio", originalName: "Night drive.mp3", size: 23 });
    expect(await findFile(deps, owner, proof.file)).toEqual(proof);
    expect(readdirSync(folder)).toEqual([proof.file]);
  });

  test("lists what a ZIP contains, without folders and macOS extras", async () => {
    const proof = must(await upload("session.zip", fixture("sound-design-session.zip")));
    expect(proof).toMatchObject({
      type: "archive",
      entries: ["Racks/Warm bass.adg", "Racks/Höhen.adv", "Samples/Kick 01.wav"],
    });
  });

  test.each<[string, string, string | Uint8Array, string]>([
    ["an unknown type", "song.als", "anything at all", "file_type_not_accepted"],
    ["content that doesn't match its name", "song.mp3", "<html>not a song</html>", "file_type_not_accepted"],
    ["an empty file", "song.mp3", "", "file_empty"],
    ["a damaged ZIP", "racks.zip", "PK\u0003\u0004 but nothing else", "archive_unreadable"],
    ["a ZIP with nothing in it", "racks.zip", zipSync({ "Racks/": new Uint8Array() }), "file_empty"],
    ["a missing name", "  ", "ID3", "file_name_invalid"],
  ])("refuses %s and keeps nothing", async (_name, name, content, code) => {
    expect(await upload(name, content)).toEqual(failure(code));
    expect(readdirSync(folder)).toEqual([]);
    expect((await deps.repository.read(owner)).uploads).toEqual([]);
  });

  test("accepts exactly the limit, and refuses a larger file before reading it", async () => {
    const send = (size: number, content: Bytes) => uploadFile(deps, owner, { name: "limit.mp3", size, content });
    expect(must(await send(uploadLimit, sized(uploadLimit))).size).toBe(uploadLimit);
    const unread = sized(uploadLimit + 1);
    expect(await send(uploadLimit + 1, unread)).toEqual(failure("file_too_large"));
    expect((await unread.next()).done).toBe(false);
    expect(readdirSync(folder)).toHaveLength(1);
  });

  test("keeps nothing if the storage fails while the file is checked", async () => {
    const { storage } = deps;
    deps = {
      ...deps,
      storage: {
        save: (...input) => storage.save(...input),
        read: () => Promise.reject(new Error("busy")),
        remove: (file) => storage.remove(file),
      },
    };
    await expect(upload()).rejects.toThrow("busy");
    expect(readdirSync(folder)).toEqual([]);
  });

  test("handles several at once", async () => {
    const results = await Promise.all(Array.from({ length: 8 }, (_, index) => upload(`${index}.mp3`)));
    expect(results.every((each) => each.ok)).toBe(true);
    expect((await deps.repository.read(owner)).uploads).toHaveLength(8);
  });

  test("tries again when something else is saved in between, and keeps nothing if that never stops", async () => {
    interrupt(3);
    expect((await upload("patient.mp3")).ok).toBe(true);
    expect(readdirSync(folder)).toHaveLength(1);
    interrupt(Infinity);
    expect(await upload("unlucky.mp3")).toEqual(failure("changed_elsewhere"));
    expect(readdirSync(folder)).toHaveLength(1);
    expect((await deps.repository.read(owner)).uploads).toHaveLength(1);
  });
});

describe("copying a picked file", () => {
  const copy = (name: string, picked: { size: number; content: Bytes } | null) =>
    copyPickedFile({ ...deps, pickedFiles: { open: () => Promise.resolve(picked) } }, owner, { name, link: "https://example.com" });

  test("keeps a copy that can be larger than an upload", async () => {
    const proof = must(await copy("master.mp3", { size: pickedLimit, content: sized(pickedLimit) }));
    expect(proof).toMatchObject({ type: "audio", originalName: "master.mp3", size: pickedLimit });
    expect(await findFile(deps, owner, proof.file)).toEqual(proof);
  });

  test("refuses one that is too large, has expired or isn't what its name says, and keeps nothing", async () => {
    expect(await copy("a.mp3", { size: pickedLimit + 1, content: sized(3) })).toEqual(failure("picked_file_too_large"));
    expect(await copy("a.mp3", null)).toEqual(failure("picked_link_expired"));
    expect(await copy("a.wav", { size: 3, content: sized(3) })).toEqual(failure("file_type_not_accepted"));
    expect(readdirSync(folder)).toEqual([]);
  });
});

describe("completing with proof", () => {
  test("wins the week and moves the files from uploads to the completion", async () => {
    const files = [must(await upload("one.mp3")), must(await upload("two.mp3"))];
    const waveform = Array.from({ length: 58 }, (_, index) => index);
    const [first, second] = files;
    if (first === undefined || second === undefined) throw new Error("expected two files");
    expect(await complete("new-idea", [asProof(first, waveform), asProof(second)], " Good one ")).toEqual({
      ok: true, value: { weekId: "2027-W01", wonWeek: true },
    });
    const { completions, uploads } = await deps.repository.read(owner);
    expect(uploads).toEqual([]);
    expect(completions).toMatchObject([{ note: "Good one", proofs: [{ ...first, waveform }, second] }]);
    expect(must(await getThisWeek(deps, owner)).standing.won).toBe(1);
  });

  test("a second completion doesn't win the week again", async () => {
    await complete("new-idea", [asProof(must(await upload()))]);
    expect(await complete("check-spotify-names", [{ type: "note", text: "Two of them, both quiet" }])).toEqual({
      ok: true, value: { weekId: "2027-W01", wonWeek: false },
    });
  });

  test("accepts links and notes where the objective does", async () => {
    await deps.repository.read(owner);
    expect((await complete("check-spotify-names", [{ type: "note", text: " Two of them " }])).ok).toBe(true);
    const { completions } = await deps.repository.read(owner);
    expect(completions[0]?.proofs).toEqual([{ type: "note", text: "Two of them" }]);
    expect(await complete("new-idea", [{ type: "note", text: "Trust me" }])).toEqual(failure("proof_type_not_accepted"));
  });

  test.each<[string, readonly ProofInput[], string]>([
    ["no proof", [], "proof_required"],
    ["an empty note as proof", [{ type: "note", text: "  " }], "proof_required"],
    ["a file that was never uploaded", [{ type: "upload", file: FileRefText.parse("nope"), waveform: null }], "upload_unknown"],
    ["a link that could run code", [{ type: "link", url: "javascript:alert(1)" }], "invalid_link"],
    ["a very long note as proof", [{ type: "note", text: "a".repeat(5001) }], "note_too_long"],
  ])("refuses %s and changes nothing", async (_name, proofs, code) => {
    await getThisWeek(deps, owner);
    const before = await deps.repository.read(owner);
    expect(await complete("check-spotify-names", proofs)).toEqual(failure(code));
    expect(await deps.repository.read(owner)).toEqual(before);
  });

  test("a file proves only one completion, even when sent twice at once", async () => {
    const proof = asProof(must(await upload()));
    expect(await complete("new-idea", [proof, proof])).toEqual(failure("upload_unknown"));
    const results = await Promise.all([complete("new-idea", [proof]), complete("new-idea", [proof])]);
    expect(results.filter((each) => each.ok)).toHaveLength(1);
    expect((await deps.repository.read(owner)).completions).toHaveLength(1);
  });

  test("refuses a waveform of the wrong length or range, and a very long note", async () => {
    const { file } = must(await upload());
    for (const waveform of [[1, 2], Array.from({ length: 58 }, () => 101), Array.from({ length: 58 }, () => 0.5)]) {
      expect(await complete("new-idea", [{ type: "upload", file, waveform }])).toEqual(failure("invalid_waveform"));
    }
    expect(await complete("new-idea", [asProof(must(await upload()))], "a".repeat(5001))).toEqual(failure("note_too_long"));
  });

  test("someone else can't use or find my file", async () => {
    await deps.repository.addRoadmap(stranger, seedRoadmap(stranger));
    const proof = must(await upload());
    const theirs = { objectiveId: id("new-idea"), proofs: [asProof(proof)], note: "" };
    expect(await completeWithProof(deps, stranger, theirs)).toEqual(failure("upload_unknown"));
    expect(await findFile(deps, stranger, proof.file)).toBeNull();
  });

  test("offers setup on the side only in an Ableton-only week, and completing it doesn't win", async () => {
    expect(must(await getThisWeek(deps, owner)).onTheSide).toEqual([]);
    clock.set("2027-01-19T15:00:00Z");
    const side = must(await getThisWeek(deps, owner)).onTheSide.map((each) => each.id);
    expect(side).toContain("check-spotify-names");
    expect(await complete("check-spotify-names", [{ type: "note", text: "Two" }])).toEqual({ ok: true, value: { weekId: "2027-W03", wonWeek: false } });
    const after = must(await getThisWeek(deps, owner));
    expect(after.week.status).toBe("open");
    expect(after.onTheSide.map((each) => each.id)).not.toContain("check-spotify-names");
  });
});

describe("history", () => {
  const history = async () => must(await getHistory(deps, owner));

  test("lists the newest first, both weeks and what is in them, and missed weeks plainly", async () => {
    expect(await history()).toEqual([]);
    await complete("check-spotify-names", [{ type: "note", text: "Two" }]);
    await complete("new-idea", [asProof(must(await upload()))]);
    clock.set("2027-01-19T15:00:00Z");
    const weeks = await history();
    expect(weeks.map((each) => [each.week.id, each.week.status, each.completions.map((one) => one.completion.objectiveId)])).toEqual([
      ["2027-W02", "missed", []],
      ["2027-W01", "won", ["new-idea", "check-spotify-names"]],
    ]);
  });

  test("shows the current week once something is completed, even without a win", async () => {
    await getThisWeek(deps, owner);
    clock.set("2027-01-19T15:00:00Z");
    const onMenu = must(await getThisWeek(deps, owner)).menu.find((each) => each.objective.acceptedProofs.includes("audio"));
    if (onMenu === undefined) throw new Error("expected an Ableton objective");
    await complete("check-spotify-names", [{ type: "note", text: "Two" }]);
    expect((await history())[0]?.week.status).toBe("open");
    await complete(onMenu.objective.id, [asProof(must(await upload()))]);
    const [current] = await history();
    expect(current?.week.id).toBe("2027-W03");
    expect(current?.completions.map((each) => each.completion.objectiveId)).toEqual([onMenu.objective.id, "check-spotify-names"]);
  });
});
