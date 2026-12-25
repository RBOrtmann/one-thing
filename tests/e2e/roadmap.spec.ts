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
  await expect(later.getByRole("button", { name: /^Edit/ })).toHaveCount(12);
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

test("adds an objective, moves it up, and changes what kind of work it is", async ({ page }) => {
  await page.goto("/roadmap");
  const stage = page.getByRole("list", { name: "Publish something small on SoundCloud" });
  await page.getByRole("button", { name: "Add to Publish something small on SoundCloud" }).click();
  const dialog = page.getByRole("dialog", { name: "Add objective" });
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Write a title first.");
  await dialog.getByRole("textbox", { name: "Title" }).fill("Ask two friends to listen");
  await dialog.getByRole("checkbox", { name: "Image or PDF" }).uncheck();
  await dialog.getByRole("checkbox", { name: "Written note" }).uncheck();
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose at least one kind of proof.");
  await dialog.getByRole("checkbox", { name: "Written note" }).check();
  await dialog.getByRole("checkbox", { name: "Takes 20 minutes or less" }).check();
  await dialog.getByText("Waits for nothing").click();
  await dialog.getByRole("checkbox", { name: "Make a short original from scratch" }).check();
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toBeHidden();
  await expect(stage.getByRole("listitem").nth(2)).toContainText("Ask two friends to listen");
  await expect(stage.getByRole("listitem").nth(2)).toContainText("After “Make a short original from scratch, rough edges allowed”20 minutes or less");

  await page.getByRole("button", { name: "Reorder Publish something small on SoundCloud" }).click();
  const up = stage.getByRole("button", { name: "Move Ask two friends to listen up" });
  await up.press("Enter");
  await expect(up).toBeFocused();
  await page.getByRole("button", { name: "Save order" }).click();
  await expect(page.getByRole("button", { name: "Save order" })).toBeHidden();
  await page.reload();
  await expect(stage.getByRole("listitem").nth(1)).toContainText("Ask two friends to listen");

  await page.getByRole("button", { name: "Edit Ask two friends to listen" }).click();
  const editing = page.getByRole("dialog", { name: "Edit objective" });
  await expect(editing.getByRole("checkbox", { name: "Written note" })).toBeChecked();
  await expect(editing.getByRole("checkbox", { name: "Image or PDF" })).not.toBeChecked();
  await editing.getByRole("combobox", { name: "Where it belongs" }).selectOption("Ableton, any week, as often as I like");
  await expect(editing.getByRole("checkbox", { name: "Audio" })).toBeChecked();
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(editing).toBeHidden();
  await expect(stage.getByRole("listitem")).toHaveCount(2);
  await page.getByText("Ableton, any week").click();
  await expect(page.getByRole("list", { name: "Ableton, any week" }).getByRole("listitem").last()).toContainText("Ask two friends to listen");
});

test("removes an objective from the roadmap and the menu, and puts it back", async ({ page }) => {
  const title = "Make a short original from scratch, rough edges allowed";
  await page.goto("/");
  const menu = page.getByRole("list", { name: "This week’s menu" });
  await expect(menu).toContainText(title);
  await page.goto("/roadmap");
  const step = page.getByRole("button", { name: `Edit ${title}` });
  await step.click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(step).toBeHidden();
  await expect(page.getByRole("status").getByText(`Removed “${title}”`)).toBeVisible();
  await page.goto("/");
  await expect(menu.getByRole("listitem")).toHaveCount(4);
  await expect(menu).not.toContainText(title);
  await page.goto("/roadmap");
  await page.locator("summary", { hasText: "Removed" }).click();
  await page.getByRole("button", { name: `Put back ${title}` }).click();
  await expect(step).toBeVisible();
  await expect(page.locator("summary", { hasText: "Removed" })).toBeHidden();
});

test("a phone can change the roadmap, and leaves swapping, editing and tracks on the weekly screen to the Mac", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, ...(baseURL === undefined ? {} : { baseURL }),
  });
  const phone = await context.newPage();
  await phone.goto("/roadmap");
  await phone.locator("summary", { hasText: "Become releasable" }).tap();
  const stage = phone.getByRole("list", { name: "Become releasable" });
  await phone.getByRole("button", { name: "Add to Become releasable" }).tap();
  const dialog = phone.getByRole("dialog", { name: "Add objective" });
  await dialog.getByRole("textbox", { name: "Title" }).fill("Print stickers");
  await dialog.getByText("Waits for nothing").tap();
  // Everything in the form can be reached, however long it gets.
  await dialog.getByRole("button", { name: "Add" }).tap();
  await expect(stage.getByRole("listitem").last()).toContainText("Print stickers");
  await phone.getByRole("button", { name: "Reorder Become releasable" }).tap();
  await phone.getByRole("button", { name: "Move Print stickers up" }).tap();
  await phone.getByRole("button", { name: "Save order" }).tap();
  await expect(stage.getByRole("listitem").nth(-2)).toContainText("Print stickers");
  await phone.getByRole("button", { name: "Edit Print stickers" }).tap();
  await phone.getByRole("button", { name: "Remove" }).tap();
  await phone.getByRole("status").getByRole("button", { name: "Put back Print stickers" }).tap();
  await expect(stage).toContainText("Print stickers");
  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(viewport.width);

  await phone.getByRole("link", { name: "This week" }).tap();
  await expect(phone.getByRole("region", { name: "Current track" })).toContainText("on your Mac");
  await expect(phone.getByRole("button", { name: "Choose a track" })).toBeHidden();
  await phone.getByRole("button", { name: /Start a new 8-bar idea/ }).tap();
  const opened = phone.getByRole("dialog", { name: "Start a new 8-bar idea" });
  await expect(opened.getByRole("button")).toHaveText(["Back to the week", "Upload files", "Complete"]);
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

  await page.getByRole("button", { name: "Reorder Become releasable" }).click();
  for (const move of await page.getByRole("button", { name: /^Move/ }).all()) expect((await move.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: `Edit ${"a".repeat(200)}` }).click();
  const dialog = page.getByRole("dialog", { name: "Edit objective" });
  await dialog.locator("summary").click();
  expect(await page.evaluate("(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector('[data-dialog] form'))")).toBe(0);
});
