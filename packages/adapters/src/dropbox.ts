import type { ByteRange, Bytes, FileRef, ProofStorage } from "@one-thing/domain";
import { z } from "zod";
import { toStream } from "./streams.ts";

export type DropboxSettings = {
  readonly appKey: string;
  /** Lets the app back into its own folder. A secret: it must never reach the browser. */
  readonly refreshToken: string;
};

type Options = {
  readonly fetch?: typeof fetch;
  readonly now?: () => number;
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
  readonly #wait: (seconds: number) => Promise<void>;
  #token: { readonly value: string; readonly until: number } | null = null;

  constructor(
    settings: DropboxSettings,
    { fetch: send = (...input) => fetch(...input), now = Date.now, wait = waitFor }: Options = {},
  ) {
    this.#settings = settings;
    this.#fetch = send;
    this.#now = now;
    this.#wait = wait;
  }

  /**
   * Dropbox shows the file only after the last request, so a save that breaks off leaves nothing. That request is also
   * the one Dropbox may be too busy for when several files arrive at once, and it can be sent again.
   */
  async save(file: FileRef, content: Bytes, size: number): Promise<void> {
    const started = await this.#fetch("https://content.dropboxapi.com/2/files/upload_session/start", streaming({
      method: "POST",
      headers: { ...contentHeaders({}), Authorization: `Bearer ${await this.#accessToken()}` },
      body: toStream(content),
    }));
    if (started.status === 401) this.#token = null;
    if (!started.ok) throw await problem(started);
    const { session_id } = Session.parse(await started.json());
    // Dropbox refuses this if it didn't get exactly `size` bytes.
    const finished = await this.#send(
      "https://content.dropboxapi.com/2/files/upload_session/finish",
      contentHeaders({ cursor: { session_id, offset: size }, commit: { path: pathOf(file), mode: "add", mute: true } }),
    );
    if (!finished.ok) throw await problem(finished);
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

  async #send(url: string, headers: Record<string, string>, body?: string): Promise<Response> {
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

const contentHeaders = (details: object): Record<string, string> => ({
  "Dropbox-API-Arg": JSON.stringify(details), "Content-Type": "application/octet-stream",
});

/** Node needs to be told that the answer comes only after everything was sent. Cloudflare ignores it. */
const streaming = (request: RequestInit): RequestInit & { duplex: "half" } => ({ ...request, duplex: "half" });

async function isMissing(answer: Response): Promise<boolean> {
  if (answer.status !== 409) return false;
  const failure = Failure.safeParse(await answer.clone().json());
  return failure.success && /^path(?:_lookup)?\/not_found\//.test(failure.data.error_summary);
}

async function problem(answer: Response): Promise<Error> {
  return new Error(`Dropbox answered ${answer.status}: ${(await answer.text()).slice(0, 200)}`);
}
