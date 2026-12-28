// The local app with sample data and a clock the tests can set. `POST /test/reset?now=...` starts over, and
// `&dropbox=on` adds a stand-in for picking files from Dropbox, and `&push=on` lets devices sign up for notifications.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock, listArchive, randomIds, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { createLocalApp, listen, type Picker } from "@one-thing/api/local";
import { Hono } from "hono";
import { tone } from "./sounds.ts";

const files = mkdtempSync(join(tmpdir(), "one-thing-e2e-"));
process.on("exit", () => {
  rmSync(files, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit());

const timeZone = TimeZoneText.parse("America/New_York");
let clock = new FakeClock("2027-01-05T15:00:00Z");
let app = await freshApp("2027-01-05T15:00:00Z");

const picker: Picker = {
  appKey: "app-key",
  pickedFiles: {
    open: (link) => Promise.resolve(link === "expired" ? null : { size: tone().length, content: new Blob([Uint8Array.from(tone())]).stream() }),
  },
};

/** The public half of a key pair nobody has the other half of. Nothing is ever sent. */
const testKey = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";

async function freshApp(now: string, withDropbox = false, withPush = false): Promise<Hono> {
  clock = new FakeClock(now);
  return createLocalApp({
    repository: new SqliteRepository(":memory:"),
    storage: new LocalProofStorage(files),
    listArchive,
    ids: randomIds,
    random: systemRandom,
    clock,
    timeZone,
  }, { picker: withDropbox ? picker : null, pushKey: withPush ? testKey : null });
}

const server = new Hono();
server.post("/test/reset", async (context) => {
  app = await freshApp(context.req.query("now") ?? "2027-01-05T15:00:00Z", context.req.query("dropbox") === "on", context.req.query("push") === "on");
  return context.text("ok");
});
server.post("/test/clock", (context) => {
  clock.set(context.req.query("now") ?? "");
  return context.text("ok");
});
server.all("*", (context) => app.fetch(context.req.raw));
listen(server, Number(process.argv[2]));
