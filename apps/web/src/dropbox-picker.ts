import { pickedLimit, type PickInput } from "@one-thing/api/contract";
import { z } from "zod";
import { api } from "./api.ts";

export type PickedFile = PickInput & { readonly size: number };

const Picked = z.array(z.object({ name: z.string(), link: z.string(), bytes: z.int() }));

type Chooser = {
  readonly choose: (options: {
    readonly success: (files: unknown) => void;
    /** A link that opens the file itself for a few hours. The server copies the file right away. */
    readonly linkType: "direct";
    readonly multiselect: boolean;
    readonly extensions: readonly string[];
    readonly sizeLimit: number;
  }) => void;
};
declare global {
  interface Window {
    /** Dropbox's own script adds this. */
    readonly Dropbox?: Chooser;
  }
}

/** Loads Dropbox's file picker. Returns false where files can't be picked, such as in the version for one computer. */
export async function preparePicker(): Promise<boolean> {
  const answer = await api.picker();
  if (!answer.ok || answer.value.appKey === null) return false;
  addScript(answer.value.appKey);
  return true;
}

function addScript(appKey: string): void {
  // Dropbox looks for this ID to find the key.
  if (document.getElementById("dropboxjs") !== null) return;
  const script = document.createElement("script");
  script.id = "dropboxjs";
  script.dataset["appKey"] = appKey;
  script.src = "https://www.dropbox.com/static/api/2/dropins.js";
  // Lets the next objective that is opened try again.
  script.addEventListener("error", () => {
    script.remove();
  });
  document.head.append(script);
}

/** Opens the picker. Has to be called while handling a click, or the browser blocks its window. Returns false if it isn't there. */
export function pickFiles(extensions: readonly string[], onPicked: (files: readonly PickedFile[]) => void): boolean {
  if (window.Dropbox === undefined) return false;
  window.Dropbox.choose({
    success: (files) => {
      onPicked(Picked.parse(files).map(({ name, link, bytes }) => ({ name, link, size: bytes })));
    },
    linkType: "direct",
    multiselect: true,
    extensions,
    sizeLimit: pickedLimit,
  });
  return true;
}
