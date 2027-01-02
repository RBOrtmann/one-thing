import { expect, test, type Page } from "@playwright/test";
import { completeWith } from "./complete.ts";
import { silence } from "./sounds.ts";
import { splitWords } from "./split-words.ts";

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

const current = (page: Page) => page.getByRole("region", { name: "Current track" });
/** Resizes the window, and waits for the layout that goes with it. Otherwise what is measured may be about to go. */
async function setWidth(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 860 });
  await expect(page.locator("section[aria-label='Current track'] .device")).toHaveCount(width < 640 ? 0 : 1);
}
const menu = (page: Page) => page.getByRole("list", { name: "This week’s menu" });
const step = (page: Page, name: string) => current(page).getByRole("list", { name: "Steps" }).getByRole("listitem").filter({ hasText: name });

async function changeTrack(page: Page, change: string): Promise<void> {
  await current(page).getByRole("button", { name: "Track options" }).click();
  await page.getByRole("menuitem", { name: change }).click();
}

test("names a track, follows it on the menu, renames it and sets it aside", async ({ page }) => {
  await page.goto("/");
  await expect(current(page)).toContainText("Which track are you finishing?");
  await page.getByRole("button", { name: "Choose a track" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose a track" });
  await dialog.getByRole("button", { name: "Finish this one" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Write a title first.");
  await dialog.getByRole("textbox", { name: /^Name/ }).fill("Loop 3");
  await dialog.getByRole("radio", { name: "Mix", exact: true }).check();
  await dialog.getByRole("button", { name: "Finish this one" }).click();
  await expect(dialog).toBeHidden();
  await expect(current(page)).toContainText("Loop 3");
  await expect(step(page, "Arrange")).toContainText("done");
  await expect(step(page, "Mix")).toContainText("to do");
  await expect(menu(page).getByRole("listitem").nth(2)).toContainText("Mix “Loop 3”");

  await changeTrack(page, "Rename");
  await page.getByRole("textbox", { name: "Title" }).fill("Night Drive");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(menu(page)).toContainText("Mix “Night Drive”");
  // The dialog gives the focus back to the button it came from.
  await expect(current(page).getByRole("button", { name: "Track options" })).toBeFocused();

  await changeTrack(page, "Change track");
  await page.getByRole("button", { name: "Just set it aside" }).click();
  await expect(menu(page)).not.toContainText("Night Drive");
  await page.getByRole("button", { name: "Choose a track" }).click();
  await page.getByRole("button", { name: /Night Drive.*Next: mix/s }).click();
  await expect(menu(page)).toContainText("Mix “Night Drive”");
});

test("publishing a track shows it as the last release, and finishes the roadmap's step", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByText("No SoundCloud post in January yet")).toBeVisible();
  await expect(page.getByText("Nothing released yet")).toBeVisible();
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "original", from: "publish" } });
  await page.reload();
  await page.getByRole("button", { name: /Publish “Night Drive”/ }).click();
  const opened = page.getByRole("dialog", { name: "Publish “Night Drive”" });
  await expect(opened).toContainText("Also finishes “Make a short original from scratch, rough edges allowed” and “Publish the short original on SoundCloud” on the roadmap.");
  await opened.getByRole("textbox", { name: /link/i }).fill("https://soundcloud.com/example-artist/night-drive");
  await opened.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("heading", { name: "This week is won." })).toBeVisible();
  await expect(page.getByText("Posted on SoundCloud in January")).toBeVisible();
  await expect(page.getByRole("link", { name: "Night Drive, January 5, 2027" })).toHaveAttribute("href", "https://soundcloud.com/example-artist/night-drive");
  await expect(current(page)).toContainText("Which track are you finishing?");
  await request.post("/test/clock?now=2028-03-07T15:00:00Z");
  await page.reload();
  await expect(page.getByRole("link", { name: "Night Drive, January 5, 2027" })).toBeVisible();
  await expect(page.getByText("No SoundCloud post in March yet")).toBeVisible();
});

