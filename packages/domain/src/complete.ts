import type { WeekId } from "./calendar.ts";
import type { Objective } from "./objective.ts";
import type { Track } from "./track.ts";
import {
  fileNameLimit, headLength, identifyFile, uploadLimit, type Bytes, type ListArchive, type ProofStorage,
} from "./files.ts";
import type { CompletionId, FileRef, ObjectiveId, OwnerId } from "./ids.ts";
import { parseWebLink, waveformLength, type FileProof, type Proof, type Waveform } from "./proof.ts";
import { fail, isNonEmpty, ok, type NonEmpty, type Result } from "./result.ts";
import { finishedWith, updateWeek, type Dependencies, type StartError } from "./this-week.ts";
import { completeObjective, type CompleteError } from "./week.ts";

export type ProofDependencies = Dependencies & {
  readonly storage: ProofStorage;
  readonly listArchive: ListArchive;
  /** Makes new random IDs. */
  readonly ids: { completion(): CompletionId; file(): FileRef };
};

export type UploadError =
  | { readonly code: "file_type_not_accepted" }
  | { readonly code: "file_too_large" }
  | { readonly code: "file_empty" }
  | { readonly code: "file_name_invalid" }
  | { readonly code: "archive_unreadable" }
  | { readonly code: "changed_elsewhere" };

/** Stores one file, to be used as proof later. It is checked while it arrives, so nothing bad is kept. */
export async function uploadFile(
  deps: ProofDependencies,
  owner: OwnerId,
  upload: { readonly name: string; readonly content: Bytes },
): Promise<Result<FileProof, UploadError>> {
  const name = upload.name.trim();
  if (name === "" || name.length > fileNameLimit) return fail({ code: "file_name_invalid" });

  const file = deps.ids.file();
  const received = { size: 0, head: new Uint8Array(0) };
  try {
    await deps.storage.save(file, checkedContent(name, upload.content, received));
  } catch (error) {
    if (error instanceof Refused) return fail(error.reason);
    throw error;
  }

  const proof = await describeFile(deps, { file, originalName: name, size: received.size }, received.head);
  if (!proof.ok) {
    await deps.storage.remove(file);
    return proof;
  }
  const saved = await saveUpload(deps, owner, proof.value);
  if (!saved.ok) await deps.storage.remove(file);
  return saved;
}

/** Passes the content on, and stops it as soon as it is too large or turns out to be something else. */
async function* checkedContent(
  name: string,
  content: Bytes,
  received: { size: number; head: Uint8Array },
): AsyncGenerator<Uint8Array> {
  let isChecked = false;
  const waiting: Uint8Array[] = [];
  for await (const chunk of content) {
    received.size += chunk.length;
    if (received.size > uploadLimit) throw new Refused({ code: "file_too_large" });
    if (isChecked) {
      yield chunk;
      continue;
    }
    received.head = joinHead(received.head, chunk);
    waiting.push(chunk);
    if (received.head.length < headLength) continue;
    refuseUnknown(name, received.head);
    isChecked = true;
    yield* waiting;
  }
  if (received.size === 0) throw new Refused({ code: "file_empty" });
  if (!isChecked) {
    refuseUnknown(name, received.head);
    yield* waiting;
  }
}

function joinHead(head: Uint8Array, chunk: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array([...head, ...chunk.subarray(0, headLength - head.length)]);
}

function refuseUnknown(name: string, head: Uint8Array): void {
  const type = identifyFile(name, head);
  if (!type.ok) throw new Refused(type.error);
}

/** Carries an expected refusal out of the storage adapter, which only knows that the content failed. */
class Refused extends Error {
  readonly reason: UploadError;

  constructor(reason: UploadError) {
    super(reason.code);
    this.reason = reason;
  }
}

async function describeFile(
  deps: ProofDependencies,
  details: { readonly file: FileRef; readonly originalName: string; readonly size: number },
  head: Uint8Array,
): Promise<Result<FileProof, UploadError>> {
  const type = identifyFile(details.originalName, head);
  if (!type.ok) return type;
  switch (type.value) {
    case "audio":
      return ok({ type: "audio", waveform: null, ...details });
    case "document":
      return ok({ type: "document", ...details });
    case "archive": {
      const content = await deps.storage.read(details.file);
      const entries = content === null ? null : await deps.listArchive(content);
      if (entries === null) return fail({ code: "archive_unreadable" });
      return entries.length === 0 ? fail({ code: "file_empty" }) : ok({ type: "archive", entries, ...details });
    }
  }
}

