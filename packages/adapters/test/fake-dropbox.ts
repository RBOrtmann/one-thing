import { z } from "zod";

const Commit = z.strictObject({ path: z.string().startsWith("/"), mode: z.literal("add"), mute: z.literal(true) });
const Cursor = z.strictObject({ session_id: z.string(), offset: z.int() });

/** Answers like Dropbox's API, as far as proof files need it, and refuses what Dropbox would refuse. */
export class FakeDropbox {
  readonly files = new Map<string, Buffer>();
  readonly calls: string[] = [];
  signIns = 0;
  /** What to answer instead, for the next request to this endpoint. */
  readonly failures = new Map<string, Response>();
  readonly #sessions = new Map<string, Buffer>();
  #token = "";

  /** Ends the current token early, as Dropbox may. */
  endToken(): void {
    this.#token = "ended";
  }

  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const endpoint = new URL(request.url).pathname.replace(/^\/2\//, "");
    this.calls.push(endpoint);
    const failure = this.failures.get(endpoint);
    if (failure !== undefined) {
      this.failures.delete(endpoint);
      return failure;
    }
    if (endpoint === "/oauth2/token") return this.#signIn(new URLSearchParams(await request.text()));
    if (request.headers.get("Authorization") !== `Bearer ${this.#token}`) {
      return Response.json({ error_summary: "expired_access_token/" }, { status: 401 });
    }
    const body = Buffer.from(await request.arrayBuffer());
    if (endpoint === "files/delete_v2") {
      const { path } = z.strictObject({ path: z.string() }).parse(JSON.parse(body.toString()));
      return this.files.delete(path) ? Response.json({}) : conflict("path_lookup/not_found/");
    }
    return this.#content(endpoint, JSON.parse(request.headers.get("Dropbox-API-Arg") ?? "null"), body, request.headers.get("Range"));
  };

  #signIn(form: URLSearchParams): Response {
    if (form.get("refresh_token") !== "refresh" || form.get("client_id") !== "app-key" || form.get("grant_type") !== "refresh_token") {
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    }
    this.signIns += 1;
    this.#token = `token-${this.signIns}`;
    return Response.json({ access_token: this.#token, token_type: "bearer", expires_in: 14_400 });
  }

  #content(endpoint: string, details: unknown, body: Buffer, range: string | null): Response {
    switch (endpoint) {
      case "files/upload":
        return this.#commit(Commit.parse(details).path, body);
      case "files/upload_session/start": {
        z.strictObject({}).parse(details);
        const id = `session-${this.#sessions.size}`;
        this.#sessions.set(id, body);
        return Response.json({ session_id: id });
      }
      case "files/upload_session/append_v2": {
        const { cursor } = z.strictObject({ cursor: Cursor }).parse(details);
        const joined = this.#join(cursor, body);
        if (joined === null) return conflict("incorrect_offset/");
        this.#sessions.set(cursor.session_id, joined);
        return Response.json(null);
      }
      case "files/upload_session/finish": {
        const { cursor, commit } = z.strictObject({ cursor: Cursor, commit: Commit }).parse(details);
        const joined = this.#join(cursor, body);
        return joined === null ? conflict("lookup_failed/incorrect_offset/") : this.#commit(commit.path, joined);
      }
      case "files/download": {
        const file = this.files.get(z.strictObject({ path: z.string() }).parse(details).path);
        if (file === undefined) return conflict("path/not_found/");
        const [, first, last] = /^bytes=(\d+)-(\d+)$/.exec(range ?? "") ?? [];
        return first === undefined
          ? new Response(new Uint8Array(file))
          : new Response(new Uint8Array(file.subarray(Number(first), Number(last) + 1)), { status: 206 });
      }
      default:
        return new Response("Unknown endpoint", { status: 404 });
    }
  }

  #join(cursor: z.infer<typeof Cursor>, body: Buffer): Buffer | null {
    const sent = this.#sessions.get(cursor.session_id);
    return sent?.length === cursor.offset ? Buffer.concat([sent, body]) : null;
  }

  #commit(path: string, content: Buffer): Response {
    if (this.files.has(path)) return conflict("path/conflict/file/");
    this.files.set(path, content);
    return Response.json({ size: content.length });
  }
}

const conflict = (summary: string): Response => Response.json({ error_summary: `${summary}..`, error: {} }, { status: 409 });
