import { devices, expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { completeWith } from "./complete.ts";
import { silence, tone } from "./sounds.ts";

const fixture = readFileSync(join(import.meta.dirname, "../../packages/adapters/test/fixtures/sound-design-session.zip"));
const player = (page: Page) => page.getByRole("region", { name: "Player" });
const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];
const iPhone = { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

test("a sound uploaded on the Mac plays on an iPhone-sized screen", async ({ page, browser, baseURL }) => {
  await page.goto("/");
  const title = "Start a new 8-bar idea";
  await page.getByRole("button", { name: title }).click();
  const item = page.getByRole("dialog", { name: title });
  await item.getByLabel(/^Files for/).setInputFiles({ name: "Night drive.mp3", mimeType: "audio/mpeg", buffer: silence(20) });
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();

  const context = await browser.newContext({ ...iPhone, ...(baseURL === undefined ? {} : { baseURL }) });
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

  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(iPhone.viewport.width);
  await context.close();
});

test("scrolling with a thumb on a waveform only scrolls, and sideways it moves through the sound", async ({ browser, request, baseURL }) => {
  await completeWith(request, "audio", ["One.wav", "Two.wav", "Three.wav", "Four.wav", "Five.wav", "Six.wav", "Seven.wav"].map((name) => ({
    name, content: tone(100),
  })));
  const context = await browser.newContext({ ...iPhone, ...(baseURL === undefined ? {} : { baseURL }) });
  const phone = await context.newPage();
  await phone.goto("/history");
  const touch = await context.newCDPSession(phone);
  const slide = async (name: string, x: number, y: number) => {
    const box = await phone.getByRole("slider", { name: `Position in ${name}` }).boundingBox();
    if (box === null) throw new Error(`${name} isn't on the screen`);
    const start = { x: box.x + box.width / 4, y: box.y + box.height / 2 };
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
    for (let step = 1; step <= 10; step += 1) {
      const point = { x: start.x + (x * box.width * step) / 10, y: start.y + (y * step) / 10 };
      await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
    }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await slide("Three.wav", 0, -150);
  await expect.poll(() => phone.evaluate("window.scrollY")).toBeGreaterThan(50);
  await phone.waitForTimeout(300);
  await expect(player(phone)).toHaveCount(0);

  // How far the page glides varies, so the next sound can still be below the screen.
  await phone.getByRole("slider", { name: "Position in Four.wav" }).scrollIntoViewIfNeeded();
  await slide("Four.wav", 0.5, 0);
  await expect(player(phone)).toContainText("Four.wav");
  await expect(player(phone)).toContainText(/1:1[4-9] of 1:40/);
  await slide("Four.wav", 0, 100);
  await phone.waitForTimeout(300);
  await expect(player(phone)).toContainText(/1:1[4-9] of 1:40/);
  await context.close();
});

test("a week from an earlier year says which one", async ({ page, request }) => {
  await request.post("/test/reset?now=2026-12-22T15:00:00Z");
  await completeWith(request, "audio", [{ name: "Old.wav", content: tone() }]);
  await request.post("/test/clock?now=2027-01-05T15:00:00Z");
  await completeWith(request, "audio", [{ name: "New.wav", content: tone() }]);
  await page.goto("/history");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "January 4 to 10", "December 28 to January 3", "December 21 to 27, 2026",
  ]);
});

test("something completed with a sound fits a small phone, in History and opened from the menu", async ({ page, request }) => {
  const title = await completeWith(request, "audio", [{ name: "Growl.wav", content: tone(5) }]);
  const widths = [320, 360, 375, 389, 390];
  // Everything in the device, and the device itself, ends before the wall at the side.
  const rightOf = (device: Locator) => device.evaluate((node) =>
    Math.max(...[node, ...node.querySelectorAll(".screen, .well, .knob")].map((part) => part.getBoundingClientRect().right)));
  await page.goto("/history");
  await expect(page.getByRole("button", { name: /^Play/ })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect(await rightOf(page.locator("main .device").first()), `History at ${width}`).toBeLessThanOrEqual(width - 20);
  }
  await page.goto("/");
  await page.getByRole("list", { name: "This week’s menu" }).getByRole("button", { name: title }).click();
  const opened = page.locator("[data-objective=open]");
  await expect(opened.getByRole("button", { name: /^Play/ })).toBeVisible();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect(await rightOf(opened.locator(".device").first()), `Opened at ${width}`).toBeLessThanOrEqual(width - 12);
  }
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
  /** Presses a key, and checks that the sound is still there a moment later. */
  const press = async (key: string, place: RegExp) => {
    await page.keyboard.press(key);
    await expect(player(page)).toContainText(place);
    await page.waitForTimeout(150);
    await expect(player(page)).toContainText(place);
  };

  await page.mouse.click(box.x + box.width * 0.3037, box.y + box.height / 2);
  await expect(player(page)).toContainText(/0:3[0-2] of 1:40/);
  await press("ArrowRight", /0:3[5-9] of 1:40/);
  await press("End", /1:40 of 1:40/);

  await page.mouse.click(box.x + box.width * 0.5037, box.y + box.height / 2);
  await expect(player(page)).toContainText(/0:5[0-2] of 1:40/);
  // Reaching the end paused it, so these keys move a paused sound. The ones above moved a playing one.
  await expect(player(page).getByRole("button", { name: "Play Long.wav" })).toBeVisible();
  await press("ArrowLeft", /0:4[5-7] of 1:40/);
  await press("PageUp", /0:5[5-7] of 1:40/);
  await press("Home", /0:00 of 1:40/);
  await press("ArrowRight", /0:05 of 1:40/);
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
  await expect(weeks.getByRole("note").filter({ hasText: "Mostly bass." })).toBeVisible();
  await expect(weeks.getByRole("note").filter({ hasText: /Two of them/ })).toBeVisible();
  await weeks.getByText("session.zip, 3 files").click();
  await expect(weeks.getByRole("list", { name: "Inside session.zip" }).getByRole("listitem")).toHaveText([
    "Racks/Warm bass.adg", "Racks/Höhen.adv", "Samples/Kick 01.wav",
  ]);
  const download = page.waitForEvent("download");
  await weeks.getByRole("link", { name: /^Download/ }).click();
  expect((await download).suggestedFilename()).toBe("session.zip");
});

