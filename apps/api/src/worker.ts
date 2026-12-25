// The online version, for Cloudflare Workers. Cloudflare serves the web app itself and sends only /api here.
import {
  AccessSignIn, D1Repository, DropboxPickedFiles, DropboxProofStorage, listArchive, randomIds, seedRoadmap, systemClock, systemRandom, TimeZoneText, type D1,
} from "@one-thing/adapters";
import { Hono } from "hono";
import { z } from "zod";
import { createApi } from "./app.ts";
import type { ErrorCode } from "./contract.ts";
import { onlyOwner } from "./owner.ts";

export const Settings = z.object({
  /** Where my Cloudflare team signs in. */
  ACCESS_TEAM: z.url({ protocol: /^https$/ }),
  /** The tag of the Cloudflare Access application that guards this app. */
  ACCESS_AUDIENCE: z.string().min(1),
  /** The one address that may use the app. */
  OWNER_EMAIL: z.email(),
  DROPBOX_APP_KEY: z.string().min(1),
  DROPBOX_REFRESH_TOKEN: z.string().min(1),
  TIME_ZONE: TimeZoneText,
});
type Environment = z.input<typeof Settings> & { readonly DB: D1 };

// Kept between requests, so only the first one has to fetch keys and open the database.
let signIn: AccessSignIn | null = null;
let app: Hono | null = null;

export default {
  async fetch(request: Request, environment: Environment): Promise<Response> {
    try {
      const settings = Settings.parse(environment);
      // This comes first, so a stranger never reaches the data.
      signIn ??= new AccessSignIn({ team: settings.ACCESS_TEAM, audience: settings.ACCESS_AUDIENCE });
      const email = await signIn.emailFrom(request);
      if (email?.toLowerCase() !== settings.OWNER_EMAIL.toLowerCase()) return refuse("signed_out", 401);
      app ??= await open(environment.DB, settings);
      return await app.fetch(request);
    } catch (error) {
      console.error(error);
      return refuse("server_error", 500);
    }
  },
};

async function open(db: D1, settings: z.output<typeof Settings>): Promise<Hono> {
  const repository = await D1Repository.open(db);
  await repository.addRoadmap(onlyOwner, seedRoadmap(onlyOwner));
  const storage = new DropboxProofStorage({ appKey: settings.DROPBOX_APP_KEY, refreshToken: settings.DROPBOX_REFRESH_TOKEN });
  const deps = { repository, storage, listArchive, ids: randomIds, random: systemRandom, clock: systemClock, timeZone: settings.TIME_ZONE };
  const opened = new Hono();
  opened.route("/api", createApi(deps, () => Promise.resolve(onlyOwner), { appKey: settings.DROPBOX_APP_KEY, pickedFiles: new DropboxPickedFiles() }));
  return opened;
}

function refuse(error: ErrorCode, status: number): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
