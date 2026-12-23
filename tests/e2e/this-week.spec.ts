import { expect, test } from "@playwright/test";

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset");
});

test("shows the week, its menu, the Ableton count and the year", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What’s your one thing?");
  await expect(page.getByText("January 4 to 10")).toBeVisible();
  await expect(page.getByText("0 of 2 Ableton weeks in January")).toBeVisible();
  await expect(page.getByRole("list", { name: "This week’s menu" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("region", { name: "2027, one pad per week" }).getByRole("listitem")).toHaveCount(52);
  await expect(page.getByText("Week 1, this week, still open")).toBeAttached();
});

test("swaps an objective, using only the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Open each artist called Merco/ }).press("Enter");
  await page.getByRole("button", { name: "Swap" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Swap for" });
  await expect(dialog.getByRole("button", { name: /Claim matching handles/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Start a new 8-bar idea/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: /Claim matching handles/ }).press("Enter");
  await expect(dialog).toBeHidden();
  const menu = page.getByRole("list", { name: "This week’s menu" });
  await expect(menu).toContainText("Claim matching handles");
  await expect(menu).not.toContainText("Merco");
  const swappedIn = menu.getByRole("button", { name: /Claim matching handles/ });
  await expect(swappedIn).toBeFocused();
  await expect(swappedIn).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(menu).toContainText("Claim matching handles");
});

test("edits an objective, and explains an empty title", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("  ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Write a title first.")).toBeVisible();
  await title.fill("Start a 16-bar idea");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: /Start a 16-bar idea/ })).toBeVisible();
});

test("Escape closes a dialog and returns to the button that opened it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Swap" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Swap" })).toBeFocused();
});

test("explains an Ableton-only week, and a month that will end short", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByText("January 4 to 10")).toBeVisible();
  await request.post("/test/clock?now=2027-01-19T15:00:00Z");
  await page.reload();
  await expect(page.getByText("Only Ableton objectives can win this week, because January needs every week it has left.")).toBeVisible();
  await expect(page.getByText("Week 1, missed")).toBeAttached();
  await request.post("/test/clock?now=2027-01-26T15:00:00Z");
  await page.reload();
  await expect(page.getByText("January will end short. Anything can win this week.")).toBeVisible();
});

test("says so when the app can't be reached", async ({ page }) => {
  await page.route("**/api/this-week", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("The app can't be reached.");
  await page.unroute("**/api/this-week");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("a page left open shows the new week when I come back to it", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByText("January 4 to 10")).toBeVisible();
  await request.post("/test/clock?now=2027-01-11T15:00:00Z");
  await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await expect(page.getByText("January 11 to 17")).toBeVisible();
});

test("a refresh that fails or interrupts an edit loses nothing", async ({ page }) => {
  const comeBack = () => page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("Half a thought");
  await comeBack();
  await expect(title).toHaveValue("Half a thought");
  await page.keyboard.press("Escape");

  let failed = 0;
  await page.route("**/api/this-week", async (route) => {
    await route.abort();
    failed += 1;
  });
  await comeBack();
  await expect.poll(() => failed).toBe(1);
  await expect(page.getByRole("button", { name: /Start a new 8-bar idea/ })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("an answer that arrives late doesn't bring back the old menu", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  const slow: (() => Promise<void>)[] = [];
  await page.route("**/api/this-week", async (route) => {
    const response = await route.fetch();
    if (slow.length === 0) slow.push(() => route.fulfill({ response }));
    else await route.fulfill({ response });
  });
  await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await expect.poll(() => slow.length).toBe(1);
  await page.getByRole("button", { name: "Swap" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Finish a mix pass/ }).click();
  await expect(page.getByRole("button", { name: /Finish a mix pass/ })).toBeFocused();
  const [finish] = slow;
  await finish?.();
  await page.waitForTimeout(200);
  await expect(page.getByRole("button", { name: /Finish a mix pass/ })).toBeVisible();
});

test("everything I can press is at least 44 pixels high", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Edit" }).waitFor();
  for (const target of await page.locator("a:visible, button:visible").all()) {
    expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
});

test("fits a narrow window, even with a long title", async ({ page, request }) => {
  await request.patch("/api/objectives/new-idea", { data: { title: "a".repeat(200) } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});
