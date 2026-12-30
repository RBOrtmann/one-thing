import { ThisWeekView } from "@one-thing/api/contract";
import { expect, test } from "@playwright/test";
import { completeWith } from "./complete.ts";
import { tone } from "./sounds.ts";

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset");
});

test("shows the week, its menu, the Ableton count and the year", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What’s your one thing?");
  await expect(page.getByText("January 4 to 10")).toBeVisible();
  await expect(page.getByRole("main").getByText("0 of 2 Ableton weeks in January")).toBeVisible();
  await expect(page.getByRole("list", { name: "This week’s menu" }).getByRole("listitem")).toHaveCount(4);
  await expect(page.getByRole("region", { name: "2027, one square per week" }).getByRole("listitem")).toHaveCount(52);
  await expect(page.getByText("Week 1, this week, still open")).toBeAttached();
});

test("swaps an objective, using only the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Open each artist with my name/ }).press("Enter");
  await page.getByRole("button", { name: "Swap" }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Swap for" });
  await expect(dialog.getByRole("button", { name: /Claim matching handles/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Start a new 8-bar idea/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: /Claim matching handles/ }).press("Enter");
  await expect(dialog).toBeHidden();
  const menu = page.getByLabel("This week’s menu");
  await expect(menu).toContainText("Claim matching handles");
  await expect(menu).not.toContainText("Open each artist with my name");
  const swappedIn = page.getByRole("dialog", { name: /Claim matching handles/ });
  await expect(swappedIn).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(swappedIn).toBeHidden();
  await expect(menu.getByRole("button", { name: /Claim matching handles/ })).toBeFocused();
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
  await expect(page.getByRole("dialog", { name: "Edit objective" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Start a 16-bar idea" })).toBeVisible();
});

test("Escape closes a dialog and returns to the button that opened it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Swap" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Swap for" })).toBeHidden();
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

for (const [target, event] of [["document", "visibilitychange"], ["window", "focus"]] as const) {
  test(`a page left open shows the new week after a ${event} event`, async ({ page, request }) => {
    await page.goto("/");
    await expect(page.getByText("January 4 to 10")).toBeVisible();
    await request.post("/test/clock?now=2027-01-11T15:00:00Z");
    await page.evaluate(`${target}.dispatchEvent(new Event("${event}"))`);
    await expect(page.getByText("January 11 to 17")).toBeVisible();
  });
}

test("says so when a change was saved but the menu can't be loaded again", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByRole("textbox", { name: "Title" }).fill("Sketch a bassline");
  await page.route("**/api/this-week", (route) => route.abort());
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("alert")).toContainText("The app can't be reached.");
  await page.unroute("**/api/this-week");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: /Sketch a bassline/ })).toBeVisible();
});

test("a refresh that fails or interrupts an edit loses nothing", async ({ page, request }) => {
  const comeBack = () => page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("Half a thought");
  // The new week has a different menu, so refreshing now would close the dialog.
  await request.post("/test/clock?now=2027-01-11T15:00:00Z");
  await comeBack();
  await page.waitForTimeout(300);
  await expect(title).toHaveValue("Half a thought");
  await page.keyboard.press("Escape");
  await expect(title).toBeHidden();

  let failed = 0;
  await page.route("**/api/this-week", async (route) => {
    await route.abort();
    failed += 1;
  });
  await comeBack();
  await expect.poll(() => failed).toBe(1);
  await expect(page.getByRole("dialog", { name: "Start a new 8-bar idea" })).toBeVisible();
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
  await page.getByRole("dialog", { name: "Swap for" }).getByRole("button", { name: /^Finish a mix pass/ }).click();
  await expect(page.getByRole("dialog", { name: "Finish a mix pass" })).toBeFocused();
  await expect(page.getByRole("dialog", { name: "Swap for" })).toBeHidden();
  const [finish] = slow;
  await finish?.();
  await page.waitForTimeout(200);
  await expect(page.getByRole("dialog", { name: "Finish a mix pass" })).toBeVisible();
});

test("everything I can press is at least 44 pixels high", async ({ page }) => {
  const check = async (atLeast: number) => {
    const targets = await page.locator("a:visible, button:visible").all();
    expect(targets.length).toBeGreaterThanOrEqual(atLeast);
    for (const target of targets) expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  };
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await check(6);
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  await page.getByRole("button", { name: "Edit" }).waitFor();
  await check(5);
});