test("everything can be downloaded on the Mac, and the phone leaves it out", async ({ page, request, browser, baseURL }) => {
  await completeWith(request, "audio", [{ name: "One.wav", content: tone() }, { name: "Two.wav", content: tone() }]);
  await page.goto("/history");
  const copy = page.getByRole("region", { name: "Keep a copy" });
  await expect(copy).toContainText("with 2 proof files");
  const download = page.waitForEvent("download");
  await copy.getByRole("link", { name: "Download everything" }).click();
  expect((await download).suggestedFilename()).toBe("one-thing-2027-01-05.tar");
  expect(await (await download).failure()).toBeNull();

  const context = await browser.newContext({ ...iPhone, ...(baseURL === undefined ? {} : { baseURL }) });
  const phone = await context.newPage();
  await phone.goto("/history");
  await expect(phone.getByRole("list", { name: "Weeks" })).toBeVisible();
  await expect(phone.getByRole("region", { name: "Keep a copy" })).toHaveCount(0);
  await context.close();
});

test("a note can be added, changed and removed long after completing, and a single sound shows its name", async ({ page, request }) => {
  const title = await completeWith(request, "audio", [{ name: "Growl.wav", content: tone(5) }]);
  await request.post("/test/clock?now=2027-02-02T15:00:00Z");
  await page.goto("/history");
  const entry = page.getByRole("region", { name: title });
  await expect(entry.getByText("Growl.wav", { exact: true })).toBeVisible();

  const write = async (button: string, text: string) => {
    await entry.getByRole("button", { name: `${button}: ${title}` }).click();
    const dialog = page.getByRole("dialog", { name: button });
    await dialog.getByRole("textbox", { name: "Note" }).fill(text);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
  };
  await write("Add a note", "Mostly bass.");
  await expect(entry.getByRole("note")).toHaveText("Mostly bass.");
  await expect(entry.getByRole("button", { name: `Edit note: ${title}` })).toBeFocused();
  await write("Edit note", "Based on https://example.com/lesson");
  await page.reload();
  await expect(entry.getByRole("note").getByRole("link", { name: "https://example.com/lesson" })).toBeVisible();
  await write("Edit note", "");
  await expect(entry.getByRole("note")).toHaveCount(0);
});

test("a note can be edited on an iPhone, in the history and on the weekly screen", async ({ browser, request, baseURL }) => {
  const title = await completeWith(request, "audio", [{ name: "Growl.wav", content: tone(5) }], "Mostly bass.");
  const context = await browser.newContext({ ...iPhone, ...(baseURL === undefined ? {} : { baseURL }) });
  const phone = await context.newPage();
  const write = async (text: string) => {
    await phone.getByRole("button", { name: /^Edit note/ }).tap();
    const dialog = phone.getByRole("dialog", { name: "Edit note" });
    await dialog.getByRole("textbox", { name: "Note" }).fill(text);
    await dialog.getByRole("button", { name: "Save" }).tap();
    await expect(dialog).toHaveCount(0);
    await expect(phone.getByRole("note")).toHaveText(text);
  };
  await phone.goto("/history");
  await write("Mostly treble.");
  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(iPhone.viewport.width);
  await phone.goto("/");
  await phone.getByRole("list", { name: "This week’s menu" }).getByRole("button", { name: title }).tap();
  await expect(phone.getByRole("note")).toHaveText("Mostly treble.");
  await write("A bit of both.");
  await context.close();
});

test("a note that is the proof can be changed but not emptied", async ({ page, request }) => {
  const title = await completeWith(request, "note", [{ text: "Two are quiet." }]);
  await page.goto("/history");
  const entry = page.getByRole("region", { name: title });
  await entry.getByRole("button", { name: `Edit note: ${title}` }).click();
  const dialog = page.getByRole("dialog", { name: "Edit note" });
  const field = dialog.getByRole("textbox", { name: "Note" });
  await expect(field).toHaveValue("Two are quiet.");
  await field.fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("This note is the proof, so it can't be empty.");
  await field.fill("Three are quiet.");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(entry.getByRole("note")).toHaveText("Three are quiet.");
});

test("says so when the history can't be loaded", async ({ page }) => {
  await page.route("**/api/history", (route) => route.abort());
  await page.goto("/history");
  await expect(page.getByRole("alert")).toContainText("The app can't be reached.");
  await page.unroute("**/api/history");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "History" })).toBeVisible();
});
