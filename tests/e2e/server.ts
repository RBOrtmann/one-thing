// The local app with sample data and a clock the tests can set. `POST /test/reset?now=...` starts over.
import { FakeClock, SqliteRepository, TimeZoneText } from "@one-thing/adapters";
import { createLocalApp, listen } from "@one-thing/api/local";
import { Hono } from "hono";

const timeZone = TimeZoneText.parse("America/New_York");
let clock = new FakeClock("2027-01-05T15:00:00Z");
let app = await freshApp("2027-01-05T15:00:00Z");

async function freshApp(now: string): Promise<Hono> {
  clock = new FakeClock(now);
  return createLocalApp({ repository: new SqliteRepository(":memory:"), clock, timeZone });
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
