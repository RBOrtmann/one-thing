import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The page friends see. It is built apart from the app, so everything it needs is under /share, the only public part.
// The names stay the same, because the API writes them into the page.
export default defineConfig({
  root: import.meta.dirname,
  base: "/share/app/",
  publicDir: false,
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist/share/app",
    emptyOutDir: true,
    assetsDir: "",
    cssCodeSplit: false,
    rolldownOptions: {
      input: { share: `${import.meta.dirname}/src/share.tsx` },
      output: { entryFileNames: "share.js", assetFileNames: (asset) => (asset.names.some((name) => name.endsWith(".css")) ? "share.css" : "[name][extname]") },
    },
  },
});
