import type { WeekId } from "./calendar.ts";
import type { Objective } from "./objective.ts";
import type { Track } from "./track.ts";
import {
  fileNameLimit, hasKnownEnding, headLength, identifyFile, pickedLimit, uploadLimit, type Bytes, type ListArchive, type PickedFiles,
  type ProofStorage,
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

type NewFile = { readonly name: string; readonly size: number; readonly content: Bytes };

/** Stores one file, to be used as proof later. */
export async function uploadFile(deps: ProofDependencies, owner: OwnerId, upload: NewFile): Promise<Result<FileProof, UploadError>> {
  return upload.size > uploadLimit ? fail({ code: "file_too_large" }) : keepFile(deps, owner, upload);
}

export type PickError = UploadError | { readonly code: "picked_file_too_large" } | { readonly code: "picked_link_expired" };

/** Stores a copy of a file picked from somewhere else, so the original can be moved or deleted. */
export async function copyPickedFile(
  deps: ProofDependencies & { readonly pickedFiles: PickedFiles },
  owner: OwnerId,
  { name, link }: { readonly name: string; readonly link: string },
): Promise<Result<FileProof, PickError>> {
  const picked = await deps.pickedFiles.open(link);
  if (picked === null) return fail({ code: "picked_link_expired" });
  return picked.size > pickedLimit ? fail({ code: "picked_file_too_large" }) : keepFile(deps, owner, { name, ...picked });
}

/** The content is passed on untouched, which costs a server almost no processor time, and checked once it is stored. */
async function keepFile(deps: ProofDependencies, owner: OwnerId, upload: NewFile): Promise<Result<FileProof, UploadError>> {
  const name = upload.name.trim();
  if (name === "" || name.length > fileNameLimit) return fail({ code: "file_name_invalid" });
  if (!hasKnownEnding(name)) return fail({ code: "file_type_not_accepted" });
  if (upload.size === 0) return fail({ code: "file_empty" });

  const file = deps.ids.file();
  await deps.storage.save(file, upload.content, upload.size);
  let isKept = false;
  try {
    const proof = await describeFile(deps, { file, originalName: name, size: upload.size });
    const saved = proof.ok ? await saveUpload(deps, owner, proof.value) : proof;
    isKept = saved.ok;
    return saved;
  } finally {
    if (!isKept) await deps.storage.remove(file);
  }
}

/** Reads the first bytes of a stored file. */
async function readHead(deps: ProofDependencies, file: FileRef, size: number): Promise<Uint8Array> {
  const content = await deps.storage.read(file, { first: 0, last: Math.min(headLength, size) - 1 });
  if (content === null) throw new Error("A file is gone right after it was stored");
  const head: number[] = [];
  for await (const chunk of content) head.push(...chunk);
  return Uint8Array.from(head);
}

async function describeFile(
  deps: ProofDependencies,
  details: { readonly file: FileRef; readonly originalName: string; readonly size: number },
): Promise<Result<FileProof, UploadError>> {
  const type = identifyFile(details.originalName, await readHead(deps, details.file, details.size));
  if (!type.ok) return type;
  switch (type.value) {
    case "audio":
      return ok({ type: "audio", waveform: null, ...details });
    case "document":
      return ok({ type: "document", ...details });
    case "archive": {
      const entries = await deps.listArchive(details.size, (range) => deps.storage.read(details.file, range));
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
