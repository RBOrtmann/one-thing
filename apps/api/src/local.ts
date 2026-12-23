import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { OwnerIdText, seedRoadmap } from "@one-thing/adapters";
import type { ProofDependencies, TrackDependencies } from "@one-thing/domain";
import { Hono } from "hono";
import { createApi } from "./app.ts";

/** The only user when the app runs on my own computer. */
export const localOwner = OwnerIdText.parse("me");

const webFolder = `${import.meta.dirname}/../../web/dist`;
const localNames = new Set(["localhost", "127.0.0.1"]);

/** The whole app for one computer: the API with a fixed user, and the built web app. */
export async function createLocalApp(deps: ProofDependencies & TrackDependencies): Promise<Hono> {
  await deps.repository.addRoadmap(localOwner, seedRoadmap(localOwner));
  const app = new Hono();
  // There is no sign-in here, so refuse other names that point at this computer.
  app.use(async (context, next) => {
    if (!localNames.has(new URL(context.req.url).hostname)) return context.text("Not found", 404);
    return next();
  });
  app.route("/api", createApi(deps, () => Promise.resolve(localOwner)));
  app.use(serveStatic({ root: webFolder }));
  app.get("*", serveStatic({ root: webFolder, path: "index.html" }));
  return app;
}

/** Listens on this computer only. Other devices on the network can't connect. */
export function listen(app: Hono, port: number): void {
  serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
    console.log(`One Thing is at http://localhost:${port}`);
  });
}
