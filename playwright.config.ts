import { defineConfig } from "@playwright/test";

const port = 8799;

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  forbidOnly: true,
  reporter: "list",
  use: { baseURL: `http://localhost:${port}`, viewport: { width: 1280, height: 860 } },
  webServer: {
    command: `node --disable-warning=ExperimentalWarning tests/e2e/server.ts ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
