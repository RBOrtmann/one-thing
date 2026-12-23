import { expect, test, type Page } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { silence, tone } from "./sounds.ts";

const fixture = readFileSync(join(import.meta.dirname, "../../packages/adapters/test/fixtures/sound-design-session.zip"));

const wav = (name: string) => ({ name, mimeType: "audio/wav", buffer: tone() });
const mp3 = (name: string) => ({ name, mimeType: "audio/mpeg", buffer: silence() });

/** Opens an objective and returns its place on the menu. */
async function open(page: Page, title: string) {
  await page.goto("/");
  const item = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: title }) });
  await item.getByRole("button", { name: title }).click();
  return item;
}

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

test("completes an objective with an uploaded sound, and lights the week", async ({ page }) => {
  const item = await open(page, "Start a new 8-bar idea");
  const complete = item.getByRole("button", { name: "Complete" });
  await expect(complete).toBeDisabled();
  await expect(item.getByText("Add audio files to complete this, up to 90 MB each")).toBeVisible();
  await item.getByLabel(/^Files for/).setInputFiles(wav("idea.wav"));
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await item.getByLabel("Note, if you like").fill("Slow, and in D minor.");
  await complete.click();
  await expect(page.getByRole("heading", { level: 1, name: "This week is won." })).toBeFocused();
  await expect(page.getByText("Week 1, this week, won")).toBeAttached();
  await expect(item.getByText("Completed", { exact: true })).toBeVisible();
  await expect(page.getByText("1 of 2 Ableton weeks in January")).toBeVisible();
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

test("a setup objective can be completed with a written finding, or a link", async ({ page }) => {
  const item = page.getByRole("listitem").filter({ has: page.getByLabel(/what you found or decided/) }).first();
  await page.goto("/");
  await item.getByRole("button").first().click();
  await item.getByLabel(/what you found or decided/).fill("Two of them stopped releasing in 2019.");
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();
});

test("setup can still be finished in an Ableton-only week, without winning it", async ({ page, request }) => {
  await page.goto("/");
  await request.post("/test/clock?now=2027-01-19T15:00:00Z");
  await page.reload();
  const side = page.getByRole("list", { name: /^Setup you can still finish/ });
  await side.getByRole("button").first().click();
  await expect(side.getByRole("button", { name: "Swap" })).toHaveCount(0);
  const before = await side.getByRole("listitem").count();
  await side.getByLabel(/what you found or decided/).first().fill("Checked.");
  await side.getByRole("button", { name: "Complete" }).first().click();
  await expect(side.getByRole("listitem")).not.toHaveCount(before + 1);
  await expect(page.getByText("Week 3, won")).toHaveCount(0);
});
