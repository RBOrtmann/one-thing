// What friends can open without signing in. Nothing else may be added here without the owner's approval.
import { ShareIdText, withoutPhotoDetails } from "@one-thing/adapters";
import { contentTypeOf, getShared, type ProofStorage, type Repository, type ShareableProof, type SharedAchievement } from "@one-thing/domain";
import { Hono, type Context } from "hono";
import { html } from "hono/html";
import { proofView } from "./app.ts";
import type { ProofView, SharedView } from "./contract.ts";
import { readoutFor } from "./readouts.ts";
import { sendFile } from "./send-file.ts";

type Dependencies = { readonly repository: Repository; readonly storage: ProofStorage };

/** Answers under /share. It gets no owner, so it can only ever reach what a link leads to. */
export function createShares(deps: Dependencies): Hono {
  const shares = new Hono();

  shares.use(async (context, next) => {
    await next();
    // After the answer is made, because a file comes as a finished one. It says itself that a browser has to ask again
    // each time. Nothing else is kept at all, so a link that is turned off stops working at once.
    if (!context.res.headers.has("Cache-Control")) context.header("Cache-Control", "no-store");
    context.header("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    context.header("Referrer-Policy", "no-referrer");
    context.header("X-Content-Type-Options", "nosniff");
    context.header("X-Robots-Tag", "noindex, nofollow");
  });

  const find = async (context: Context): Promise<SharedAchievement | null> => {
    const id = ShareIdText.safeParse(context.req.param("id"));
    return id.success ? getShared(deps, id.data) : null;
  };

  shares.get("/:id", async (context) => {
    const shared = await find(context);
    return context.html(page(shared, new URL(context.req.url).origin), shared === null ? 404 : 200);
  });

  shares.get("/:id/about", async (context) => {
    const shared = await find(context);
    return shared === null ? notFound(context) : context.json(sharedView(shared));
  });

  shares.get("/:id/files/:place", async (context) => {
    const place = context.req.param("place");
    const proof = /^\d{1,4}$/.test(place) ? (await find(context))?.proofs[Number(place)] : undefined;
    if (proof === undefined || proof.type === "link") return notFound(context);
    if (contentTypeOf(proof) !== "image/jpeg") return sendFile(deps, proof, context.req.header("Range"));
    const storage: Pick<ProofStorage, "read"> = {
      read: async (file) => {
        const photo = await deps.storage.read(file);
        return photo === null ? null : withoutPhotoDetails(photo);
      },
    };
    // Always the whole photo, because the details can only be found from its start.
    return sendFile({ storage }, proof, undefined);
  });

  shares.all("*", notFound);
  shares.onError((error, context) => {
    console.error(error);
    return context.json({ error: "server_error" }, 500);
  });
  return shares;
}

const notFound = (context: Context): Response => context.json({ error: "not_found" }, 404);

function sharedView({ objectiveId, title, kind, step, days, proofs }: SharedAchievement): SharedView {
  return { objectiveId, title, kind, step, monday: days.monday, sunday: days.sunday, proofs: proofs.map(sharedProofView) };
}

/** Its place in the list stands in for the file's real ID. */
function sharedProofView(proof: ShareableProof, place: number): ProofView {
  const view = proofView(proof);
  return "file" in view ? { ...view, file: String(place) } : view;
}

/** Messages reads the tags for its preview without running scripts. The web app's share.tsx draws the rest. */
function page(shared: SharedAchievement | null, origin: string) {
  const title = shared?.title ?? "One Thing";
  return html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="color-scheme" content="light dark" />
    <meta name="theme-color" content="#d8d5d0" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#20232b" media="(prefers-color-scheme: dark)" />
    <title>${title}</title>
    ${shared === null ? "" : previewTags(shared, origin)}
    <link rel="icon" href="/share/art/icon.png" />
    <link rel="apple-touch-icon" href="/share/art/icon.png" />
    <link rel="stylesheet" href="/share/app/share.css" />
  </head>
  <body>
    <div id="root"></div>
    <noscript>Turn on JavaScript to open this.</noscript>
    <script type="module" src="/share/app/share.js"></script>
  </body>
</html>
`;
}

function previewTags({ objectiveId, title, kind, step, proofs }: SharedAchievement, origin: string) {
  const { drawing } = readoutFor({ id: objectiveId, kind, step });
  const description = proofs.some((each) => each.type === "audio") ? "Open it to listen." : "Open it to see the proof.";
  return html`<meta property="og:site_name" content="One Thing" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${origin}/share/art/${drawing}.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />`;
}
