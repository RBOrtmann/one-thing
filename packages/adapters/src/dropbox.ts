import type { ByteRange, Bytes, FileRef, ProofStorage } from "@one-thing/domain";
import { z } from "zod";

export type DropboxSettings = {
  readonly appKey: string;
  /** Lets the app back into its own folder. A secret: it must never reach the browser. */
  readonly refreshToken: string;
};

type Options = {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
  /** How much of a file is sent at a time, and so how much is held in memory. */
  readonly partSize?: number;
  readonly wait?: (seconds: number) => Promise<void>;
};

const longestWait = 30;
const waitFor = (seconds: number): Promise<void> => new Promise((resolve) => {
  setTimeout(resolve, seconds * 1000);
});

const Token = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() });
const Session = z.object({ session_id: z.string().min(1) });
const Failure = z.object({ error_summary: z.string() });

/** Keeps proof files in the app's own Dropbox folder. */
export class DropboxProofStorage implements ProofStorage {
  readonly #settings: DropboxSettings;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #partSize: number;
  readonly #wait: (seconds: number) => Promise<void>;
  #token: { readonly value: string; readonly until: number } | null = null;

  constructor(
    settings: DropboxSettings,
    { fetch: send = (...input) => fetch(...input), now = Date.now, partSize = 8 * 1024 * 1024, wait = waitFor }: Options = {},
  ) {
    this.#settings = settings;
    this.#fetch = send;
    this.#now = now;
    this.#partSize = partSize;
    this.#wait = wait;
  }

  /** Dropbox shows the file only after the last request, so a save that breaks off leaves nothing. */
  async save(file: FileRef, content: Bytes): Promise<void> {
    const commit = { path: pathOf(file), mode: "add", mute: true };
    let cursor: { readonly session_id: string; readonly offset: number } | null = null;
    for await (const { part, isLast } of inParts(content, this.#partSize)) {
      if (cursor === null) {
        if (isLast) {
          await this.#content("files/upload", commit, part);
          return;
        }
        const started = await this.#content("files/upload_session/start", {}, part);
        cursor = { session_id: Session.parse(await started.json()).session_id, offset: part.length };
      } else {
        await (isLast
          ? this.#content("files/upload_session/finish", { cursor, commit }, part)
          : this.#content("files/upload_session/append_v2", { cursor }, part));
        cursor = { session_id: cursor.session_id, offset: cursor.offset + part.length };
      }
    }
  }

  async read(file: FileRef, range?: ByteRange): Promise<Bytes | null> {
    const answer = await this.#send("https://content.dropboxapi.com/2/files/download", {
      "Dropbox-API-Arg": JSON.stringify({ path: pathOf(file) }),
      ...(range === undefined ? {} : { Range: `bytes=${range.first}-${range.last}` }),
    });
    if (await isMissing(answer)) return null;
    // A server may answer a range that covers the whole file with the whole file.
    const isWhole = range === undefined || (range.first === 0 && answer.headers.get("Content-Length") === String(range.last + 1));
    const isExpected = answer.status === 200 ? isWhole : answer.status === 206 && range !== undefined;
    if (!isExpected || answer.body === null) throw await problem(answer);
    return answer.body;
  }

  async remove(file: FileRef): Promise<void> {
    const answer = await this.#send(
      "https://api.dropboxapi.com/2/files/delete_v2",
      { "Content-Type": "application/json" },
      JSON.stringify({ path: pathOf(file) }),
    );
    if (!answer.ok && !(await isMissing(answer))) throw await problem(answer);
  }

  async #content(endpoint: string, details: object, body: Uint8Array<ArrayBuffer>): Promise<Response> {
    const answer = await this.#send(
      `https://content.dropboxapi.com/2/${endpoint}`,
      { "Dropbox-API-Arg": JSON.stringify(details), "Content-Type": "application/octet-stream" },
      body,
    );
    if (!answer.ok) throw await problem(answer);
    return answer;
  }

  async #send(url: string, headers: Record<string, string>, body?: string | Uint8Array<ArrayBuffer>): Promise<Response> {
    const attempt = async (): Promise<Response> =>
      this.#fetch(url, {
        method: "POST",
        headers: { ...headers, Authorization: `Bearer ${await this.#accessToken()}` },
        ...(body === undefined ? {} : { body }),
      });
    let answer = await attempt();
    // Dropbox did nothing with a request it was too busy for, so sending it again is safe.
    for (let tries = 1; answer.status === 429 && tries < 4; tries += 1) {
      const seconds = Number(answer.headers.get("Retry-After") ?? tries);
      if (!(seconds >= 0 && seconds <= longestWait)) return answer;
      await answer.body?.cancel();
      await this.#wait(seconds);
      answer = await attempt();
    }
    if (answer.status !== 401) return answer;
    // Dropbox can end a token early. A new one settles whether that was the problem.
    await answer.body?.cancel();
    this.#token = null;
    return attempt();
  }

  async #accessToken(): Promise<string> {
    if (this.#token !== null && this.#token.until > this.#now()) return this.#token.value;
    const answer = await this.#fetch("https://api.dropboxapi.com/oauth2/token", {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "refresh_token", refresh_token: this.#settings.refreshToken, client_id: this.#settings.appKey,
      }),
    });
    if (!answer.ok) throw new Error(`Dropbox refused the app's sign-in (${answer.status})`);
    const { access_token: value, expires_in: seconds } = Token.parse(await answer.json());
    this.#token = { value, until: this.#now() + (seconds - 60) * 1000 };
    return value;
  }
}

/** A FileRef has only letters, digits, dashes and underscores, so it can't point outside the folder. */
const pathOf = (file: FileRef): string => `/proof/${file}`;

async function isMissing(answer: Response): Promise<boolean> {
  if (answer.status !== 409) return false;
  const failure = Failure.safeParse(await answer.clone().json());
  return failure.success && /^path(?:_lookup)?\/not_found\//.test(failure.data.error_summary);
}

async function problem(answer: Response): Promise<Error> {
  return new Error(`Dropbox answered ${answer.status}: ${(await answer.text()).slice(0, 200)}`);
}

/** Splits content into parts of exactly `size` bytes, except for the last. Empty content is one empty part. */
async function* inParts(content: Bytes, size: number): AsyncGenerator<{ part: Uint8Array<ArrayBuffer>; isLast: boolean }> {
  let part = new Uint8Array(size);
  let filled = 0;
  for await (const chunk of content) {
    let rest = chunk;
    while (rest.length > 0) {
      if (filled === size) {
        yield { part, isLast: false };
        part = new Uint8Array(size);
        filled = 0;
      }
      const taken = rest.subarray(0, size - filled);
      part.set(taken, filled);
      filled += taken.length;
      rest = rest.subarray(taken.length);
    }
  }
  yield { part: part.slice(0, filled), isLast: true };
}
