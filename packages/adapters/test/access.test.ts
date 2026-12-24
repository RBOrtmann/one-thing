import { beforeEach, expect, test } from "vitest";
import { AccessSignIn } from "../src/index.ts";
import { FakeAccess } from "./fake-access.ts";

let access: FakeAccess;
let clock: { now: number };
let signIn: AccessSignIn;
beforeEach(() => {
  access = new FakeAccess();
  clock = { now: Date.now() };
  signIn = new AccessSignIn(access, {
    fetch: async (input) => {
      expect(input).toBe("https://team.example/cdn-cgi/access/certs");
      return access.certs();
    },
    now: () => clock.now,
  });
});
const emailFor = (token: string | null) =>
  signIn.emailFrom(new Request("https://one-thing.example", { headers: token === null ? {} : { "Cf-Access-Jwt-Assertion": token } }));
const inSeconds = (seconds: number) => Math.floor(Date.now() / 1000) + seconds;

test("reads the address from a token that Cloudflare signed, and keeps the keys", async () => {
  expect(await emailFor(await access.token())).toBe("owner@example.com");
  expect(await emailFor(await access.token({ email: "other@example.com" }))).toBe("other@example.com");
  expect(access.asked).toBe(1);
});

test.each<[string, Record<string, unknown>, Record<string, unknown>?]>([
  ["is for another app", { aud: ["another-app"] }],
  ["comes from another team", { iss: "https://other.example" }],
  ["has run out", { exp: inSeconds(-61) }],
  ["isn't valid yet", { nbf: inSeconds(120) }],
  ["never runs out", { exp: undefined }],
  ["has no address, like a service's", { email: undefined }],
  ["is a team sign-in and not one for this app", { type: "org" }],
  ["says it isn't signed", {}, { alg: "none" }],
  ["names another way of signing", {}, { alg: "HS256" }],
  ["names a key Cloudflare doesn't have", {}, { kid: "unknown" }],
])("refuses a token that %s", async (_, claims, header) => {
  expect(await emailFor(await access.token(claims, header))).toBeNull();
});

test("refuses a changed, unsigned or broken token, and no token at all", async () => {
  const [header = "", , signature = ""] = (await access.token()).split(".");
  const [, claims = ""] = (await access.token({ email: "stranger@example.com" })).split(".");
  const stranger = await new FakeAccess().token();
  for (const token of [`${header}.${claims}.${signature}`, `${header}.${claims}.`, `${header}.${claims}`, stranger, "a.b.c", "", null]) {
    expect(await emailFor(token)).toBeNull();
  }
});

test("fetches the keys again when Cloudflare replaces them, but at most once a minute", async () => {
  await emailFor(await access.token());
  await access.changeKey();
  const token = await access.token();
  expect(await emailFor(token)).toBeNull();
  expect(access.asked).toBe(1);
  clock.now += 60_000;
  expect(await emailFor(token)).toBe("owner@example.com");
});

test("fails if Cloudflare doesn't send its keys, instead of letting anyone in", async () => {
  const broken = new AccessSignIn(access, { fetch: () => Promise.resolve(new Response("down", { status: 503 })) });
  const request = new Request("https://one-thing.example", { headers: { "Cf-Access-Jwt-Assertion": await access.token() } });
  await expect(broken.emailFrom(request)).rejects.toThrow(/503/);
});
