import { uploadLimit, type FileView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import { measureWaveform } from "../waveform.ts";

export type UploadState =
  | { readonly type: "sending"; readonly share: number }
  | { readonly type: "stored"; readonly file: FileView; readonly waveform: number[] | null }
  | {
      readonly type: "failed";
      readonly error: Extract<Answer<unknown>, { ok: false }>["error"];
      /** Sending the same file again only helps if the file itself isn't the problem. */
      readonly canRetry: boolean;
    };

export type Upload = { readonly id: number; readonly source: File; readonly state: UploadState };

const helpedByRetry: ReadonlySet<string> = new Set(["unreachable", "server_error", "changed_elsewhere", "signed_out"]);

/** Sends each file on its own, so one that fails doesn't affect the others. */
export function useUploads() {
  const [uploads, setUploads] = useState<readonly Upload[]>([]);
  const nextId = useRef(0);
  const running = useRef(new Map<number, AbortController>());

  useEffect(() => {
    const controllers = running.current;
    return () => {
      for (const controller of controllers.values()) controller.abort();
    };
  }, []);

  const send = useCallback(async (id: number, source: File) => {
    const change = (state: UploadState) => {
      setUploads((all) => all.map((each) => (each.id === id ? { ...each, state } : each)));
    };
    if (source.size > uploadLimit) {
      change({ type: "failed", error: "file_too_large", canRetry: false });
      return;
    }
    change({ type: "sending", share: 0 });
    const controller = new AbortController();
    running.current.set(id, controller);
    const answer = await api.upload(
      source,
      (share) => {
        change({ type: "sending", share });
      },
      controller.signal,
    );
    running.current.delete(id);
    if (!answer.ok) {
      const canRetry = helpedByRetry.has(answer.error);
      change({ type: "failed", error: answer.error, canRetry });
      return;
    }
    const waveform = answer.value.type === "audio" ? await measureWaveform(source) : null;
    change({ type: "stored", file: answer.value, waveform });
  }, []);

  const add = (files: readonly File[]) => {
    const added = files.map((source): Upload => {
      nextId.current += 1;
      return { id: nextId.current, source, state: { type: "sending", share: 0 } };
    });
    setUploads((all) => [...all, ...added]);
    for (const each of added) void send(each.id, each.source);
  };
  const retry = (upload: Upload) => void send(upload.id, upload.source);
  const remove = (upload: Upload) => {
    running.current.get(upload.id)?.abort();
    setUploads((all) => all.filter((each) => each.id !== upload.id));
  };
  return { uploads, add, retry, remove };
}
