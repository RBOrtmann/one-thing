// The local app with sample data and a clock the tests can set. `POST /test/reset?now=...` starts over.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock, listArchive, randomIds, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { createLocalApp, listen } from "@one-thing/api/local";
import { Hono } from "hono";

const files = mkdtempSync(join(tmpdir(), "one-thing-e2e-"));
process.on("exit", () => {
  rmSync(files, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit());

const timeZone = TimeZoneText.parse("America/New_York");
let clock = new FakeClock("2027-01-05T15:00:00Z");
let app = await freshApp("2027-01-05T15:00:00Z");

async function freshApp(now: string): Promise<Hono> {
  clock = new FakeClock(now);
  return createLocalApp({
    repository: new SqliteRepository(":memory:"),
    storage: new LocalProofStorage(files),
    listArchive,
    ids: randomIds,
    clock,
    timeZone,
  });
}

const server = new Hono();
server.post("/test/reset", async (context) => {
  app = await freshApp(context.req.query("now") ?? "2027-01-05T15:00:00Z");
  return context.text("ok");
});
server.post("/test/clock", (context) => {
  clock.set(context.req.query("now") ?? "");
  return context.text("ok");
});
server.all("*", (context) => app.fetch(context.req.raw));
listen(server, Number(process.argv[2]));
