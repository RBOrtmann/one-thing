// Takes the documentation's pictures of built screens, with sample data. See docs/design.md.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { chromium, devices, type Page } from "@playwright/test";
import { HistoryView } from "@one-thing/api/contract";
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

/** A page from top to bottom. The window grows to fit it, because the wall behind everything is as large as the window. */
async function takeWhole(page: Page, name: string): Promise<void> {
  const size = page.viewportSize();
  if (size === null) throw new Error("The page has no window");
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.mouse.move(0, 0);
  await page.setViewportSize({ width: size.width, height });
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(images, name) });
  await page.setViewportSize(size);
}
try {
  const page = await browser.newPage({ baseURL: url, viewport: { width: 1280, height: 1030 }, deviceScaleFactor: 2 });
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (await page.goto(url).then(() => true, () => false)) break;
    await page.waitForTimeout(100);
  }
  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z&dropbox=on`);
  await page.request.get(`${url}/api/this-week`);
  await page.request.post(`${url}/test/clock?now=2027-01-12T15:00:00Z`);
  const track = (title: string, kind: string, from: string) =>
    page.request.post(`${url}/api/tracks`, { data: { title, kind, from } });
  await track("Late bootleg", "remix", "mix");
  await track("Night Drive", "original", "arrange");
  await page.goto(url);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.evaluate("document.fonts.ready");
  /** Long enough for readouts, pages and lights to come to rest. */
  const settle = () => page.waitForTimeout(1500);
  await settle();
  await page.screenshot({ path: join(images, "this-week-mac.png") });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({ path: join(images, "this-week-mac-dark.png") });
  await page.emulateMedia({ colorScheme: "light" });

  await page.getByRole("button", { name: "Track options" }).click();
  await page.getByRole("menuitem", { name: "Change track" }).click();
  await page.getByRole("dialog", { name: "Change track" }).waitFor();
  await page.screenshot({ path: join(images, "track-mac.png") });
  await page.keyboard.press("Escape");

  const menu = page.getByRole("list", { name: "This week’s menu" });
  await menu.getByRole("button").first().click();
  const opened = page.locator("[data-objective=open]");

  await opened.getByLabel(/^Files for/).setInputFiles([
    { name: "Night drive sketch.wav", mimeType: "audio/wav", buffer: tone() },
    { name: "Night drive drums.wav", mimeType: "audio/wav", buffer: tone() },
  ]);
  await opened.getByText("Uploaded", { exact: true }).nth(1).waitFor();
  await page.mouse.move(0, 0);
  await settle();
  await page.screenshot({ path: join(images, "complete-mac.png") });

  await opened.getByRole("button", { name: "Swap" }).click();
  await page.getByRole("dialog", { name: "Swap for" }).getByRole("listitem").first().waitFor();
  await page.screenshot({ path: join(images, "swap-mac.png") });

  await page.getByRole("button", { name: "Keep it" }).click();
  await opened.getByRole("button", { name: "Complete" }).click();
  await page.getByRole("heading", { name: "This week is won." }).waitFor();
  await page.mouse.move(0, 0);
  // The orange has to land first.
  await page.waitForTimeout(1500);
  await settle();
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
  await completeWith(page.request, "audio", [sound("Night drive sketch.wav", swell)], "Slower than the last one. Bass from https://example.com/bass-lesson");

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const [screen, name] of [[phone, "history-iphone.png"], [page, "history-mac.png"]] as const) {
    await screen.goto(`${url}/history`);
    await screen.getByRole("heading", { level: 1 }).waitFor();
    await screen.waitForTimeout(1500);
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

  await page.getByRole("button", { name: /^Share / }).first().click();
  const sharing = page.getByRole("dialog", { name: "Share this" });
  await sharing.getByRole("button", { name: "Make a link" }).click();
  const link = await sharing.getByLabel("Link").inputValue();
  await sharing.getByText("This link opens only on this computer").evaluate((node) => { node.style.display = "none"; });
  await sharing.getByLabel("Link").evaluate((node) => {
    if (node instanceof HTMLInputElement) node.value = "https://one-thing.example/share/3f0c2a9e-7b41-4d";
  });
  await page.screenshot({ path: join(images, "share-mac.png") });
  await phone.goto(link);
  await phone.getByRole("button", { name: /^Play/ }).click();
  await phone.waitForTimeout(2000);
  await phone.getByRole("button", { name: /^Pause/ }).click();
  await phone.evaluate("document.activeElement.blur()");
  await phone.evaluate("document.fonts.ready");
  await phone.waitForTimeout(1000);
  await phone.screenshot({ path: join(images, "shared-iphone.png") });

  await sharing.getByRole("button", { name: "Turn off link" }).click();
  await sharing.getByText("The link is off.").waitFor();
  await page.goto(url);
  await menu.getByRole("button", { name: /Completed$/ }).click();
  await opened.getByRole("note").waitFor();
  await page.mouse.move(0, 0);
  await settle();
  await page.screenshot({ path: join(images, "completed-mac.png") });
  await opened.getByRole("button", { name: /^Edit note/ }).click();
  await page.getByRole("dialog", { name: "Edit note" }).waitFor();
  await page.screenshot({ path: join(images, "edit-note-mac.png") });

  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z`);
  await track("Night Drive", "original", "arrange");
  await completeWith(page.request, "audio", [sound("Night drive arranged.wav", fade)]);
  // A whole page in one picture would leave the tabs in the middle of it.
  const touch = await (await browser.newContext({ ...devices["iPhone 15"], deviceScaleFactor: 2 })).newPage();
  for (const [colorScheme, name] of [["dark", "this-week-iphone-dark.png"], ["light", "this-week-iphone.png"]] as const) {
    await touch.emulateMedia({ colorScheme });
    await touch.goto(url);
    await touch.getByRole("heading", { level: 1 }).waitFor();
    await touch.evaluate("document.fonts.ready");
    await settle();
    await touch.screenshot({ path: join(images, name) });
  }
  for (const [screen, name] of [[page, "roadmap-mac.png"], [touch, "roadmap-iphone.png"]] as const) {
    await screen.goto(`${url}/roadmap`);
    await screen.getByRole("heading", { level: 1 }).waitFor();
    await screen.evaluate("document.fonts.ready");
    if (screen === touch) await screen.screenshot({ path: join(images, name) });
    else await takeWhole(screen, name);
  }

  await page.getByRole("button", { name: /^Edit Publish/ }).click();
  await page.getByRole("dialog", { name: "Edit objective" }).waitFor();
  await page.screenshot({ path: join(images, "edit-objective-mac.png") });
  await touch.getByRole("button", { name: /^Reorder Publish/ }).tap();
  await touch.getByRole("button", { name: "Save order" }).evaluate((node) => { node.scrollIntoView({ block: "center" }); });
  await touch.screenshot({ path: join(images, "reorder-iphone.png") });

  for (const type of ["loop", "sound"]) await page.request.post(`${url}/api/spins`, { data: { type } });
  await page.request.post(`${url}/api/spins`, { data: { type: "sound" } });
  for (const [screen, name] of [[page, "spin-mac.png"], [touch, "spin-iphone.png"]] as const) {
    await screen.goto(`${url}/spin`);
    await screen.getByRole("heading", { level: 1 }).waitFor();
    await screen.evaluate("document.fonts.ready");
    if (screen === touch) await screen.screenshot({ path: join(images, name) });
    else await takeWhole(screen, name);
  }
  await page.getByRole("button", { name: "Edit the loop lists" }).click();
  await page.getByRole("dialog", { name: "Edit loop lists" }).waitFor();
  await page.screenshot({ path: join(images, "spin-lists-mac.png") });

  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z&dropbox=on`);
  await page.request.get(`${url}/api/this-week`);
  await page.request.post(`${url}/api/menu/swap`, { data: { replaced: "check-spotify-names", replacement: "texture-photos" } });
  await touch.goto(url);
  await touch.getByRole("button", { name: /^Take 20 photos/ }).click();
  const photos = touch.locator("[data-objective=open]");
  await photos.getByLabel(/^Files for/).setInputFiles(["IMG_0412.jpeg", "IMG_0413.jpeg", "IMG_0415.jpeg"].map((name) => ({
    name, mimeType: "image/jpeg", buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2_400_000)]),
  })));
  await photos.getByText("Uploaded", { exact: true }).nth(2).waitFor();
  await photos.getByRole("button", { name: "Pick from Dropbox" }).scrollIntoViewIfNeeded();
  await settle();
  await touch.screenshot({ path: join(images, "complete-iphone.png") });

  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z`);
  await track("Night Drive", "original", "arrange");
  await completeWith(page.request, "audio", [sound("Night drive arranged.wav", fade)]);
  await touch.goto(url);
  await touch.getByRole("list", { name: "This week’s menu" }).waitFor();
  await touch.route("**/api/**", (route) => route.fulfill({ status: 401 }));
  await touch.evaluate("window.dispatchEvent(new Event('focus'))");
  await touch.getByRole("button", { name: "Sign in" }).waitFor();
  await settle();
  await touch.screenshot({ path: join(images, "signed-out-iphone.png") });

  await page.request.post(`${url}/test/clock?now=2027-01-12T15:00:00Z`);
  await completeWith(page.request, "audio", [sound("Night drive mix 1.wav", swell)]);
  await page.goto(`${url}/history`);
  await page.getByRole("button", { name: "Night Drive", exact: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(images, "track-history-mac.png") });

  await page.getByRole("button", { name: "Every week" }).click();
  await page.getByRole("link", { name: "Download everything" }).scrollIntoViewIfNeeded();
  await settle();
  await page.screenshot({ path: join(images, "export-mac.png") });

  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z&push=on`);
  await completeWith(page.request, "audio", [sound("Late bootleg.wav", fade)]);
  await page.request.post(`${url}/test/clock?now=2027-01-12T15:00:00Z`);
  await completeWith(page.request, "audio", [sound("Rain loop.wav", swell)]);
  const opening = (screen: typeof page) => screen.locator("[data-objective=open]");
  for (const screen of [touch, page]) {
    await screen.unrouteAll();
    // Like a browser that hasn't been asked yet. This one refuses every notification.
    await screen.addInitScript("Object.defineProperty(Notification, 'permission', { get: () => 'default' })");
    await screen.goto(url);
    await screen.getByRole("button", { name: /Completed$/ }).click();
    await opening(screen).getByRole("button", { name: "Let it rest" }).click();
    const dialog = screen.getByRole("dialog", { name: "Let it rest" });
    await dialog.getByRole("textbox", { name: /^Note/ }).fill("Drop needs work. Try the bass an octave down.");
    await settle();
    await screen.screenshot({ path: join(images, screen === touch ? "let-it-rest-iphone.png" : "let-it-rest-mac.png") });
    if (screen === page) await dialog.getByRole("button", { name: "Let it rest" }).click();
  }
  await opened.getByText("Resting. Back").waitFor();
  const { weeks } = HistoryView.parse(await (await page.request.get(`${url}/api/history`)).json());
  const earlier = weeks.flatMap((week) => week.completions).find((each) => each.proofs.some((proof) => proof.type === "audio" && proof.name === "Late bootleg.wav"));
  await page.request.post(`${url}/api/rests`, { data: { song: { type: "completion", completion: earlier?.id, title: "Late bootleg" }, weeks: 2, note: "" } });
  await track("Night Drive", "original", "arrange");
  await page.request.post(`${url}/test/clock?now=2027-01-19T15:00:00Z`);
  for (const [screen, name] of [[page, "resting-mac.png"], [touch, "resting-iphone.png"]] as const) {
    // Without a key, the page says nothing about notifications.
    await screen.route("**/api/notifications", (route) => route.fulfill({ json: { key: null } }));
    await screen.goto(url);
    await screen.getByRole("region", { name: "Resting" }).waitFor();
    await settle();
    if (screen === page) {
      await takeWhole(screen, name);
      continue;
    }
    await screen.getByRole("region", { name: "Resting" }).evaluate((node) => { node.scrollIntoView({ block: "center" }); });
    await screen.waitForTimeout(500);
    await screen.screenshot({ path: join(images, name) });
  }
  await touch.getByRole("button", { name: "Have a listen to Rain loop" }).tap();
  await opening(touch).getByRole("note").waitFor();
  await opening(touch).evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await settle();
  await touch.screenshot({ path: join(images, "rested-iphone.png") });

  await page.request.post(`${url}/test/reset?now=2027-01-05T15:00:00Z&push=on`);
  await touch.unrouteAll();
  await touch.goto(url);
  await touch.getByRole("region", { name: "Reminders" }).evaluate((node) => { node.scrollIntoView({ block: "center" }); });
  await settle();
  await touch.screenshot({ path: join(images, "reminders-iphone.png") });
} finally {
  await browser.close();
  server.kill();
}
