import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { seedRoadmap } from "@one-thing/adapters";
import { Hono } from "hono";
import { createApi, type ApiDependencies, type Extras, type Picker } from "./app.ts";
import { onlyOwner } from "./owner.ts";
import { createShares } from "./share.ts";

const webFolder = `${import.meta.dirname}/../../web/dist`;
const localNames = new Set(["localhost", "127.0.0.1"]);

export type { Picker };

/** The whole app for one computer: the API with a fixed user, and the built web app. */
export async function createLocalApp(deps: ApiDependencies, extras: Extras = {}): Promise<Hono> {
  await deps.repository.addRoadmap(onlyOwner, seedRoadmap(onlyOwner));
  const app = new Hono();
  // There is no sign-in here, so refuse other names that point at this computer.
  app.use(async (context, next) => {
    if (!localNames.has(new URL(context.req.url).hostname)) return context.text("Not found", 404);
    return next();
  });
  app.route("/api", createApi(deps, () => Promise.resolve(onlyOwner), extras));
  app.use(serveStatic({ root: webFolder }));
  app.route("/share", createShares(deps));
  app.get("*", serveStatic({ root: webFolder, path: "index.html" }));
  return app;
}

/** Listens on this computer only. Other devices on the network can't connect. */
export function listen(app: Hono, port: number): void {
  serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
    console.log(`One Thing is at http://localhost:${port}`);
  });
}
