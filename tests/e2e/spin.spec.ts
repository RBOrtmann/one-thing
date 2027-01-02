import { devices, expect, test, type Page } from "@playwright/test";

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

const loop = (page: Page) => page.getByRole("region", { name: "Loop" });

async function shortLists(page: Page) {
  await loop(page).getByRole("button", { name: "Edit the loop lists" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit loop lists" });
  await dialog.getByRole("textbox", { name: "Genres" }).fill("Trap, 140\nHouse, 124");
  await dialog.getByRole("textbox", { name: "Twists" }).fill("Mono\nNo hi-hats");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
}

test("spins, spins once more for something else, then waits for tomorrow", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Spin" }).click();
  await shortLists(page);
  const outcome = loop(page).getByText(/^(Trap|House)$/);
  const tempo = loop(page).getByText(/BPM$/);

  await loop(page).getByRole("button", { name: "Spin for a loop" }).press("Enter");
  await expect(tempo).toBeVisible();
  const first = await outcome.innerText();
  await expect(tempo).toHaveText(first === "Trap" ? "140 BPM" : "124 BPM");
  await expect(loop(page).locator(":focus")).toContainText(first);

  await loop(page).getByRole("button", { name: "Spin again for a loop" }).click();
  await expect(loop(page)).toContainText("That’s the one.");
  await expect(outcome).toHaveText(first === "Trap" ? "House" : "Trap");
  await expect(loop(page).getByRole("button", { name: /^Spin/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Spin for a sound" })).toBeVisible();

  await page.reload();
  await expect(loop(page)).toContainText("That’s the one.");
  await request.post("/test/clock?now=2027-01-06T15:00:00Z");
  await page.reload();
  await expect(loop(page)).toContainText("From January 5, 2027");
  await expect(loop(page).getByRole("button", { name: "Spin for a loop" })).toBeVisible();
});

test("the knob starts turning from where it points", async ({ page }) => {
  await page.goto("/spin");
  const knob = loop(page).locator(".knob > span");
  const resting = await knob.evaluate((node) => getComputedStyle(node).rotate);
  await loop(page).getByRole("button", { name: "Spin for a loop" }).click();
  const first = await knob.evaluate((node) => {
    const [turn] = node.getAnimations();
    return turn?.effect instanceof KeyframeEffect ? turn.effect.getKeyframes()[0]?.["rotate"] : null;
  });
  expect(first).toBe(resting);
});

test("the knob fits a small phone", async ({ page }) => {
  await page.goto("/spin");
  for (const width of [320, 360, 389]) {
    await page.setViewportSize({ width, height: 800 });
    const right = await loop(page).evaluate((section) =>
      Math.max(...[section, ...section.querySelectorAll(".device, .screen, .knob")].map((part) => part.getBoundingClientRect().right)));
    expect(right, `at ${width}`).toBeLessThanOrEqual(width - 20);
  }
});

test("lands at once with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/spin");
  await page.getByRole("button", { name: "Spin for a sound" }).click();
  await expect(page.getByRole("button", { name: "Spin again for a sound" })).toBeVisible({ timeout: 1500 });
});

test("says what is wrong with a list, and keeps what was typed", async ({ page }) => {
  await page.goto("/spin");
  await loop(page).getByRole("button", { name: "Edit the loop lists" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit loop lists" });
  await dialog.getByRole("textbox", { name: "Genres" }).fill("Trap, 150-130\nHouse");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("slowest first");
  await expect(dialog.getByRole("textbox", { name: "Genres" })).toHaveValue("Trap, 150-130\nHouse");
});

test("shows the spin from another window when there are none left", async ({ page, request }) => {
  await page.goto("/spin");
  await expect(loop(page)).toBeVisible();
  for (let count = 0; count < 2; count += 1) await request.post("/api/spins", { data: { type: "loop" } });
  await loop(page).getByRole("button", { name: "Spin for a loop" }).click();
  await expect(loop(page).getByRole("alert")).toContainText("You have used both spins for today");
  await expect(loop(page)).toContainText("That’s the one.");
});

test("offers new spins when I come back the next day, without a reload", async ({ page, request }) => {
  for (let count = 0; count < 2; count += 1) await request.post("/api/spins", { data: { type: "loop" } });
  await page.goto("/spin");
  await expect(loop(page)).toContainText("That’s the one.");
  await request.post("/test/clock?now=2027-01-06T15:00:00Z");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await expect(loop(page).getByRole("button", { name: "Spin for a loop" })).toBeVisible();
});

test("shows a spin whose answer got lost, instead of using up the next one", async ({ page }) => {
  await page.goto("/spin");
  await page.route("**/api/spins", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await loop(page).getByRole("button", { name: "Spin for a loop" }).click();
  await expect(loop(page).getByRole("button", { name: "Spin again for a loop" })).toBeVisible();
  await expect(loop(page).getByText(/BPM$/)).toBeVisible();
  await expect(loop(page).getByRole("alert")).toHaveCount(0);
});

/** Comes back to the page, and holds the answer to the check that this starts until `release` is called. */
async function checkSlowly(page: Page) {
  let letGo = (): void => undefined;
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  await page.route("**/api/spinners", async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  }, { times: 1 });
  const started = page.waitForRequest("**/api/spinners");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  const request = await started;
  return async () => {
    letGo();
    await (await request.response())?.finished();
    // Long enough for the page to show it, if it were going to.
    await page.waitForTimeout(200);
  };
}

test("a slow check from before a spin doesn't take its result away", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/spin");
  await expect(loop(page)).toBeVisible();
  const release = await checkSlowly(page);
  await loop(page).getByRole("button", { name: "Spin for a loop" }).click();
  await expect(loop(page).getByText(/BPM$/)).toBeVisible();
  await release();
  await expect(loop(page).getByRole("button", { name: "Spin again for a loop" })).toBeVisible();
});

test("a slow check doesn't undo what a later one found, and a failed one changes nothing", async ({ page, request }) => {
  await page.goto("/spin");
  await expect(loop(page)).toBeVisible();
  const release = await checkSlowly(page);
  // The held answer has to be the one from before this spin.
  await page.waitForTimeout(200);
  await request.post("/api/spins", { data: { type: "loop" } });
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  const again = loop(page).getByRole("button", { name: "Spin again for a loop" });
  await expect(again).toBeVisible();
  await release();
  await expect(again).toBeVisible();

  await page.route("**/api/spinners", (route) => route.abort());
  const failed = page.waitForEvent("requestfailed");
  await page.evaluate("window.dispatchEvent(new Event('focus'))");
  await failed;
  await page.waitForTimeout(200);
  await expect(again).toBeVisible();
});

test("doesn't overwrite lists that were changed on another device", async ({ page, context }) => {
  await page.goto("/spin");
  await loop(page).getByRole("button", { name: "Edit the loop lists" }).click();
  const other = await context.newPage();
  await other.goto("/spin");
  await shortLists(other);
  const dialog = page.getByRole("dialog", { name: "Edit loop lists" });
  await dialog.getByRole("textbox", { name: "Twists" }).fill("a\nb");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Something changed in another window");
});

test.describe("on an iPhone", () => {
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });

  test("spins and edits, and nothing is wider than the screen", async ({ page }) => {
    await page.goto("/spin");
    await shortLists(page);
    await loop(page).getByRole("button", { name: "Spin for a loop" }).tap();
    await expect(loop(page).getByText(/BPM$/)).toBeVisible();
    expect(await page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")).toBe(true);
  });
});
