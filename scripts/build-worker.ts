// Bundles the online version into one file that Cloudflare can run.
import { join } from "node:path";
import { build } from "vite";

const root = join(import.meta.dirname, "..");

export async function buildWorker(folder: string): Promise<string> {
  await build({
    configFile: false,
    logLevel: "warn",
    root,
    ssr: { noExternal: true, target: "webworker" },
    build: {
      ssr: "apps/api/src/worker.ts",
      outDir: folder,
      emptyOutDir: true,
      target: "es2024",
      rolldownOptions: { output: { entryFileNames: "worker.js" } },
    },
  });
  return join(folder, "worker.js");
}
