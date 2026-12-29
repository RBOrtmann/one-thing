import type { Device, Notifier, Nudge } from "@one-thing/domain";
import { z } from "zod";

type Bytes = Uint8Array<ArrayBuffer>;

const text = (value: string): Bytes => new TextEncoder().encode(value);
const encode = (bytes: Bytes): string => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const decode = (value: string): Bytes =>
  Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (each) => each.charCodeAt(0));

function join(...parts: readonly Bytes[]): Bytes {
  const all = new Uint8Array(parts.reduce((sum, each) => sum + each.length, 0));
  let place = 0;
  for (const part of parts) {
    all.set(part, place);
    place += part.length;
  }
  return all;
}

const curve = { name: "ECDH", namedCurve: "P-256" } as const;
const signing = { name: "ECDSA", namedCurve: "P-256" } as const;
/** 32 bytes, as unpadded base64url. */
const Coordinate = z.string().regex(/^[\w-]{43}$/);

/** The app's own key pair as JSON. Push services know the app by it, and refuse messages that it didn't sign. */
export const PushKey = z
  .string()
  .transform((value, context): unknown => {
    try {
      return JSON.parse(value);
    } catch {
      context.addIssue({ code: "custom", message: "invalid JSON" });
      return z.NEVER;
    }
  })
  .pipe(z.object({ kty: z.literal("EC"), crv: z.literal("P-256"), x: Coordinate, y: Coordinate, d: Coordinate }));
export type PushKey = z.output<typeof PushKey>;

/** The half that a browser needs to accept messages from this app. It isn't a secret. */
export const publicPushKey = ({ x, y }: PushKey): string => encode(join(Uint8Array.of(4), decode(x), decode(y)));

type Settings = {
  readonly key: PushKey;
  /** An address that says who sends the messages. The standard asks for one. */
  readonly contact: string;
};
type Options = { readonly fetch?: typeof fetch; readonly now?: () => Date };

const hour = 3600;
const patience = 10_000;

/** Sends notifications through the push service of each browser, in the way every one of them supports. */
export class WebPushNotifier implements Notifier {
  readonly #settings: Settings;
  readonly #fetch: typeof fetch;
  readonly #now: () => Date;

  constructor(settings: Settings, options: Options = {}) {
    this.#settings = settings;
    this.#fetch = options.fetch ?? ((...request) => fetch(...request));
    this.#now = options.now ?? (() => new Date());
  }

  async send(device: Device, { hours, ...nudge }: Nudge): Promise<"sent" | "gone" | "failed"> {
    try {
      const response = await this.#fetch(device.address, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(patience),
        headers: {
          Authorization: await this.#signature(new URL(device.address).origin),
          "Content-Encoding": "aes128gcm",
          "Content-Type": "application/octet-stream",
          TTL: String(hours * hour),
          // A repeated message replaces the first one if that is still waiting. This may be 32 characters at most, and has to be valid base64url, which has no texts of 9 characters.
          Topic: nudge.rest === null ? "thisweek" : nudge.rest.replaceAll("-", "").slice(0, 32),
        },
        body: await encrypted(text(JSON.stringify(nudge)), decode(device.publicKey), decode(device.secret)),
      });
      if (response.ok) return "sent";
      if (response.status === 404 || response.status === 410) return "gone";
      console.error(`A push service answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
    } catch (error) {
      console.error(error);
    }
    return "failed";
  }

  /** Proves that the message is from this app (RFC 8292). */
  async #signature(audience: string): Promise<string> {
    const { key, contact } = this.#settings;
    const expires = Math.floor(this.#now().getTime() / 1000) + 12 * hour;
    const claims = [{ typ: "JWT", alg: "ES256" }, { aud: audience, exp: expires, sub: contact }];
    const content = claims.map((each) => encode(text(JSON.stringify(each)))).join(".");
    const secret = await crypto.subtle.importKey("jwk", key, signing, false, ["sign"]);
    const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, secret, text(content));
    return `vapid t=${content}.${encode(new Uint8Array(signature))}, k=${publicPushKey(key)}`;
  }
}

async function derive(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

/** Makes a message that only the device can read, not the push service in between (RFC 8291 and RFC 8188). */
async function encrypted(content: Bytes, devicePublic: Bytes, deviceSecret: Bytes): Promise<Bytes> {
  const pair = await crypto.subtle.generateKey(curve, true, ["deriveBits"]);
  const ownPublic = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const theirs = await crypto.subtle.importKey("raw", devicePublic, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, pair.privateKey, 256));

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const input = await derive(shared, deviceSecret, join(text("WebPush: info\0"), devicePublic, ownPublic), 32);
  const key = await crypto.subtle.importKey("raw", await derive(input, salt, text("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await derive(input, salt, text("Content-Encoding: nonce\0"), 12);
  // The 2 marks the end of the last, and only, record.
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(content, Uint8Array.of(2))));
  const recordSize = Uint8Array.of(0, 0, 16, 0);
  return join(salt, recordSize, Uint8Array.of(ownPublic.length), ownPublic, sealed);
}