test("fits a narrow window, even with a long title", async ({ page, request }) => {
  await request.patch("/api/objectives/new-idea", { data: { title: "a".repeat(200) } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const width = () => page.evaluate("document.documentElement.scrollWidth");
  expect(await width()).toBe(390);
  await page.getByRole("button", { name: /^aaa/ }).click();
  const opened = page.getByRole("dialog", { name: /^aaa/ });
  await expect(opened).toBeVisible();
  expect(await opened.evaluate((node) => node.scrollWidth)).toBe(390);
});

test("an open objective covers the week, and closing it goes back to its print", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("button", { name: /Start a new 8-bar idea/ });
  await card.click();
  const opened = page.getByRole("dialog", { name: "Start a new 8-bar idea" });
  await expect(opened).toBeFocused();
  await expect(opened).toContainText("Week 1, Ableton");
  await expect(opened.getByRole("list", { name: "What it takes" }).getByRole("listitem")).toHaveText([
    "Audio Proof", "90 MB Limit per upload", "0 of 2 Ableton weeks in January",
  ]);
  // Nothing behind it can be reached.
  for (let press = 0; press < 8; press += 1) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate("document.getElementById('root').contains(document.activeElement)")).toBe(false);
  }
  await opened.getByRole("button", { name: "Back to the week" }).click();
  await expect(opened).toBeHidden();
  await expect(card).toBeFocused();
});

test("closing an objective while it is still opening works", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("button", { name: /Start a new 8-bar idea/ });
  await card.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Start a new 8-bar idea" })).toBeHidden();
  await expect(card).toBeFocused();
  await card.press("Enter");
  await expect(page.getByRole("dialog", { name: "Start a new 8-bar idea" })).toBeFocused();
});

test("with reduced motion, objectives open and close at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: /Start a new 8-bar idea/ }).click();
  const opened = page.getByRole("dialog", { name: "Start a new 8-bar idea" });
  await expect(opened).toBeFocused();
  expect(await opened.evaluate((node) => node.getAnimations({ subtree: true }).length)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(opened).toBeHidden();
});

test("a print tilts toward the mouse, and goes back to how it hung", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("button", { name: /Start a new 8-bar idea/ });
  const place = () => card.locator(".print").evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).toFloat64Array().join());
  const distance = (one: string, other: string) => {
    const others = other.split(",").map(Number);
    return Math.max(...one.split(",").map((each, index) => Math.abs(Number(each) - (others[index] ?? 0))));
  };
  const resting = await place();
  await card.hover({ position: { x: 20, y: 20 } });
  await expect.poll(async () => distance(await place(), resting)).toBeGreaterThan(0.05);
  await page.mouse.move(0, 0);
  await expect.poll(async () => distance(await place(), resting)).toBeLessThan(0.001);
});

test("a print glides back when the mouse leaves partway, without a jump", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("button", { name: /Start a new 8-bar idea/ });
  await card.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  const steps = card.locator(".print").evaluate(async (node) => {
    // What is drawn, and not the properties behind it. The scale goes from 1 to 1.05, so this goes from 0 to 1.
    const drawn = () => {
      const { m21, m22, m23 } = new DOMMatrix(getComputedStyle(node).transform);
      return (Math.hypot(m21, m22, m23) - 1) / 0.05;
    };
    const seen: { readonly time: number; readonly lift: number; readonly transitions: number }[] = [];
    const start = performance.now();
    while (performance.now() - start < 1500) {
      const time = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      seen.push({ time, lift: drawn(), transitions: node.getAnimations().length });
    }
    return seen;
  });
  await card.hover({ position: { x: 20, y: 20 } });
  await page.waitForTimeout(120);
  await page.mouse.move(0, 0);
  const seen = await steps;
  expect(Math.max(...seen.map(({ lift }) => lift))).toBeGreaterThan(0.2);
  expect(seen.at(-1)?.lift).toBeLessThan(0.01);
  // A transition here restarts on every move of the mouse, which is what jitters in Safari.
  expect(Math.max(...seen.map(({ transitions }) => transitions))).toBe(0);
  // The spring's top speed is stiffness / e, about 6 a second. A jump would be far quicker.
  for (const [index, { time, lift }] of seen.entries()) {
    const before = seen[index - 1];
    if (before === undefined) continue;
    expect(Math.abs(lift - before.lift)).toBeLessThan(0.02 + (Math.max(time - before.time, 17) / 1000) * 7);
  }
});