test("history plays a track's versions in order", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "original", from: "arrange" } });
  await completeWith(request, "audio", [{ name: "Arranged.mp3", content: silence(1) }]);
  await request.post("/test/clock?now=2027-01-12T15:00:00Z");
  await completeWith(request, "audio", [{ name: "Mixed.mp3", content: silence(30) }]);
  await page.goto("/history");
  await expect(page.getByRole("button", { name: "Every week" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Night Drive", exact: true }).click();
  const versions = page.getByRole("list", { name: "Versions" });
  await expect(versions.getByRole("heading", { level: 3 })).toHaveText([/^Arrange/, /^Mix/]);
  await page.getByRole("button", { name: "Play every version in order" }).click();
  await expect(versions.getByRole("button", { name: "Pause Mixed.mp3" })).toBeVisible();
  await page.getByRole("button", { name: "Every week" }).click();
  await expect(page.getByRole("list", { name: "Weeks" })).toContainText("January 4 to 10");
});

test("the track and its dialog fit a narrow window, with targets a thumb can hit", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "First", kind: "remix", from: "mix" } });
  await request.post("/api/tracks", { data: { title: "a".repeat(80), kind: "original", from: "mix" } });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await changeTrack(page, "Change track");
  const dialog = page.getByRole("dialog", { name: "Change track" });
  for (const target of await dialog.locator("button, label:has(input[type=radio])").all()) {
    expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("a track's title keeps its words whole, and stays clear of the marks around the knob", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "original", from: "mix" } });
  await page.goto("/");
  for (const title of [
    "Misunderstanding", "TRANSFORMATION", "MOONLIGHT", "HOLD ME DOWN WHEN I WAKE UP", "EVERYTHING WE NEVER SAID (VIP)",
    "Everything I Wanted to Say Before the Long Way Home Through a December Night",
  ]) {
    await changeTrack(page, "Rename");
    await page.getByRole("textbox", { name: "Title" }).fill(title);
    await page.getByRole("button", { name: "Save" }).click();
    const shown = current(page).getByText(title, { exact: true });
    for (const width of [320, 390, 640, 1024, 1280, 1728]) {
      await setWidth(page, width);
      const { split, gap } = await shown.evaluate((node) => {
        const text = node.firstChild;
        if (text === null) throw new Error("No title");
        const linesOf = (from: number, to: number) => {
          const range = document.createRange();
          range.setStart(text, from);
          range.setEnd(text, to);
          return [...range.getClientRects()];
        };
        const words = [...(text.textContent ?? "").matchAll(/\S+/g)];
        const marks = node.closest("section")?.querySelector("svg[viewBox^='0 0 264']")?.getBoundingClientRect();
        // A narrow window has a knob without marks.
        const gaps = marks === undefined ? [] : linesOf(0, text.textContent?.length ?? 0).map((line) => {
          const [x, y] = [marks.x + marks.width / 2, marks.y + marks.height / 2];
          // The longest marks reach three quarters of the knob's size from its middle.
          return Math.hypot(Math.max(line.left - x, 0, x - line.right), Math.max(line.top - y, 0, y - line.bottom)) - 172 * 0.75;
        });
        return {
          split: words.filter((word) => linesOf(word.index, word.index + word[0].length).length > 1).map((word) => word[0]),
          gap: Math.min(1, ...gaps),
        };
      });
      expect.soft(split, `${title} at ${width}`).toEqual([]);
      expect.soft(gap, `${title} at ${width}`).toBeGreaterThan(0);
    }
  }
});

for (const width of [1280, 393]) {
  test(`the orange pipe leads to the track's next step, and nothing else, at ${width} pixels wide`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 860 });
    const piped = menu(page).getByRole("listitem").filter({ has: page.locator(".pipe") });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Choose a track" })).toBeVisible();
    await expect(menu(page).getByRole("listitem")).toHaveCount(4);
    await expect(piped).toHaveCount(0);

    // A remix has something to do besides, which makes the menu longer.
    for (const kind of ["original", "remix"]) {
      await request.post("/test/reset?now=2027-01-05T15:00:00Z");
      await request.post("/api/tracks", { data: { title: "Loop 3", kind, from: "mix" } });
      await page.goto("/");
      await expect(piped).toHaveCount(1);
      await expect(piped).toContainText("Mix “Loop 3”");
      const pipe = await piped.locator(".pipe").boundingBox();
      const device = await page.locator(width < 640 ? "main .device" : "section[aria-label='Current track'] .device").first().boundingBox();
      if (pipe === null || device === null) throw new Error("Nothing to measure");
      expect(pipe.x).toBeGreaterThan(device.x + 20);
      expect(pipe.x + pipe.width).toBeLessThan(device.x + device.width - 20);
    }

    // In an Ableton-only week, publishing isn't on the menu.
    await request.post("/test/reset?now=2027-01-19T15:00:00Z");
    await request.post("/api/tracks", { data: { title: "Loop 3", kind: "original", from: "publish" } });
    await page.goto("/");
    await expect(step(page, "Publish")).toContainText("to do");
    await expect(menu(page)).not.toContainText("Loop 3");
    await expect(piped).toHaveCount(0);
  });
}

for (const [kind, count] of [["original", 4], ["remix", 5]] as const) {
  test(`words in a track's title stay whole on a menu of ${count}, also with reduced motion`, async ({ page, request }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await request.post("/api/tracks", { data: { title: "Night Drive", kind, from: "mix" } });
    await page.goto("/");
    await expect(menu(page).getByRole("listitem")).toHaveCount(count);
    for (const name of ["TRANSFORMATION", "HOMECOMING (VIP)", "WONDERLAND (VIP MIX)", "DOWNTOWN", "GOODBYE TOMORROW", "MISUNDERSTANDING", "NEIGHBORHOOD"]) {
      await changeTrack(page, "Rename");
      await page.getByRole("textbox", { name: "Title" }).fill(name);
      await page.getByRole("button", { name: "Save" }).click();
      const title = menu(page).getByText(`“${name}”`);
      for (const width of [320, 360, 375, 390, 640, 1024, 1280, 1728]) {
        await setWidth(page, width);
        await expect.poll(() => splitWords(title), `${name} at ${width}`).toEqual([]);
      }
    }
  });
}

test("the focus stays with the track when its button is replaced", async ({ page }) => {
  await page.goto("/");
  const choose = current(page).getByRole("button", { name: "Choose a track" });
  await choose.press("Enter");
  await page.getByRole("textbox", { name: /^Name/ }).fill("Loop 3");
  await page.keyboard.press("Enter");
  const options = current(page).getByRole("button", { name: "Track options" });
  await expect(options).toBeFocused();

  await changeTrack(page, "Change track");
  await page.getByRole("button", { name: "Just set it aside" }).press("Enter");
  await expect(choose).toBeFocused();
});

test("a dialog about the track keeps what was typed when the window gets narrow", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 860 });
  await page.goto("/");
  await page.getByRole("button", { name: "Choose a track" }).click();
  const name = page.getByRole("dialog", { name: "Choose a track" }).getByRole("textbox", { name: /^Name/ });
  await name.fill("Loop 3");
  await setWidth(page, 600);
  await expect(name).toHaveValue("Loop 3");
});
