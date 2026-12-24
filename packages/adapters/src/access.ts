import { z } from "zod";

export type AccessSettings = {
  /** Where my Cloudflare team signs in, such as `https://my-team.cloudflareaccess.com`. */
  readonly team: string;
  /** The tag of the Access application that guards this app. */
  readonly audience: string;
};

type Options = { readonly fetch?: typeof fetch; readonly now?: () => number };

const Header = z.object({ alg: z.literal("RS256"), kid: z.string().min(1) });
const Claims = z.object({
  iss: z.string(),
  aud: z.array(z.string()),
  email: z.email(),
  exp: z.number(),
  nbf: z.number(),
  type: z.literal("app"),
});
const Keys = z.object({ keys: z.array(z.object({ kid: z.string().min(1), kty: z.literal("RSA"), n: z.string(), e: z.string() })) });

const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
/** Clocks can differ a little. */
const leeway = 60;
const minute = 60_000;

/** Reads who signed in from the token that Cloudflare Access adds to every request, after checking that Cloudflare signed it. */
export class AccessSignIn {
  readonly #settings: AccessSettings;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  #keys: { readonly byId: ReadonlyMap<string, CryptoKey>; readonly loadedAt: number } | null = null;

  constructor(settings: AccessSettings, { fetch: send = (...input) => fetch(...input), now = Date.now }: Options = {}) {
    this.#settings = settings;
    this.#fetch = send;
    this.#now = now;
  }

  /** The email address of whoever signed in, or null if the token is missing or anything about it is wrong. */
  async emailFrom(request: Request): Promise<string | null> {
    const parts = request.headers.get("Cf-Access-Jwt-Assertion")?.split(".") ?? [];
    const [header = "", claims = "", signature = ""] = parts;
    const head = Header.safeParse(jsonFrom(header));
    const signed = bytesFrom(signature);
    if (parts.length !== 3 || !head.success || signed === null) return null;
    const key = await this.#key(head.data.kid);
    if (key === null) return null;
    if (!(await crypto.subtle.verify(algorithm, key, signed, new TextEncoder().encode(`${header}.${claims}`)))) return null;
    const checked = Claims.safeParse(jsonFrom(claims));
    if (!checked.success) return null;
    const { iss, aud, exp, nbf, email } = checked.data;
    const now = this.#now() / 1000;
    const isCurrent = now < exp + leeway && now > nbf - leeway;
    return iss === this.#settings.team && aud.includes(this.#settings.audience) && isCurrent ? email : null;
  }

  /** Cloudflare replaces its keys now and then, so an unknown one may be new. Asking once a minute is enough. */
  async #key(id: string): Promise<CryptoKey | null> {
    const known = this.#keys?.byId.get(id);
    if (known !== undefined) return known;
    if (this.#keys !== null && this.#now() - this.#keys.loadedAt < minute) return null;
    const answer = await this.#fetch(`${this.#settings.team}/cdn-cgi/access/certs`);
    if (!answer.ok) throw new Error(`Cloudflare Access didn't send its keys (${answer.status})`);
    const { keys } = Keys.parse(await answer.json());
    const byId = new Map(
      await Promise.all(
        keys.map(async ({ kid, kty, n, e }) =>
          [kid, await crypto.subtle.importKey("jwk", { kty, n, e }, algorithm, false, ["verify"])] as const),
      ),
    );
    this.#keys = { byId, loadedAt: this.#now() };
    return byId.get(id) ?? null;
  }
}

/** Decodes the URL-safe base64 that tokens use. */
function bytesFrom(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[\w-]+$/.test(text)) return null;
  try {
    return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));
  } catch {
    return null;
  }
}

function jsonFrom(text: string): unknown {
  const bytes = bytesFrom(text);
  if (bytes === null) return undefined;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}
