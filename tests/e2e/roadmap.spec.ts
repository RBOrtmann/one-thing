import { devices, expect, test } from "@playwright/test";
import { completeWith } from "./complete.ts";

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

test("shows the current stage in full, and opens the others with the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Roadmap" }).click();
  await expect(page.getByRole("link", { name: "Roadmap" })).toHaveAttribute("aria-current", "page");
  const current = page.getByRole("region", { name: "Publish something small on SoundCloud" });
  await expect(current).toContainText("Stage 1, where you are now");
  await expect(current.getByRole("listitem")).toHaveCount(2);
  await expect(current.getByRole("listitem").nth(1)).toContainText("After “Make a short original from scratch, rough edges allowed”");

  const later = page.getByRole("list", { name: "Become releasable" });
  await expect(later).toBeHidden();
  await page.locator("summary", { hasText: "Become releasable" }).press("Enter");
  await expect(later).toBeVisible();
  await expect(later.getByRole("listitem").first()).toHaveText("Choose a working artist name, done");
  await expect(later.getByRole("button")).toHaveCount(12);
});

test("moves on to the next stage once every step is done", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "Loop 3", kind: "original", from: "publish" } });
  await completeWith(request, "link", [{ url: "https://soundcloud.com/example-artist/loop-3" }]);
  await page.goto("/roadmap");
  await expect(page.getByRole("region", { name: "Become releasable" })).toContainText("Stage 2, where you are now");
  await expect(page.getByRole("listitem").filter({ hasText: "Publish something small on SoundCloud" })).toContainText("2 of 2 done");
});

test("edits a step, and one for any week", async ({ page }) => {
  await page.goto("/roadmap");
  await page.getByText("Ableton, any week").click();
  for (const title of ["Make a short original from scratch, rough edges allowed", "Start a new 8-bar idea"]) {
    await page.getByRole("button", { name: `Edit ${title}` }).click();
    await page.getByRole("textbox", { name: "Title" }).fill(`New: ${title}`);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByRole("button", { name: `Edit New: ${title}` })).toBeFocused();
  }
});

test("a phone shows everything and changes nothing", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, ...(baseURL === undefined ? {} : { baseURL }),
  });
  const phone = await context.newPage();
  await phone.goto("/roadmap");
  await phone.getByText("Become releasable").tap();
  await expect(phone.getByRole("list", { name: "Become releasable" })).toBeVisible();
  await expect(phone.getByRole("button")).toHaveCount(0);
  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(viewport.width);

  await phone.getByRole("link", { name: "This week" }).tap();
  await expect(phone.getByRole("region", { name: "Current track" })).toContainText("on your Mac");
  await expect(phone.getByRole("button", { name: "Choose a track" })).toBeHidden();
  await phone.getByRole("button", { name: /Start a new 8-bar idea/ }).tap();
  const opened = phone.getByRole("dialog", { name: "Start a new 8-bar idea" });
  await expect(opened).toContainText("Complete this on your Mac.");
  await expect(opened.getByRole("button")).toHaveText(["Back to the week"]);
  await context.close();
});

test("everything I can press is at least 44 pixels high, and a long title fits a narrow window", async ({ page, request }) => {
  await request.patch("/api/objectives/short-original", { data: { title: "a".repeat(200) } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/roadmap");
  await page.getByText("Become releasable").click();
  const targets = await page.locator("a:visible, button:visible, summary:visible").all();
  expect(targets.length).toBeGreaterThan(15);
  for (const target of targets) expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});
