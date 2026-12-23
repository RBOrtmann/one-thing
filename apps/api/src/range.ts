import type { ByteRange } from "@one-thing/domain";

export type RequestedRange =
  | { readonly type: "whole" }
  | ({ readonly type: "part" } & ByteRange)
  | { readonly type: "unsatisfiable" };

/** Reads a `Range` header. Anything but one plain byte range is ignored, which the standard allows. */
export function parseRange(header: string | undefined, size: number): RequestedRange {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  const [, start = "", end = ""] = match ?? [];
  if (start === "" && end === "") return { type: "whole" };

  if (start === "") {
    const length = Math.min(Number(end), size);
    return length === 0 ? { type: "unsatisfiable" } : { type: "part", first: size - length, last: size - 1 };
  }
  const first = Number(start);
  const last = end === "" ? size - 1 : Math.min(Number(end), size - 1);
  if (end !== "" && Number(end) < first) return { type: "whole" };
  return first >= size ? { type: "unsatisfiable" } : { type: "part", first, last };
}
