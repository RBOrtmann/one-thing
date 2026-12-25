// Runs the app on my own computer. See README.md.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { listArchive, randomIds, systemClock, systemRandom, TimeZoneText } from "@one-thing/adapters";
import { LocalProofStorage, SqliteRepository } from "@one-thing/adapters/local";
import { z } from "zod";
import { createLocalApp, listen } from "./local.ts";

const config = z
  .object({
    ONE_THING_DATA: z.string().min(1).default(join(import.meta.dirname, "../../../data")),
    ONE_THING_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
    ONE_THING_TIME_ZONE: TimeZoneText.prefault(new Intl.DateTimeFormat().resolvedOptions().timeZone),
  })
  .parse(process.env);

const folder = resolve(config.ONE_THING_DATA);
mkdirSync(folder, { recursive: true });
const repository = new SqliteRepository(join(folder, "one-thing.sqlite"));
const app = await createLocalApp({
  repository,
  storage: new LocalProofStorage(join(folder, "proof")),
  listArchive,
  ids: randomIds,
  random: systemRandom,
  clock: systemClock,
  timeZone: config.ONE_THING_TIME_ZONE,
});
listen(app, config.ONE_THING_PORT);
console.log(`Data is in ${folder}. Weeks follow ${config.ONE_THING_TIME_ZONE} time.`);
