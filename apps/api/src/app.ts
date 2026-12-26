import { FileRefText, MilestoneIdText, ObjectiveIdText, tarOf, toStream, TrackIdText, type TarFile } from "@one-thing/adapters";
import {
  addObjective, chooseTrack, completeWithProof, contentTypeOf, copyPickedFile, editObjective, editSpinner, findFile, getExport, getHistory, getRoadmap, getSpinners, getSwapOptions, getThisWeek, isFileProof, removeObjective, renameObjective,
  renameTrack, reorderObjectives, restoreObjective, spin, startTrack, swapObjective, uploadFile, type Bytes, type Export, type ExportedFile, type FileProof, type HistoryWeek, type Objective, type ObjectiveId,
  type OwnerId, type PickedFiles, type Proof, type ProofDependencies, type Random, type RoadmapOverview, type SpinnerOverview, type ThisWeek, type TrackDependencies, type TrackProgress,
} from "@one-thing/domain";
import { Hono, type Context } from "hono";
import { z } from "zod";
import {
  ChooseTrackInput, CompleteInput, ObjectiveInput, OrderInput, PickInput, RemovedInput, RenameInput, SpinInput, SpinnerListsInput, SpinnerType, StartTrackInput, SwapInput, type ErrorCode, type ExportView, type FileView, type HistoryView, type ObjectiveView, type PickerView, type ProofView, type RoadmapView, type SpinnersView,
  type ThisWeekView, type TrackView,
} from "./contract.ts";
import { parseRange } from "./range.ts";

/** Decides who is asking. `null` means nobody we know. */
export type Identity = (request: Request) => Promise<OwnerId | null>;

type Env = { Variables: { owner: OwnerId } };

/** Lets files be picked from Dropbox. The app key says which app is asking, and isn't a secret. */
export type Picker = { readonly appKey: string; readonly pickedFiles: PickedFiles };

/** Everything the use cases need. */
export type ApiDependencies = ProofDependencies & TrackDependencies & { readonly random: Random };

