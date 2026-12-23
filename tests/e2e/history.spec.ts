import { devices, expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { completeWith } from "./complete.ts";
import { silence, tone } from "./sounds.ts";

const fixture = readFileSync(join(import.meta.dirname, "../../packages/adapters/test/fixtures/sound-design-session.zip"));
const player = (page: Page) => page.getByRole("region", { name: "Player" });

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

test("a sound uploaded on the Mac plays on an iPhone-sized screen", async ({ page, browser, baseURL }) => {
  await page.goto("/");
  const title = "Start a new 8-bar idea";
  const item = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: title }) });
  await item.getByRole("button", { name: title }).click();
  await item.getByLabel(/^Files for/).setInputFiles({ name: "Night drive.mp3", mimeType: "audio/mpeg", buffer: silence(20) });
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();

  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];
  const context = await browser.newContext({
    viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, ...(baseURL === undefined ? {} : { baseURL }),
  });
  const phone = await context.newPage();
  await phone.goto("/");
  await phone.getByRole("link", { name: "History" }).tap();
  const week = phone.getByRole("listitem").filter({ hasText: "January 4 to 10" });
  await expect(week.getByRole("heading", { name: title })).toBeVisible();
  await week.getByRole("button", { name: "Play Night drive.mp3" }).tap();
  await expect(week.getByRole("button", { name: "Pause Night drive.mp3" })).toBeVisible();
  await expect(player(phone)).toContainText(/0:0[1-9] of 0:(19|20)/);
  await player(phone).getByRole("button", { name: "Pause Night drive.mp3" }).tap();
  await expect(week.getByRole("button", { name: "Play Night drive.mp3" })).toBeVisible();

  const box = await player(phone).boundingBox();
  expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(viewport.height);
  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(viewport.width);
  await context.close();
});

test("four sounds are one set, and each one plays", async ({ page, request }) => {
  const names = ["Kick.wav", "Bass.wav", "Pad.wav", "Lead.wav"];
  await completeWith(request, "audio", names.map((name) => ({ name, content: tone(5) })));
  await page.goto("/history");
  const set = page.getByRole("list", { name: "4 sounds" });
  await expect(set.getByRole("listitem")).toHaveCount(4);
  for (const name of names) {
    await set.getByRole("button", { name: `Play ${name}` }).click();
    await expect(player(page)).toContainText(name);
    await expect(player(page)).toContainText(/0:0\d of 0:05/);
    // Only one plays at a time.
    await expect(set.getByRole("button", { name: /^Pause/ })).toHaveCount(1);
  }
});

test("the waveform moves through the sound, with a pointer or the keyboard", async ({ page, request }) => {
  await completeWith(request, "audio", [{ name: "Long.wav", content: tone(100) }]);
  await page.goto("/history");
  const slider = page.getByRole("slider", { name: "Position in Long.wav" });
  await expect(slider).toHaveAttribute("aria-valuetext", "Not started");
  const box = await slider.boundingBox();
  if (box === null) throw new Error("The slider isn't on the screen");
  await slider.click({ position: { x: box.width / 2, y: box.height / 2 } });
  await expect(player(page)).toContainText(/(0:49|0:5\d) of 1:40/);
  await player(page).getByRole("button", { name: "Pause Long.wav" }).click();
  await slider.focus();
  await page.keyboard.press("End");
  await expect(player(page)).toContainText("1:40 of 1:40");
  await page.keyboard.press("Home");
  await expect(player(page)).toContainText("0:00 of 1:40");
  await page.keyboard.press("ArrowRight");
  await expect(player(page)).toContainText("0:01 of 1:40");
});

test("says so when a sound can't be played", async ({ page, request }) => {
  await completeWith(request, "audio", [{ name: "Broken.mp3", content: Buffer.from("ID3 but nothing that plays") }]);
  await page.goto("/history");
  await page.getByRole("button", { name: "Play Broken.mp3" }).click();
  await expect(player(page).getByRole("alert")).toContainText("This sound can't be played here.");
});

test("shows ZIP contents, images, links and notes, and states a missed week plainly", async ({ page, request }) => {
  await page.goto("/history");
  await expect(page.getByText("Complete an objective, and it shows up here with its proof.")).toBeVisible();

  await request.get("/api/this-week");
  await request.post("/api/menu/swap", { data: { replaced: "new-idea", replacement: "three-sounds" } });
  await completeWith(request, "archive", [{ name: "session.zip", content: fixture }], "Mostly bass.");
  await completeWith(request, "note", [{ text: "Two of them\nare quiet." }]);
  await request.post("/test/clock?now=2027-01-19T15:00:00Z");
  await completeWith(request, "document", [{ name: "Proof.png", content: await page.screenshot() }]);
  await request.post("/test/clock?now=2027-01-26T15:00:00Z");
  await completeWith(request, "link", [{ url: "https://example.com/handle" }]);
  await page.reload();
  await expect(page.getByRole("heading", { name: "January 25 to 31, not won yet" })).toBeVisible();
  await request.post("/test/clock?now=2027-02-02T15:00:00Z");
  await page.reload();

  const weeks = page.getByRole("list", { name: "Weeks" });
  await expect(weeks.getByRole("heading", { level: 2 })).toHaveText([
    "January 25 to 31, not won", "January 18 to 24", "January 11 to 17", "January 4 to 10",
  ]);
  await expect(weeks.getByRole("link", { name: "https://example.com/handle" })).toHaveAttribute("href", "https://example.com/handle");
  const image = weeks.getByRole("img", { name: "Proof.png" });
  await image.scrollIntoViewIfNeeded();
  await expect(image).toHaveJSProperty("naturalWidth", 1280);
  await expect(weeks.getByText("Nothing this week")).toHaveCount(1);
  await expect(weeks.getByText("Mostly bass.")).toBeVisible();
  await expect(weeks.getByText(/Two of them/)).toBeVisible();
  await weeks.getByText("session.zip, 3 files").click();
  await expect(weeks.getByRole("list", { name: "Inside session.zip" }).getByRole("listitem")).toHaveText([
    "Racks/Warm bass.adg", "Racks/Höhen.adv", "Samples/Kick 01.wav",
  ]);
  const download = page.waitForEvent("download");
  await weeks.getByRole("link", { name: /^Download/ }).click();
  expect((await download).suggestedFilename()).toBe("session.zip");
});

test("says so when the history can't be loaded", async ({ page }) => {
  await page.route("**/api/history", (route) => route.abort());
  await page.goto("/history");
  await expect(page.getByRole("alert")).toContainText("The app can't be reached.");
  await page.unroute("**/api/history");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "History" })).toBeVisible();
});
