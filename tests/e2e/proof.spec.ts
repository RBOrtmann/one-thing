import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { silence, tone } from "./sounds.ts";

const fixture = readFileSync(join(import.meta.dirname, "../../packages/adapters/test/fixtures/sound-design-session.zip"));

const wav = (name: string) => ({ name, mimeType: "audio/wav", buffer: tone() });
const mp3 = (name: string) => ({ name, mimeType: "audio/mpeg", buffer: silence() });

const card = (page: Page, title: string) => page.getByRole("button", { name: title });
const opened = (page: Page, title: string) => page.getByRole("dialog", { name: title });

/** Opens an objective and returns its page. */
async function open(page: Page, title: string) {
  await page.goto("/");
  await card(page, title).click();
  return opened(page, title);
}

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

test("completes an objective with an uploaded sound, and lights the week", async ({ page }) => {
  const item = await open(page, "Start a new 8-bar idea");
  const complete = item.getByRole("button", { name: "Complete" });
  await expect(complete).toBeDisabled();
  await expect(item.getByText("90 MB Limit per upload")).toBeVisible();
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await item.getByLabel("Note, if you like").fill("Slow, and in D minor.");
  await complete.click();
  await expect(page.getByRole("heading", { level: 1, name: "This week is won." })).toBeFocused();
  await expect(page.getByText("Week 1, this week, won")).toBeAttached();
  await expect(card(page, "Start a new 8-bar idea")).toContainText("Completed");
  // Only what is completed has a lit button.
  await expect(card(page, "Start a new 8-bar idea").locator(".key[data-look=main]")).toHaveCount(1);
  await expect(page.getByRole("list", { name: "This week’s menu" }).locator(".key[data-look=main]")).toHaveCount(1);
  await expect(page.getByRole("main").getByText("1 of 2 Ableton weeks in January")).toBeVisible();
});

test("uploads four MP3s together, and retries the one that failed without touching the others", async ({ page, request }) => {
  const item = await open(page, "Start a new 8-bar idea");
  const names = ["one.mp3", "two.mp3", "three.mp3", "four.mp3"];
  const sent: string[] = [];
  await page.route("**/api/uploads?**", async (route) => {
    const name = new URL(route.request().url()).searchParams.get("name") ?? "";
    sent.push(name);
    if (name === "three.mp3" && sent.filter((each) => each === name).length === 1) await route.abort();
    else await route.continue();
  });
  await item.getByLabel(/^Files for/).setInputFiles(names.map(mp3));
  await expect(item.getByText("Uploaded", { exact: true })).toHaveCount(3);
  await expect(item.getByRole("alert")).toContainText("The app can't be reached.");
  await item.getByRole("button", { name: "Retry three.mp3" }).click();
  await expect(item.getByText("Uploaded", { exact: true })).toHaveCount(4);
  expect([...sent].sort()).toEqual([...names, "three.mp3"].sort());

  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();
  const history = await (await request.get("/api/history")).text();
  for (const name of names) expect(history).toContain(name);
});

