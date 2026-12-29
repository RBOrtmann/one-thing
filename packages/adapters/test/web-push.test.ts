import { createDecipheriv, createECDH, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, verify } from "node:crypto";
import { parseDeviceAddress, parseOwnerId, parseRestId, type Device, type Nudge } from "@one-thing/domain";
import { describe, expect, test, vi } from "vitest";
import { publicPushKey, PushKey, WebPushNotifier } from "../src/index.ts";
import { must } from "./repository-contract.ts";

/** Reads a message the way a browser does, with Node's own cryptography instead of the app's. */
function decrypted(message: Buffer, privateKey: Buffer, secret: Buffer): string {
  const device = createECDH("prime256v1");
  device.setPrivateKey(privateKey);
  const salt = message.subarray(0, 16);
  const end = 21 + message.readUInt8(20);
  const sender = message.subarray(21, end);
  const derive = (from: Buffer, using: Buffer, info: Buffer, length: number) => Buffer.from(hkdfSync("sha256", from, using, info, length));
  const input = derive(device.computeSecret(sender), secret, Buffer.concat([Buffer.from("WebPush: info\0"), device.getPublicKey(), sender]), 32);
  const key = derive(input, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16);
  const decipher = createDecipheriv("aes-128-gcm", key, derive(input, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  decipher.setAuthTag(message.subarray(-16));
  const content = Buffer.concat([decipher.update(message.subarray(end, -16)), decipher.final()]);
  expect(content.at(-1)).toBe(2);
  return content.subarray(0, -1).toString();
}

const base64 = (text: string) => Buffer.from(text, "base64url");
const key = PushKey.parse(JSON.stringify(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" })));
const phone = createECDH("prime256v1");
phone.generateKeys();
const secret = randomBytes(16);
const device: Device = {
  ownerId: must(parseOwnerId("me")), address: must(parseDeviceAddress("https://web.push.apple.com/abc")),
  publicKey: phone.getPublicKey("base64url"), secret: secret.toString("base64url"),
};
const message = { rest: must(parseRestId("3f0c2a9e-7b41-4d0a-9c55-0123456789ab")), title: "Rain loop is ready", body: "Your ears are “fresh”." };
const nudge: Nudge = { ...message, hours: 24 };
const now = new Date("2027-01-12T23:00:00Z");

async function sent(answer: () => Promise<Response>, what = nudge) {
  const requests: Request[] = [];
  const notifier = new WebPushNotifier({ key, contact: "https://example.com" }, {
    now: () => now,
    fetch: (address, init) => {
      requests.push(new Request(address, init));
      return answer();
    },
  });
  return { outcome: await notifier.send(device, what), request: requests[0] };
}

test("the test itself can read the example message from RFC 8291", () => {
  const message = base64("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  expect(decrypted(message, base64("q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94"), base64("BTBZMqHH6r4Tts7J_aSIgg")))
    .toBe("When I grow up, I want to be a watermelon");
});

describe("web push", () => {
  test("sends a message only the device can read, signed with the app's key", async () => {
    const { outcome, request } = await sent(() => Promise.resolve(new Response(null, { status: 201 })));
    if (request === undefined) throw new Error("expected a request");
    expect(outcome).toBe("sent");
    expect(request.url).toBe(device.address);
    expect(request.headers.get("Content-Encoding")).toBe("aes128gcm");
    expect(request.headers.get("TTL")).toBe("86400");
    expect(request.headers.get("Topic")).toMatch(/^[\w-]{32}$/);
    const body = Buffer.from(await request.arrayBuffer());
    expect(JSON.parse(decrypted(body, phone.getPrivateKey(), secret))).toEqual(message);

    const [, header = "", claims = "", signature = "", publicKey] =
      /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(request.headers.get("Authorization") ?? "") ?? [];
    expect(publicKey).toBe(publicPushKey(key));
    expect(base64(publicPushKey(key))).toHaveLength(65);
    expect(JSON.parse(base64(claims).toString())).toEqual({ aud: "https://web.push.apple.com", exp: now.getTime() / 1000 + 43_200, sub: "https://example.com" });
    const { kty, crv, x, y } = key;
    const verifier = { key: createPublicKey({ key: { kty, crv, x, y }, format: "jwk" }), dsaEncoding: "ieee-p1363" } as const;
    expect(verify("sha256", Buffer.from(`${header}.${claims}`), verifier, base64(signature))).toBe(true);
  });

  test("sends a weekly reminder under a topic of its own, for as long as it is true", async () => {
    const { outcome, request } = await sent(() => Promise.resolve(new Response(null, { status: 201 })), { rest: null, title: "Still time", body: "One thing", hours: 5 });
    if (request === undefined) throw new Error("expected a request");
    expect(outcome).toBe("sent");
    const topic = request.headers.get("Topic") ?? "";
    expect(topic).toBe("thisweek");
    expect(base64(topic).toString("base64url")).toBe(topic);
    expect(request.headers.get("TTL")).toBe("18000");
    const body = Buffer.from(await request.arrayBuffer());
    expect(JSON.parse(decrypted(body, phone.getPrivateKey(), secret))).toEqual({ rest: null, title: "Still time", body: "One thing" });
  });

  test("tells a device that is gone from a failure worth another try", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const outcomeOf = async (status: number) => (await sent(() => Promise.resolve(new Response("", { status })))).outcome;
    expect(await outcomeOf(410)).toBe("gone");
    expect(await outcomeOf(404)).toBe("gone");
    expect(await outcomeOf(429)).toBe("failed");
    expect(await outcomeOf(403)).toBe("failed");
    expect((await sent(() => Promise.reject(new Error("offline")))).outcome).toBe("failed");
    quiet.mockRestore();
  });

  test("refuses a key that isn't one", () => {
    for (const text of ["", "{}", "not JSON", JSON.stringify({ ...key, d: "short" })]) expect(PushKey.safeParse(text).success).toBe(false);
  });
});
