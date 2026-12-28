import { defineConfig } from "vite";

// The service worker, which shows notifications. It has to be one plain file with a fixed name at the top of the site.
export default defineConfig({
  root: import.meta.dirname,
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: false,
    rolldownOptions: {
      input: { sw: `${import.meta.dirname}/service-worker/sw.ts` },
      output: { entryFileNames: "sw.js", format: "iife" },
    },
  },
});
