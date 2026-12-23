// Takes the documentation's pictures of built screens, with sample data. See docs/design.md.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const root = join(import.meta.dirname, "..");
const images = join(root, "docs/images");
const port = 8798;
const url = `http://localhost:${port}`;
const server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "tests/e2e/server.ts", String(port)], {
  cwd: root,
  stdio: "inherit",
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await page.goto(url).then(() => true, () => false)) break;
    await page.waitForTimeout(100);
  }
  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z`);
  await page.request.get(`${url}/api/this-week`);
  await page.request.post(`${url}/test/clock?now=2027-01-12T15:00:00Z`);
  await page.goto(url);
  const menu = page.getByRole("list", { name: "This week’s menu" });
  await menu.getByRole("button").first().click();
  await page.mouse.move(0, 0);
  await page.evaluate("document.fonts.ready");
  await page.screenshot({ path: join(images, "this-week-mac.png") });

  await page.getByRole("button", { name: "Swap" }).click();
  await page.getByRole("dialog").getByRole("listitem").first().waitFor();
  await page.screenshot({ path: join(images, "swap-mac.png") });
} finally {
  await browser.close();
  server.kill();
}
