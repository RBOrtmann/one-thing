import { uploadLimit, type FileView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import type { PickedFile } from "../dropbox-picker.ts";
import { measureWaveform } from "../waveform.ts";

export type UploadState =
  | { readonly type: "sending"; readonly share: number }
  /** The server is fetching it from Dropbox, and can't say how far it is. */
  | { readonly type: "copying" }
  | { readonly type: "stored"; readonly file: FileView; readonly waveform: number[] | null }
  | {
      readonly type: "failed";
      readonly error: Extract<Answer<unknown>, { ok: false }>["error"];
      /** Sending the same file again only helps if the file itself isn't the problem. */
      readonly canRetry: boolean;
    };

export type Upload = { readonly id: number; readonly source: File | PickedFile; readonly state: UploadState };

const helpedByRetry: ReadonlySet<string> = new Set(["unreachable", "server_error", "changed_elsewhere", "signed_out"]);
/** Twenty photos sent at once would only get in each other's way. */
const atOnce = 3;

/** Sends each file on its own, so one that fails doesn't affect the others. */
export function useUploads() {
  const [uploads, setUploads] = useState<readonly Upload[]>([]);
  const nextId = useRef(0);
  const running = useRef(new Map<number, AbortController>());
  const waiting = useRef<readonly Upload[]>([]);
  const busy = useRef(0);

  useEffect(() => {
    const controllers = running.current;
    return () => {
      waiting.current = [];
      for (const controller of controllers.values()) controller.abort();
    };
  }, []);

  const send = useCallback(async ({ id, source }: Upload) => {
    const change = (state: UploadState) => {
      setUploads((all) => all.map((each) => (each.id === id ? { ...each, state } : each)));
    };
    if (source instanceof File && source.size > uploadLimit) {
      change({ type: "failed", error: "file_too_large", canRetry: false });
      return;
    }
    const controller = new AbortController();
    running.current.set(id, controller);
    const answer = source instanceof File
      ? await api.upload(
          source,
          (share) => {
            change({ type: "sending", share });
          },
          controller.signal,
        )
      : await api.pick({ name: source.name, link: source.link }, controller.signal);
    if (!answer.ok) {
      running.current.delete(id);
      const canRetry = helpedByRetry.has(answer.error);
      change({ type: "failed", error: answer.error, canRetry });
      return;
    }
    const { file, type } = answer.value;
    const read = () => (source instanceof File ? source.arrayBuffer() : api.content(file, controller.signal));
    const waveform = type === "audio" ? await measureWaveform(source, read) : null;
    running.current.delete(id);
    change({ type: "stored", file: answer.value, waveform });
  }, []);

  const start = useCallback((added: readonly Upload[]) => {
    waiting.current = [...waiting.current, ...added];
    const work = async () => {
      busy.current += 1;
      for (let [next] = waiting.current; next !== undefined; [next] = waiting.current) {
        waiting.current = waiting.current.slice(1);
        await send(next);
      }
      busy.current -= 1;
    };
    for (let free = Math.min(atOnce - busy.current, added.length); free > 0; free -= 1) void work();
  }, [send]);

  const add = (files: readonly (File | PickedFile)[]) => {
    const added = files.map((source): Upload => {
      nextId.current += 1;
      return { id: nextId.current, source, state: firstState(source) };
    });
    setUploads((all) => [...all, ...added]);
    start(added);
  };
  const retry = (upload: Upload) => {
    setUploads((all) => all.map((each) => (each.id === upload.id ? { ...each, state: firstState(each.source) } : each)));
    start([upload]);
  };
  const remove = (upload: Upload) => {
    waiting.current = waiting.current.filter((each) => each.id !== upload.id);
    running.current.get(upload.id)?.abort();
    setUploads((all) => all.filter((each) => each.id !== upload.id));
  };
  return { uploads, add, retry, remove };
}

const firstState = (source: Upload["source"]): UploadState =>
  source instanceof File ? { type: "sending", share: 0 } : { type: "copying" };