/** The API. It turns requests into use cases and results into answers, and holds no rules of its own. */
export function createApi(deps: ApiDependencies, identity: Identity, picker: Picker | null = null): Hono<Env> {
  const api = new Hono<Env>();

  api.use(async (context, next) => {
    context.header("Cache-Control", "no-store");
    const owner = await identity(context.req.raw);
    if (owner === null) return refuse(context, "signed_out");
    context.set("owner", owner);
    return next();
  });

  api.get("/this-week", async (context) => {
    const result = await getThisWeek(deps, context.get("owner"));
    return result.ok ? context.json(thisWeekView(result.value)) : refuse(context, result.error.code);
  });

  api.get("/menu/:id/options", async (context) => {
    const id = objectiveId(context.req.param("id"));
    if (id === null) return refuse(context, "invalid_request");
    const result = await getSwapOptions(deps, context.get("owner"), id);
    return result.ok ? context.json({ objectives: result.value.map(objectiveView) }) : refuse(context, result.error.code);
  });

  api.post("/menu/swap", async (context) => {
    const input = SwapInput.pipe(z.object({ replaced: ObjectiveIdText, replacement: ObjectiveIdText })).safeParse(
      await body(context),
    );
    if (!input.success) return refuse(context, "invalid_request");
    const result = await swapObjective(deps, context.get("owner"), input.data);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.patch("/objectives/:id", async (context) => {
    const id = objectiveId(context.req.param("id"));
    const input = RenameInput.safeParse(await body(context));
    if (id === null || !input.success) return refuse(context, "invalid_request");
    const result = await renameObjective(deps, context.get("owner"), id, input.data.title);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.post("/objectives", async (context) => {
    const input = ObjectiveInput.pipe(CheckedObjectiveInput).safeParse(await body(context));
    if (!input.success) return refuse(context, "invalid_request");
    const result = await addObjective(deps, context.get("owner"), input.data);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.put("/objectives/:id", async (context) => {
    const id = objectiveId(context.req.param("id"));
    const input = ObjectiveInput.pipe(CheckedObjectiveInput).safeParse(await body(context));
    if (id === null || !input.success) return refuse(context, "invalid_request");
    const result = await editObjective(deps, context.get("owner"), id, input.data);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.put("/objectives/:id/removed", async (context) => {
    const id = objectiveId(context.req.param("id"));
    const input = RemovedInput.safeParse(await body(context));
    if (id === null || !input.success) return refuse(context, "invalid_request");
    const change = input.data.removed ? removeObjective : restoreObjective;
    const result = await change(deps, context.get("owner"), id);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.put("/roadmap/order", async (context) => {
    const input = OrderInput
      .pipe(z.object({ stage: MilestoneIdText.nullable(), objectives: z.array(ObjectiveIdText) }))
      .safeParse(await body(context));
    if (!input.success) return refuse(context, "invalid_request");
    const result = await reorderObjectives(deps, context.get("owner"), input.data.stage, input.data.objectives);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.post("/tracks", async (context) => {
    const input = StartTrackInput.safeParse(await body(context));
    if (!input.success) return refuse(context, "invalid_request");
    const result = await startTrack(deps, context.get("owner"), input.data);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.put("/tracks/current", async (context) => {
    const input = ChooseTrackInput.pipe(z.object({ id: TrackIdText.nullable() })).safeParse(await body(context));
    if (!input.success) return refuse(context, "invalid_request");
    const result = await chooseTrack(deps, context.get("owner"), input.data.id);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.patch("/tracks/:id", async (context) => {
    const id = TrackIdText.safeParse(context.req.param("id"));
    const input = RenameInput.safeParse(await body(context));
    if (!id.success || !input.success) return refuse(context, "invalid_request");
    const result = await renameTrack(deps, context.get("owner"), id.data, input.data.title);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  // The file is the whole body. Its content type isn't one a form can send, so other websites can't use it.
  api.post("/uploads", async (context) => {
    const { body: content } = context.req.raw;
    const name = context.req.query("name");
    if (content === null || name === undefined || context.req.header("Content-Type") !== "application/octet-stream") {
      return refuse(context, "invalid_request");
    }
    // The server in front of this has already made sure that the body is as long as this says.
    const size = z.coerce.number().int().min(0).safeParse(context.req.header("Content-Length"));
    if (!size.success) return refuse(context, "invalid_request");
    const result = await uploadFile(deps, context.get("owner"), { name, content, size: size.data });
    return result.ok ? context.json(fileView(result.value)) : refuse(context, result.error.code);
  });

  api.get("/picker", (context) => context.json({ appKey: picker?.appKey ?? null } satisfies PickerView));

  api.post("/uploads/picked", async (context) => {
    const input = PickInput.safeParse(await body(context));
    if (!input.success || picker === null) return refuse(context, "invalid_request");
    const result = await copyPickedFile({ ...deps, pickedFiles: picker.pickedFiles }, context.get("owner"), input.data);
    return result.ok ? context.json(fileView(result.value)) : refuse(context, result.error.code);
  });

  api.post("/completions", async (context) => {
    const input = CompleteInput.pipe(CheckedCompleteInput).safeParse(await body(context));
    if (!input.success) return refuse(context, "invalid_request");
    const result = await completeWithProof(deps, context.get("owner"), input.data);
    return result.ok
      ? context.json({ week: result.value.weekId, wonWeek: result.value.wonWeek })
      : refuse(context, result.error.code);
  });

  api.get("/history", async (context) => {
    const result = await getHistory(deps, context.get("owner"));
    return result.ok ? context.json(historyView(result.value)) : refuse(context, result.error.code);
  });

  api.get("/roadmap", async (context) => context.json(roadmapView(await getRoadmap(deps, context.get("owner")))));

  api.get("/spinners", async (context) => context.json(spinnersView(await getSpinners(deps, context.get("owner")))));

  api.post("/spins", async (context) => {
    const input = SpinInput.safeParse(await body(context));
    if (!input.success) return refuse(context, "invalid_request");
    const result = await spin(deps, context.get("owner"), input.data.type);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.put("/spinners/:type", async (context) => {
    const type = SpinnerType.safeParse(context.req.param("type"));
    const input = SpinnerListsInput.safeParse(await body(context));
    if (!type.success || !input.success) return refuse(context, "invalid_request");
    const result = await editSpinner(deps, context.get("owner"), type.data, input.data, input.data.before);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.get("/files/:file", async (context) => {
    const file = FileRefText.safeParse(context.req.param("file"));
    const proof = file.success ? await findFile(deps, context.get("owner"), file.data) : null;
    if (proof === null) return refuse(context, "not_found");
    return sendFile(deps, proof, context.req.header("Range"));
  });

  api.get("/export", async (context) => context.json(exportView(await getExport(deps, context.get("owner")))));

  api.get("/export/:part", async (context) => {
    const { records, parts } = await getExport(deps, context.get("owner"));
    const number = Number(context.req.param("part"));
    const files = parts[number - 1];
    if (files === undefined) return refuse(context, "not_found");
    const now = deps.clock.now();
    const list = parts.flatMap((part, index) => part.map((each) => ({ ...each, part: index + 1 })));
    const data = { exportedAt: now, timeZone: deps.timeZone, ...records, files: list };
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: deps.timeZone, dateStyle: "short" }).format(now);
    const name = `one-thing-${day}${parts.length === 1 ? "" : `-part-${number}-of-${parts.length}`}.tar`;
    return new Response(tarOf(exportedFiles(deps, JSON.stringify(data, null, 2), files), now), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/x-tar",
        "Content-Disposition": `attachment; filename="${name}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  // A route, because an app that includes this one would ignore its notFound handler.
  api.all("*", (context) => refuse(context, "not_found"));
  api.onError((error, context) => {
    console.error(error);
    return refuse(context, "server_error");
  });
  return api;
}

const CheckedObjectiveInput = z.object({
  title: z.string(),
  size: ObjectiveInput.shape.size,
  acceptedProofs: ObjectiveInput.shape.acceptedProofs,
  place: z.discriminatedUnion("type", [
    z.object({ type: z.literal("any_week") }),
    z.object({
      type: z.literal("stage"), milestoneId: MilestoneIdText, kind: z.enum(["ableton", "release_setup", "publish"]),
      optional: z.boolean(), prerequisites: z.array(ObjectiveIdText),
    }),
  ]),
});

const CheckedCompleteInput = z.object({
  objectiveId: ObjectiveIdText,
  note: z.string(),
  proofs: z.array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("upload"), file: FileRefText, waveform: z.array(z.int()).nullable() }),
      z.object({ type: z.literal("link"), url: z.string() }),
      z.object({ type: z.literal("note"), text: z.string() }),
    ]),
  ),
});

/** Sends a file, or the part of it the player asked for. Seeking needs the parts. */
async function sendFile(deps: ProofDependencies, proof: FileProof, header: string | undefined): Promise<Response> {
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-cache",
    "Content-Type": contentTypeOf(proof),
    "Content-Disposition": `${proof.type === "archive" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(proof.originalName)}`,
    "X-Content-Type-Options": "nosniff",
  });
  const range = parseRange(header, proof.size);
  switch (range.type) {
    case "unsatisfiable":
      headers.set("Content-Range", `bytes */${proof.size}`);
      return new Response(null, { status: 416, headers });
    case "whole": {
      headers.set("Content-Length", String(proof.size));
      return respond(await deps.storage.read(proof.file), 200, headers);
    }
    case "part": {
      headers.set("Content-Length", String(range.last - range.first + 1));
      headers.set("Content-Range", `bytes ${range.first}-${range.last}/${proof.size}`);
      return respond(await deps.storage.read(proof.file, range), 206, headers);
    }
  }
}

/**
 * What one download holds: every record, then its share of the proof. A file that is gone from the storage is listed
 * at the end, because a download that always failed over it would be worse.
 */
async function* exportedFiles({ storage }: ProofDependencies, data: string, files: readonly ExportedFile[]): AsyncGenerator<TarFile> {
  yield textFile("data.json", data);
  const missing: string[] = [];
  for (const { file, path, size } of files) {
    const content = await storage.read(file);
    if (content === null) missing.push(path);
    else yield { path, size, content };
  }
  if (missing.length > 0) yield textFile("missing.txt", `These files are gone from the storage:\n${missing.join("\n")}\n`);
}

function textFile(path: string, text: string): TarFile {
  const content = new Blob([text]);
  return { path, size: content.size, content: content.stream() };
}

function respond(content: Bytes | null, status: number, headers: Headers): Response {
  if (content === null) throw new Error("A stored proof has no file");
  return new Response(toStream(content), { status, headers });
}

function refuse(context: Context, error: ErrorCode): Response {
  return context.json({ error }, statusFor(error));
}

function statusFor(error: ErrorCode): 400 | 401 | 404 | 409 | 413 | 500 {
  switch (error) {
    case "archive_unreadable":
    case "entry_too_long":
    case "file_empty":
    case "file_name_invalid":
    case "file_type_not_accepted":
    case "invalid_link":
    case "invalid_request":
    case "invalid_tempo":
    case "invalid_waveform":
    case "list_too_long":
    case "list_too_short":
    case "note_too_long":
    case "picked_link_expired":
    case "proof_required":
    case "proof_type_not_accepted":
    case "title_required":
    case "title_too_long":
    case "waits_in_circle":
      return 400;
    case "signed_out":
      return 401;
    case "not_found":
    case "objective_unknown":
    case "stage_unknown":
    case "track_unknown":
      return 404;
    case "file_too_large":
    case "picked_file_too_large":
      return 413;
    case "already_completed":
    case "breaks_menu_rules":
    case "changed_elsewhere":
    case "needed_for_menus":
    case "no_spins_left":
    case "not_on_menu":
    case "objective_done":
    case "objective_unavailable":
    case "upload_unknown":
    case "week_closed":
      return 409;
    case "not_enough_objectives":
    case "server_error":
      return 500;
  }
}

/** JSON only, so a form on another website can't change anything without the browser asking first. */
async function body(context: Context): Promise<unknown> {
  if (context.req.header("Content-Type")?.split(";")[0]?.trim() !== "application/json") return undefined;
  try {
    return await context.req.json();
  } catch {
    return undefined;
  }
}

function objectiveId(text: string): ObjectiveId | null {
  const result = ObjectiveIdText.safeParse(text);
  return result.success ? result.data : null;
}

function objectiveView({ id, title, kind, size, acceptedProofs, trackStep }: Objective): ObjectiveView {
  return { id, title, kind, size, acceptedProofs: [...acceptedProofs], step: trackStep };
}

function trackView({ track, steps }: TrackProgress): TrackView {
  const { id, title, kind, status } = track;
  return { id, title, kind, isCurrent: status === "current", steps: steps.map(({ step, done }) => ({ step, done })) };
}

function fileView(proof: FileProof): FileView {
  const details = { file: proof.file, name: proof.originalName, size: proof.size };
  switch (proof.type) {
    case "audio":
      return { type: "audio", waveform: proof.waveform === null ? null : [...proof.waveform], ...details };
    case "archive":
      return { type: "archive", entries: [...proof.entries], ...details };
    case "document":
      return { type: "document", isImage: contentTypeOf(proof).startsWith("image/"), ...details };
  }
}

function proofView(proof: Proof): ProofView {
  if (isFileProof(proof)) return fileView(proof);
  return proof.type === "link" ? { type: "link", url: proof.url } : { type: "note", text: proof.text };
}

function historyView(weeks: readonly HistoryWeek[]): HistoryView {
  return {
    weeks: weeks.map(({ week, days, completions }) => ({
      id: week.id,
      status: week.status,
      monday: days.monday,
      sunday: days.sunday,
      completions: completions.map(({ completion: { id, objectiveId, title, kind, note, proofs }, step }) => ({
        id, objectiveId, title, kind, note, proofs: proofs.map(proofView),
        track: step === null ? null : { id: step.track.id, title: step.track.title, step: step.step },
      })),
    })),
  };
}

function roadmapView({ stages, anyWeek, removed }: RoadmapOverview): RoadmapView {
  return {
    stages: stages.map(({ milestone: { id, title, note }, status, steps }) => ({
      id, title, note, status,
      steps: steps.map(({ objective, waitsFor, prerequisites }) => ({
        objective: objectiveView(objective),
        isDone: objective.progress === "done",
        isOptional: objective.optional,
        waitsFor: waitsFor.map((each) => each.title),
        prerequisites: [...prerequisites],
      })),
    })),
    anyWeek: anyWeek.map(objectiveView),
    removed: removed.map(objectiveView),
  };
}

function spinnersView(spinners: readonly SpinnerOverview[]): SpinnersView {
  return {
    spinners: spinners.map(({ type, lists, spin: last, today, left }) => ({
      type,
      ideas: [...lists.ideas],
      twists: [...lists.twists],
      spin: last === null ? null : { day: last.day, idea: last.idea, tempo: last.tempo, twist: last.twist },
      today,
      left,
    })),
  };
}

function exportView({ parts }: Export): ExportView {
  return { parts: parts.map((files) => ({ files: files.length, size: files.reduce((sum, each) => sum + each.size, 0) })) };
}

function thisWeekView({ week, days, standing, menu, onTheSide, tracks, releases, year }: ThisWeek): ThisWeekView {
  return {
    id: week.id,
    status: week.status,
    monday: days.monday,
    sunday: days.sunday,
    ableton: standing,
    menu: menu.map((item) => ({
      ...objectiveView(item.objective),
      title: item.title,
      completed: item.completed,
      alsoFinishes: item.alsoFinishes.map((each) => each.title),
    })),
    onTheSide: onTheSide.map(objectiveView),
    tracks: tracks.map(trackView),
    releases,
    year: { year: year.year, weeks: year.weeks.map(({ id, status }) => ({ id, status })) },
  };
}
