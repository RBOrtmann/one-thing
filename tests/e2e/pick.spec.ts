import { devices, expect, test, type Page } from "@playwright/test";
import { tone } from "./sounds.ts";

// Dropbox's own script and window are stand-ins here, so the real picker still needs a check by hand.
const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z&dropbox=on");
});

/** Answers as if these files had been picked, and remembers what was asked for. */
async function standInForDropbox(page: Page, files: readonly { readonly name: string; readonly link: string }[]) {
  const picked = JSON.stringify(files.map((each) => ({ ...each, bytes: tone().length, icon: "https://example.com/icon" })));
  await page.route("https://www.dropbox.com/**", (route) => route.fulfill({
    contentType: "text/javascript",
    body: `window.Dropbox = { choose: (options) => { window.asked = { key: document.getElementById("dropboxjs").dataset.appKey, ...options }; options.success(${picked}); } };`,
  }));
}

async function open(page: Page, title: string | RegExp) {
  await page.goto("/");
  await page.getByRole("button", { name: title }).click();
  return page.locator("[data-objective=open]");
}

test("completes an objective with sounds picked from Dropbox, and leaves out one whose link has expired", async ({ page, request }) => {
  await standInForDropbox(page, [{ name: "Loop.wav", link: "fresh" }, { name: "Old.wav", link: "expired" }]);
  const item = await open(page, "Start a new 8-bar idea");
  await expect(item.getByText("can be up to 150 MB")).toBeVisible();
  await expect.poll(() => page.evaluate("typeof window.Dropbox")).toBe("object");
  await item.getByRole("button", { name: "Pick from Dropbox" }).click();
  expect(await page.evaluate("window.asked")).toMatchObject({
    key: "app-key", linkType: "direct", multiselect: true, extensions: [".mp3", ".m4a", ".wav"], sizeLimit: 150_000_000,
  });
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await expect(item.getByRole("alert")).toContainText("Dropbox no longer offers this file.");
  await expect(item.getByRole("button", { name: "Retry Old.wav" })).toHaveCount(0);
  await item.getByRole("button", { name: "Remove Old.wav" }).click();
  await item.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();
  // The waveform is measured from the app's own copy.
  expect(await (await request.get("/api/history")).text()).toMatch(/"waveform":\[\d+,/);
});

for (const [when, held] of [["copied", "**/api/uploads/picked"], ["measured", "**/api/files/**"]] as const) {
  test(`removing files that are still being ${when} makes room for the next one`, async ({ page }) => {
    await standInForDropbox(page, ["One", "Two", "Three", "Four"].map((name) => ({ name: `${name}.wav`, link: "fresh" })));
    let count = 0;
    await page.route(held, async (route) => {
      count += 1;
      // The first three never get an answer.
      if (count > 3) await route.continue();
    });
    const item = await open(page, "Start a new 8-bar idea");
    await expect.poll(() => page.evaluate("typeof window.Dropbox")).toBe("object");
    await item.getByRole("button", { name: "Pick from Dropbox" }).click();
    await expect.poll(() => count).toBe(3);
    await expect(item.getByText("Copying from Dropbox")).toHaveCount(4);
    for (const name of ["One", "Two", "Three"]) await item.getByRole("button", { name: `Remove ${name}.wav` }).click();
    await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
    await expect(item.getByRole("button", { name: "Complete" })).toBeEnabled();
  });
}

test("says so when Dropbox's file picker can't load, and offers it again", async ({ page }) => {
  await page.route("https://www.dropbox.com/**", (route) => route.abort());
  const item = await open(page, "Start a new 8-bar idea");
  await item.getByRole("button", { name: "Pick from Dropbox" }).click();
  await expect(item.getByRole("alert")).toContainText("file picker didn’t load");
  await standInForDropbox(page, [{ name: "Loop.wav", link: "fresh" }]);
  await item.getByRole("button", { name: "Back to the week" }).click();
  await page.getByRole("button", { name: "Start a new 8-bar idea" }).click();
  await expect.poll(() => page.evaluate("typeof window.Dropbox")).toBe("object");
  await item.getByRole("button", { name: "Pick from Dropbox" }).click();
  await expect(item.getByText("Uploaded", { exact: true })).toBeVisible();
  await expect(item.getByRole("alert")).toHaveCount(0);
});

test("offers no picking, and loads nothing from Dropbox, where the app has no Dropbox", async ({ page, request }) => {
  const asked: string[] = [];
  page.on("request", (sent) => {
    if (sent.url().includes("dropbox.com")) asked.push(sent.url());
  });
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
  const ready = page.waitForResponse("**/api/picker");
  const item = await open(page, "Start a new 8-bar idea");
  await ready;
  await expect(item.getByRole("button", { name: "Upload files" })).toBeVisible();
  await expect(item.getByRole("button", { name: "Pick from Dropbox" })).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("a phone completes an objective with twenty photos, sending a few at a time", async ({ browser, baseURL, request }) => {
  await request.get("/api/this-week");
  const swapped = await request.post("/api/menu/swap", { data: { replaced: "check-spotify-names", replacement: "texture-photos" } });
  expect(swapped.ok(), await swapped.text()).toBe(true);
  const context = await browser.newContext({
    viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, ...(baseURL === undefined ? {} : { baseURL }),
  });
  const phone = await context.newPage();
  await phone.route("https://www.dropbox.com/**", (route) => route.abort());
  let sending = 0;
  let most = 0;
  await phone.route("**/api/uploads?**", async (route) => {
    sending += 1;
    most = Math.max(most, sending);
    await phone.waitForTimeout(20);
    const answer = await route.fetch();
    sending -= 1;
    await route.fulfill({ response: answer });
  });
  const item = await open(phone, /photos/);
  await expect(item.getByRole("button", { name: "Add photos or files" })).toBeVisible();
  await expect(item.getByRole("button", { name: "Swap" })).toHaveCount(0);
  await expect(item.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await item.getByLabel(/^Files for/).setInputFiles(Array.from({ length: 20 }, (_, index) => ({
    name: `IMG_${index}.jpeg`, mimeType: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, index]),
  })));
  await expect(item.getByText("Uploaded", { exact: true })).toHaveCount(20);
  expect(most).toBe(3);
  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(viewport.width);
  await item.getByRole("button", { name: "Complete" }).tap();
  await expect(phone.getByRole("heading", { name: "This week is won." })).toBeVisible();
  await context.close();
});