for (const width of [1440, 1280, 800, 390]) {
  test(`the seal on a completed print leaves its title readable at ${width} pixels wide`, async ({ page }) => {
    // Every item completed at once, because each print hangs at its own angle and height.
    await page.route("**/api/this-week", async (route) => {
      const response = await route.fetch();
      const week = ThisWeekView.parse(await response.json());
      await route.fulfill({ response, json: { ...week, menu: week.menu.map((item) => ({ ...item, completed: true })) } });
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/");
    const cards = page.getByRole("list", { name: "This week’s menu" }).getByRole("button");
    await expect(cards).toHaveCount(4);
    await page.evaluate("document.fonts.ready");
    for (const card of await cards.all()) {
      // Both in one go, so nothing can move in between, and only once the print has been dealt in.
      const gap = await card.evaluate(async (node) => {
        await Promise.all(node.getAnimations().map((animation) => animation.finished));
        const seal = [...node.querySelectorAll(".print svg")].at(-1);
        const title = node.querySelector(".print + span > span");
        if (seal === undefined || title === null) throw new Error("The card isn't on the screen");
        return title.getBoundingClientRect().top - seal.getBoundingClientRect().bottom;
      });
      expect(gap).toBeGreaterThanOrEqual(0);
    }
  });
}

test("an objective completed this week opens with its note and proof, and its sounds play", async ({ page, request }) => {
  const title = await completeWith(request, "audio", [
    { name: "Growl.wav", content: tone(5) }, { name: "Growl eq.wav", content: tone(5) },
  ], "Mostly bass.\nLike https://example.com/live?t=3723.");
  await page.goto("/");
  const card = page.getByRole("list", { name: "This week’s menu" }).getByRole("button", { name: title });
  await card.click();
  const opened = page.getByRole("dialog", { name: title });
  await expect(opened.getByRole("note")).toHaveText("Mostly bass.\nLike https://example.com/live?t=3723.");
  const link = opened.getByRole("note").getByRole("link", { name: "https://example.com/live?t=3723", exact: true });
  await expect(link).toHaveAttribute("href", "https://example.com/live?t=3723");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(opened.getByRole("list", { name: "2 sounds" }).getByRole("listitem")).toHaveCount(2);

  await opened.getByRole("button", { name: "Edit note" }).click();
  const editing = page.getByRole("dialog", { name: "Edit note" });
  await editing.getByRole("textbox", { name: "Note" }).fill("Mostly treble.");
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(editing).toHaveCount(0);
  await expect(opened.getByRole("note")).toHaveText("Mostly treble.");

  await opened.getByRole("button", { name: "Play Growl eq.wav" }).click();
  const player = page.getByRole("region", { name: "Player" });
  await expect(player).toContainText(/0:0\d of 0:05/);
  await expect(player).toContainText("January 4 to 10");
  // Closing the page ends the sound, and opening it again doesn't bring it back.
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
  await expect(player).toHaveCount(0);
  await card.click();
  await expect(opened.getByRole("button", { name: "Play Growl eq.wav" })).toBeVisible();
  await expect(player).toHaveCount(0);
});

test("an objective completed with a picture shows it", async ({ page, request }) => {
  await page.goto("/");
  const title = await completeWith(request, "document", [{ name: "Proof.png", content: await page.screenshot() }]);
  await page.reload();
  await page.getByRole("list", { name: "This week’s menu" }).getByRole("button", { name: title }).click();
  const opened = page.getByRole("dialog", { name: title });
  await expect(opened.getByRole("img", { name: "Proof.png" })).toHaveJSProperty("naturalWidth", 1280);
  await expect(opened.getByRole("note")).toHaveCount(0);
});

test("links on neighboring lines of a note don't overlap, so each opens its own address", async ({ page, request }) => {
  const title = await completeWith(request, "audio", [{ name: "Growl.wav", content: tone() }], "https://example.com/one\nhttps://example.com/two");
  await page.goto("/");
  await page.getByRole("list", { name: "This week’s menu" }).getByRole("button", { name: title }).click();
  const links = page.getByRole("dialog", { name: title }).getByRole("note").getByRole("link");
  await expect(links).toHaveCount(2);
  await page.waitForTimeout(1200);
  const [one, two] = [await links.nth(0).boundingBox(), await links.nth(1).boundingBox()];
  if (one === null || two === null) throw new Error("The links aren't on the screen");
  expect(one.y + one.height).toBeLessThanOrEqual(two.y);
});
