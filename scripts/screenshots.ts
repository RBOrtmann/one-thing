// Takes the documentation's pictures of built screens, with sample data. See docs/design.md.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { completeWith } from "../tests/e2e/complete.ts";
import { tone } from "../tests/e2e/sounds.ts";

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
  const page = await browser.newPage({ baseURL: url, viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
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

  await menu.getByLabel(/^Files for/).first().setInputFiles([
    { name: "Night drive sketch.wav", mimeType: "audio/wav", buffer: tone() },
    { name: "Night drive drums.wav", mimeType: "audio/wav", buffer: tone() },
  ]);
  await menu.getByText("Uploaded", { exact: true }).nth(1).waitFor();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(images, "complete-mac.png") });
  await menu.getByRole("button", { name: "Remove Night drive sketch.wav" }).click();
  await menu.getByRole("button", { name: "Remove Night drive drums.wav" }).click();

  await page.getByRole("button", { name: "Swap" }).first().click();
  await page.getByRole("dialog").getByRole("listitem").first().waitFor();
  await page.screenshot({ path: join(images, "swap-mac.png") });

  await page.getByRole("button", { name: "Keep it" }).click();
  await menu.getByLabel(/^Files for/).first().setInputFiles({ name: "sounds.wav", mimeType: "audio/wav", buffer: tone() });
  await menu.getByText("Uploaded", { exact: true }).waitFor();
  await menu.getByRole("button", { name: "Complete" }).first().click();
  await page.getByRole("heading", { name: "This week is won." }).waitFor();
  await page.mouse.move(0, 0);
  // Long enough for the pad to finish lighting up.
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(images, "won-mac.png") });

  await page.request.post(`${url}/test/reset?now=2027-02-09T15:00:00Z`);
  const wave = (shape: (place: number) => number) =>
    Array.from({ length: 58 }, (_, index) =>
      Math.round(100 * shape(index / 58) * (0.55 + 0.45 * Math.abs(Math.sin(index * 5.1) * Math.cos(index * 0.9)))),
    );
  const swell = wave((place) => 0.45 + 0.45 * Math.sin(place * Math.PI));
  const fade = wave((place) => Math.exp(-place * 2.9));
  const sound = (name: string, waveform: number[]) => ({ name, content: tone(150), waveform });
  await completeWith(page.request, "audio", [sound("Rain on glass.wav", swell)]);
  await page.request.post(`${url}/test/clock?now=2027-02-23T15:00:00Z`);
  await completeWith(page.request, "audio", [
    sound("Soft kick.wav", fade), sound("Warm bass.wav", swell), sound("Glass pad.wav", fade),
  ]);
  await page.request.post(`${url}/test/clock?now=2027-03-02T15:00:00Z`);
  await completeWith(page.request, "note", [{ text: "Two are still releasing. Neither makes house." }]);
  await page.request.post(`${url}/test/clock?now=2027-03-09T15:00:00Z`);
  await completeWith(page.request, "audio", [sound("Night drive sketch.wav", swell)]);

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [screen, name] of [[phone, "history-iphone.png"], [page, "history-mac.png"]] as const) {
    await screen.goto(`${url}/history`);
    const box = await screen.getByRole("slider", { name: "Position in Night drive sketch.wav" }).boundingBox();
    if (box === null) throw new Error("The waveform isn't on the screen");
    await screen.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await screen.getByRole("region", { name: "Player" }).getByText(/of 2:30/).waitFor();
    await screen.getByRole("region", { name: "Player" }).getByRole("button", { name: /^Pause/ }).click();
    await screen.mouse.move(0, 0);
    await screen.evaluate("document.activeElement.blur()");
    await screen.evaluate("document.fonts.ready");
    await screen.screenshot({ path: join(images, name) });
  }
} finally {
  await browser.close();
  server.kill();
}