/** Files arrive several at a time, so keep trying while others are being saved. */
async function saveUpload(
  deps: ProofDependencies,
  owner: OwnerId,
  upload: FileProof,
): Promise<Result<FileProof, UploadError>> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const { version } = await deps.repository.read(owner);
    if ((await deps.repository.save(owner, version, { upload })) === "saved") return ok(upload);
  }
  return fail({ code: "changed_elsewhere" });
}

export type ProofInput =
  | { readonly type: "upload"; readonly file: FileRef; readonly waveform: Waveform | null }
  | { readonly type: "link"; readonly url: string }
  | { readonly type: "note"; readonly text: string };

export const noteLimit = 5000;

export type CompleteWithProofError =
  | StartError
  | CompleteError
  | { readonly code: "proof_required" }
  | { readonly code: "upload_unknown" }
  | { readonly code: "invalid_link" }
  | { readonly code: "note_too_long" }
  | { readonly code: "invalid_waveform" }
  | { readonly code: "changed_elsewhere" };

/** The week it counts for, and whether it is what won that week. */
export type CompletedInWeek = { readonly weekId: WeekId; readonly wonWeek: boolean };

/** Completes an objective this week. */
export async function completeWithProof(
  deps: ProofDependencies,
  owner: OwnerId,
  request: { readonly objectiveId: ObjectiveId; readonly note: string; readonly proofs: readonly ProofInput[] },
): Promise<Result<CompletedInWeek, CompleteWithProofError>> {
  const note = request.note.trim();
  if (note.length > noteLimit) return fail({ code: "note_too_long" });
  const completionId = deps.ids.completion();

  return updateWeek<CompletedInWeek, CompleteWithProofError>(deps, owner, (state) => {
    const proofs = resolveProofs(request.proofs, state.uploads);
    if (!proofs.ok) return proofs;
    const done = completeObjective({
      week: state.week,
      currentWeek: state.week.id,
      mode: state.standing.mode,
      objectiveId: request.objectiveId,
      objectives: state.objectives,
      completionId,
      completedAt: deps.clock.now(),
      note: note === "" ? null : note,
      proofs: proofs.value,
    });
    if (!done.ok) return done;
    const { week, objective, completion } = done.value;
    return ok({
      value: { weekId: week.id, wonWeek: week.status === "won" && week.wonBy === completionId },
      changes: {
        weeks: [week],
        objectives: [objective, ...finishedWith(objective, state)],
        tracks: releasedBy(objective, state.tracks),
        completion,
      },
    });
  });
}

/** Publishing a track is what finishes it. */
function releasedBy(objective: Objective, tracks: readonly Track[]): readonly Track[] {
  if (objective.trackStep !== "publish") return [];
  return tracks.filter((each) => each.id === objective.trackId).map((each): Track => ({ ...each, status: "released" }));
}

function resolveProofs(
  inputs: readonly ProofInput[],
  uploads: readonly FileProof[],
): Result<NonEmpty<Proof>, CompleteWithProofError> {
  const proofs: Proof[] = [];
  const used = new Set<FileRef>();
  for (const input of inputs) {
    switch (input.type) {
      case "upload": {
        const upload = uploads.find((each) => each.file === input.file);
        if (upload === undefined || used.has(input.file)) return fail({ code: "upload_unknown" });
        used.add(input.file);
        if (input.waveform !== null && !isWaveform(input.waveform)) return fail({ code: "invalid_waveform" });
        proofs.push(upload.type === "audio" ? { ...upload, waveform: input.waveform } : upload);
        break;
      }
      case "link": {
        const url = parseWebLink(input.url.trim());
        if (!url.ok) return url;
        proofs.push({ type: "link", url: url.value });
        break;
      }
      case "note": {
        const text = input.text.trim();
        if (text === "") return fail({ code: "proof_required" });
        if (text.length > noteLimit) return fail({ code: "note_too_long" });
        proofs.push({ type: "note", text });
        break;
      }
    }
  }
  return isNonEmpty(proofs) ? ok(proofs) : fail({ code: "proof_required" });
}

function isWaveform(waveform: Waveform): boolean {
  return waveform.length === waveformLength && waveform.every((each) => Number.isInteger(each) && each >= 0 && each <= 100);
}
