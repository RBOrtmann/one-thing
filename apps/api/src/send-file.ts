import { toStream } from "@one-thing/adapters";
import { contentTypeOf, type Bytes, type FileProof, type ProofStorage } from "@one-thing/domain";
import { parseRange } from "./range.ts";

/** Sends a file, or the part of it the player asked for. Seeking needs the parts. */
export async function sendFile(deps: { readonly storage: Pick<ProofStorage, "read"> }, proof: FileProof, header: string | undefined): Promise<Response> {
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

function respond(content: Bytes | null, status: number, headers: Headers): Response {
  if (content === null) throw new Error("A stored proof has no file");
  return new Response(toStream(content), { status, headers });
}