test("refuses files it can't accept, and says what to do", async ({ page }) => {
  const item = await open(page, "Start a new 8-bar idea");
  const files = item.getByLabel(/^Files for/);
  await files.setInputFiles({ name: "notes.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("not a sound") });
  await expect(item.getByText("This isn't an MP3, M4A, WAV, ZIP, PNG, JPG or PDF file.")).toBeVisible();
  await expect(item.getByRole("button", { name: "Retry notes.mp3" })).toHaveCount(0);
  await item.getByRole("button", { name: "Remove notes.mp3" }).click();

  await files.setInputFiles({ name: "session.zip", mimeType: "application/zip", buffer: fixture });
  await expect(item.getByText("This objective doesn’t accept this kind of file. Remove it to continue.")).toBeVisible();
  await expect(item.getByRole("button", { name: "Complete" })).toBeDisabled();
  await item.getByRole("button", { name: "Remove session.zip" }).click();

  const folder = mkdtempSync(join(tmpdir(), "one-thing-large-"));
  try {
    const large = join(folder, "long-set.wav");
    writeFileSync(large, "");
    truncateSync(large, 90_000_001);
    await files.setInputFiles(large);
    await expect(item.getByText("This file is over 90 MB. Export an MP3, or split the ZIP.")).toBeVisible();
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test("lists how many files a ZIP holds", async ({ page, request }) => {
  await request.get("/api/this-week");
  const swapped = await request.post("/api/menu/swap", { data: { replaced: "new-idea", replacement: "three-sounds" } });
  expect(swapped.ok()).toBe(true);
  const item = await open(page, "Save three original sounds");
  await item.getByLabel(/^Files for/).setInputFiles({ name: "session.zip", mimeType: "application/zip", buffer: fixture });
  await expect(item.getByText(/^Uploaded, with \d+ files inside$/)).toBeVisible();
});

test("coming back to the page keeps files that were added", async ({ page, request }) => {
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await request.post("/test/clock?now=2027-01-11T15:00:00Z");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await page.waitForTimeout(300);
  await expect(item.getByText("idea.wav")).toBeVisible();
});

test("a setup objective can be completed with a written finding", async ({ page }) => {
  const item = await open(page, "Open each artist with my name");
  await item.getByLabel(/what you found or decided/).fill("Two of them stopped releasing in 2019.");
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();
});

test("a link can be the proof, and a second completion keeps the keyboard focus", async ({ page, request }) => {
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeFocused();

  await card(page, "Release setup").click();
  await page.getByRole("button", { name: "Swap" }).click();
  await opened(page, "Swap for").getByRole("button", { name: /^Claim matching handles/ }).click();
  const setup = opened(page, "Claim matching handles");
  await expect(setup).toBeFocused();

  await setup.getByLabel("Or paste a link").fill("not a link");
  await setup.getByRole("button", { name: "Complete" }).click();
  await expect(setup.getByRole("alert")).toContainText("Paste the full link");
  await setup.getByLabel("Or paste a link").fill("https://example.com/handle");
  await setup.getByRole("button", { name: "Complete" }).click();
  await expect(card(page, "Claim matching handles")).toContainText("Completed");
  await expect(card(page, "Claim matching handles")).toBeFocused();
  expect(await (await request.get("/api/history")).text()).toContain("https://example.com/handle");
});

test("setup can still be finished in an Ableton-only week, without winning it", async ({ page, request }) => {
  await page.goto("/");
  await request.post("/test/clock?now=2027-01-19T15:00:00Z");
  await page.reload();
  const side = page.getByRole("list", { name: /^Setup you can still finish/ });
  const title = "Search the name on Apple Music";
  await side.getByRole("button", { name: title }).click();
  const item = opened(page, title);
  await expect(item.getByRole("button", { name: "Edit" })).toBeVisible();
  await expect(item.getByRole("button", { name: "Swap" })).toHaveCount(0);
  await item.getByLabel(/what you found or decided/).fill("Checked.");
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(side.getByRole("button", { name: title })).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(`Completed “${title}`);
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByRole("heading", { level: 1, name: "What’s your one thing?" })).toBeVisible();
  await expect(page.getByText("Week 3, this week, still open", { exact: true })).toBeAttached();
});

test("only the week that was won lights up, not the next one", async ({ page, request }) => {
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await item.getByRole("button", { name: "Complete" }).click();
  const lighting = page.locator(".animate-light");
  await expect(lighting).toHaveCount(1);
  await request.post("/test/clock?now=2027-01-11T15:00:00Z");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await expect(page.getByText("January 11 to 17")).toBeVisible();
  await expect(lighting).toHaveCount(0);
});

test("completing a form kept from last week still says what happened", async ({ page, request }) => {
  await page.goto("/");
  await request.post("/test/clock?now=2027-01-17T15:00:00Z");
  await page.reload();
  const title = "Open each artist with my name";
  await card(page, title).click();
  const item = opened(page, title);
  await item.getByLabel(/what you found or decided/).fill("Two of them.");
  // The new week is Ableton-only, so this task moves off the menu.
  await request.post("/test/clock?now=2027-01-18T15:00:00Z");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByText("January 18 to 24")).toBeVisible();
  await expect(page.getByRole("status")).toContainText(`Completed “${title}`);
  await expect(page.getByRole("status")).toBeFocused();
});

test("what I completed last week isn't announced again in the new week", async ({ page, request }) => {
  const won = await open(page, "Start a new 8-bar idea");
  await won.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await won.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeFocused();
  await card(page, "Release setup").click();
  const extra = opened(page, "Open each artist with my name");
  await extra.getByLabel(/what you found or decided/).fill("Two of them.");
  await extra.getByRole("button", { name: "Complete" }).click();
  await expect(card(page, "Open each artist with my name")).toContainText("Completed");

  await request.post("/test/clock?now=2027-01-11T15:00:00Z");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await expect(page.getByText("January 11 to 17")).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("closing an objective keeps what was added to it", async ({ page }) => {
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await item.getByLabel("Note, if you like").fill("Half a thought");
  await item.getByRole("button", { name: "Back to the week" }).click();
  await expect(item).toBeHidden();
  await card(page, "Start a new 8-bar idea").click();
  await expect(item.getByText("idea.wav")).toBeVisible();
  await expect(item.getByLabel("Note, if you like")).toHaveValue("Half a thought");
});

test("winning floods the window with orange, then leaves the week usable", async ({ page }) => {
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  const flood = page.locator("main > .bg-flame");
  await expect(flood).toBeHidden();
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(flood).toBeVisible();
  await expect(flood).toBeHidden();
  await card(page, "Release setup").click();
  await expect(opened(page, "Open each artist with my name")).toBeVisible();
});

test("with reduced motion, a win shows no flood", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "This week is won." })).toBeFocused();
  await expect(page.locator("main > .bg-flame")).toBeHidden();
});

test("Escape still closes an objective after the button with the focus is gone", async ({ page }) => {
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByLabel(/^Files for/).setInputFiles([wav("one.wav"), wav("two.wav")]);
  await expect(item.getByText("Uploaded", { exact: true })).toHaveCount(2);
  await item.getByRole("button", { name: "Remove one.wav" }).click();
  await expect(item.getByText("one.wav")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(item).toBeHidden();
  await expect(card(page, "Start a new 8-bar idea")).toBeFocused();

  await card(page, "Start a new 8-bar idea").click();
  await page.route("**/api/completions", (route) => route.abort());
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(item.getByRole("alert")).toContainText("The app can't be reached.");
  await page.keyboard.press("Escape");
  await expect(item).toBeHidden();
});
