import {
  CompletedView, Done, ErrorView, ExportView, FileView, HistoryView, NotificationsView, PickerView, RoadmapView, ShareView, SpinnersView, SwapOptionsView, ThisWeekView, type CompleteInput, type DeviceInput, type ErrorCode, type LetItRestInput,
  type NoteInput, type ObjectiveInput, type OrderInput, type PickInput, type PickUpInput, type RestLongerInput, type SpinnerListsInput, type SpinnerType, type StartTrackInput,
} from "@one-thing/api/contract";
import type { z } from "zod";
import { noteSignedOut } from "./signed-out.ts";

export type Answer<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ErrorCode | "unreachable" };

/** Without this, Cloudflare answers an expired sign-in by sending the request to its sign-in page, which fails. */
const background = { "X-Requested-With": "XMLHttpRequest" };
/** Cloudflare's own answer, which isn't JSON, or the API's. */
const signedOut = 401;

async function send<T>(schema: z.ZodType<T>, path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<Answer<T>> {
  try {
    const response = await fetch(`/api${path}`, {
      method,
      ...(signal === undefined ? {} : { signal }),
      ...(body === undefined
        ? { headers: background }
        : { headers: { ...background, "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    noteSignedOut(response.status === signedOut);
    if (response.status === signedOut) return { ok: false, error: "signed_out" };
    const answer: unknown = await response.json();
    return response.ok
      ? { ok: true, value: schema.parse(answer) }
      : { ok: false, error: ErrorView.parse(answer).error };
  } catch (error) {
    if (signal?.aborted !== true) console.error(error);
    return { ok: false, error: "unreachable" };
  }
}

/** Sends one file. XMLHttpRequest is used because fetch can't report how much has been sent. */
function upload(file: File, onProgress: (share: number) => void, signal: AbortSignal): Promise<Answer<FileView>> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    const fail = () => {
      resolve({ ok: false, error: "unreachable" });
    };
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    });
    request.addEventListener("error", fail);
    request.addEventListener("abort", fail);
    request.addEventListener("load", () => {
      noteSignedOut(request.status === signedOut);
      if (request.status === signedOut) {
        resolve({ ok: false, error: "signed_out" });
        return;
      }
      try {
        const answer: unknown = JSON.parse(request.responseText);
        resolve(
          request.status === 200
            ? { ok: true, value: FileView.parse(answer) }
            : { ok: false, error: ErrorView.parse(answer).error },
        );
      } catch (error) {
        console.error(error);
        fail();
      }
    });
    signal.addEventListener("abort", () => {
      request.abort();
    });
    request.open("POST", `/api/uploads?name=${encodeURIComponent(file.name)}`);
    for (const [name, value] of Object.entries(background)) request.setRequestHeader(name, value);
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.send(file);
  });
}

export const fileAddress = (file: string): string => `/api/files/${encodeURIComponent(file)}`;

/** The content of a stored file, or null if it can't be fetched. */
async function content(file: string, signal: AbortSignal): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(fileAddress(file), { headers: background, signal });
    return response.ok ? await response.arrayBuffer() : null;
  } catch (error) {
    if (!signal.aborted) console.error(error);
    return null;
  }
}

export const api = {
  upload,
  content,
  picker: () => send(PickerView, "/picker"),
  pick: (input: PickInput, signal: AbortSignal) => send(FileView, "/uploads/picked", "POST", input, signal),
  roadmap: () => send(RoadmapView, "/roadmap"),
  spinners: () => send(SpinnersView, "/spinners"),
  spin: (type: SpinnerType) => send(Done, "/spins", "POST", { type }),
  editSpinner: (type: SpinnerType, input: SpinnerListsInput) => send(Done, `/spinners/${type}`, "PUT", input),
  export: () => send(ExportView, "/export"),
  setShared: (completion: string, shared: boolean) => send(ShareView, `/completions/${encodeURIComponent(completion)}/shared`, "PUT", { shared }),
  editNote: (completion: string, input: NoteInput) => send(Done, `/completions/${encodeURIComponent(completion)}/note`, "PUT", input),
  history: () => send(HistoryView, "/history"),
  complete: (input: CompleteInput) => send(CompletedView, "/completions", "POST", input),
  thisWeek: () => send(ThisWeekView, "/this-week"),
  swapOptions: (id: string) => send(SwapOptionsView, `/menu/${encodeURIComponent(id)}/options`),
  swap: (replaced: string, replacement: string) => send(Done, "/menu/swap", "POST", { replaced, replacement }),
  rename: (id: string, title: string) => send(Done, `/objectives/${encodeURIComponent(id)}`, "PATCH", { title }),
  addObjective: (input: ObjectiveInput) => send(Done, "/objectives", "POST", input),
  editObjective: (id: string, input: ObjectiveInput) => send(Done, `/objectives/${encodeURIComponent(id)}`, "PUT", input),
  setRemoved: (id: string, removed: boolean) => send(Done, `/objectives/${encodeURIComponent(id)}/removed`, "PUT", { removed }),
  reorder: (input: OrderInput) => send(Done, "/roadmap/order", "PUT", input),
  startTrack: (input: StartTrackInput) => send(Done, "/tracks", "POST", input),
  chooseTrack: (id: string | null) => send(Done, "/tracks/current", "PUT", { id }),
  letItRest: (input: LetItRestInput) => send(Done, "/rests", "POST", input),
  restLonger: (id: string, input: RestLongerInput) => send(Done, `/rests/${encodeURIComponent(id)}`, "PUT", input),
  letItGo: (id: string) => send(Done, `/rests/${encodeURIComponent(id)}`, "DELETE"),
  pickUp: (id: string, input: PickUpInput) => send(Done, `/rests/${encodeURIComponent(id)}/picked-up`, "POST", input),
  notifications: () => send(NotificationsView, "/notifications"),
  addDevice: (input: DeviceInput) => send(Done, "/notifications/devices", "POST", input),
  renameTrack: (id: string, title: string) => send(Done, `/tracks/${encodeURIComponent(id)}`, "PATCH", { title }),
};
