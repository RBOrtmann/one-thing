// The online version, for Cloudflare Workers. Cloudflare serves the web app itself and sends only /api here.
import {
  D1Repository, DropboxProofStorage, listArchive, randomIds, seedRoadmap, systemClock, TimeZoneText, type D1,
} from "@one-thing/adapters";
import { Hono } from "hono";
import { z } from "zod";
import { createApi } from "./app.ts";
import type { ErrorCode } from "./contract.ts";
import { onlyOwner } from "./owner.ts";

export const Settings = z.object({
  /** Which Cloudflare Access application guards this app. */
  ACCESS_AUDIENCE: z.string().min(1),
  /** The one address that may use the app. */
  OWNER_EMAIL: z.email(),
  DROPBOX_APP_KEY: z.string().min(1),
  DROPBOX_REFRESH_TOKEN: z.string().min(1),
  TIME_ZONE: TimeZoneText,
});
type Environment = z.input<typeof Settings> & { readonly DB: D1 };

/** Cloudflare sets `access` only after checking the visitor's sign-in itself, so it can't be forged in a header. */
type Visit = { readonly access?: { readonly aud: string; getIdentity(): Promise<unknown> } };
const Visitor = z.object({ email: z.string() });

let app: Hono | null = null;

export default {
  async fetch(request: Request, environment: Environment, visit: Visit): Promise<Response> {
    try {
      const settings = Settings.parse(environment);
      // This comes first, so a stranger never reaches the data.
      if (!(await isOwner(visit, settings))) return refuse("signed_out", 401);
      app ??= await open(environment.DB, settings);
      return await app.fetch(request);
    } catch (error) {
      console.error(error);
      return refuse("server_error", 500);
    }
  },
};

async function isOwner({ access }: Visit, settings: z.output<typeof Settings>): Promise<boolean> {
  if (access?.aud !== settings.ACCESS_AUDIENCE) return false;
  const visitor = Visitor.safeParse(await access.getIdentity());
  return visitor.success && visitor.data.email.toLowerCase() === settings.OWNER_EMAIL.toLowerCase();
}

async function open(db: D1, settings: z.output<typeof Settings>): Promise<Hono> {
  const repository = await D1Repository.open(db);
  await repository.addRoadmap(onlyOwner, seedRoadmap(onlyOwner));
  const storage = new DropboxProofStorage({ appKey: settings.DROPBOX_APP_KEY, refreshToken: settings.DROPBOX_REFRESH_TOKEN });
  const deps = { repository, storage, listArchive, ids: randomIds, clock: systemClock, timeZone: settings.TIME_ZONE };
  const opened = new Hono();
  opened.route("/api", createApi(deps, () => Promise.resolve(onlyOwner)));
  return opened;
}

function refuse(error: ErrorCode, status: number): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
