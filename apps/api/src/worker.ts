// The online version, for Cloudflare Workers. Cloudflare serves the web app itself and sends only /api, /mcp and /share here.
import {
  AccessSignIn, D1Repository, DropboxPickedFiles, DropboxProofStorage, listArchive, publicPushKey, PushKey, randomIds, seedRoadmap, systemClock, systemRandom, TimeZoneText, WebPushNotifier, type D1,
} from "@one-thing/adapters";
import { sendNudges, sendReminder } from "@one-thing/domain";
import { Hono } from "hono";
import { z } from "zod";
import { createApi } from "./app.ts";
import { createConnector } from "./connector.ts";
import type { ErrorCode } from "./contract.ts";
import { onlyOwner } from "./owner.ts";
import { createShares } from "./share.ts";

export const Settings = z.object({
  /** Where my Cloudflare team signs in. */
  ACCESS_TEAM: z.url({ protocol: /^https$/ }),
  /** The tag of the Cloudflare Access application that guards this app. */
  ACCESS_AUDIENCE: z.string().min(1),
  /** The tag of the application that guards only the Claude connector. Without it, the connector is off. */
  CONNECTOR_AUDIENCE: z.string().min(1).optional(),
  /** The one address that may use the app. */
  OWNER_EMAIL: z.email(),
  DROPBOX_APP_KEY: z.string().min(1),
  DROPBOX_REFRESH_TOKEN: z.string().min(1),
  TIME_ZONE: TimeZoneText,
  /** The key pair that notifications are signed with. Without it, the app sends none. */
  PUSH_KEY: PushKey.optional(),
}).refine((each) => each.CONNECTOR_AUDIENCE !== each.ACCESS_AUDIENCE, "The connector needs a sign-in of its own");
/** What Cloudflare says when it starts the hourly check. The time is the hour it was for, in milliseconds. */
const Hourly = z.object({ scheduledTime: z.number() });
type Environment = z.input<typeof Settings> & { readonly DB: D1 };

// Kept between requests, so only the first one has to fetch keys and open the database.
const signIns = new Map<string, AccessSignIn>();
let opened: Opened | null = null;

/** `shares` is apart from the rest, so a request without a sign-in can't reach anything else, however it is written. */
type Opened = { readonly app: Hono; readonly shares: Hono; readonly nudge: (now: Date) => Promise<void> };

export default {
  async fetch(request: Request, environment: Environment): Promise<Response> {
    try {
      const settings = Settings.parse(environment);
      const { pathname } = new URL(request.url);
      // Friends have no sign-in. This is the only part that works without one.
      if (/^\/share(?:\/|$)/.test(pathname)) {
        opened ??= await open(environment.DB, settings);
        return await opened.shares.fetch(request);
      }
      // Claude's sign-in opens only the connector, and mine only the app.
      const isConnector = /^\/mcp(?:\/|$)/.test(pathname);
      const audience = isConnector ? settings.CONNECTOR_AUDIENCE : settings.ACCESS_AUDIENCE;
      if (audience === undefined) return refuse("not_found", 404);
      // This comes first, so a stranger never reaches the rest of the data.
      const signIn = signIns.get(audience) ?? new AccessSignIn({ team: settings.ACCESS_TEAM, audience });
      signIns.set(audience, signIn);
      const email = await signIn.emailFrom(request);
      if (email?.toLowerCase() !== settings.OWNER_EMAIL.toLowerCase()) return refuse("signed_out", 401);
      opened ??= await open(environment.DB, settings);
      return await opened.app.fetch(request);
    } catch (error) {
      console.error(error);
      return refuse("server_error", 500);
    }
  },

  /** Cloudflare calls this every hour. Nobody can reach it from outside. */
  async scheduled(event: unknown, environment: Environment): Promise<void> {
    opened ??= await open(environment.DB, Settings.parse(environment));
    await opened.nudge(new Date(Hourly.parse(event).scheduledTime));
  },
};

async function open(db: D1, settings: z.output<typeof Settings>): Promise<Opened> {
  const repository = await D1Repository.open(db);
  await repository.addRoadmap(onlyOwner, seedRoadmap(onlyOwner));
  const storage = new DropboxProofStorage({ appKey: settings.DROPBOX_APP_KEY, refreshToken: settings.DROPBOX_REFRESH_TOKEN });
  const deps = { repository, storage, listArchive, ids: randomIds, random: systemRandom, clock: systemClock, timeZone: settings.TIME_ZONE };
  const app = new Hono();
  app.route("/api", createApi(deps, () => Promise.resolve(onlyOwner), {
    picker: { appKey: settings.DROPBOX_APP_KEY, pickedFiles: new DropboxPickedFiles() },
    pushKey: settings.PUSH_KEY === undefined ? null : publicPushKey(settings.PUSH_KEY),
  }));
  app.route("/mcp", createConnector(deps, () => Promise.resolve(onlyOwner)));
  const shares = new Hono();
  shares.route("/share", createShares(deps));
  const nudge = async (now: Date) => {
    if (settings.PUSH_KEY === undefined) return;
    const notifier = new WebPushNotifier({ key: settings.PUSH_KEY, contact: settings.ACCESS_TEAM });
    const evening = { ...deps, notifier, clock: { now: () => now } };
    await sendNudges(evening, onlyOwner);
    await sendReminder(evening, onlyOwner);
  };
  return { app, shares, nudge };
}

function refuse(error: ErrorCode, status: number): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
