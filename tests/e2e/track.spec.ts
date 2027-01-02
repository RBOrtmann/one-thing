import { expect, test, type Page } from "@playwright/test";
import { completeWith } from "./complete.ts";
import { silence } from "./sounds.ts";

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

const current = (page: Page) => page.getByRole("region", { name: "Current track" });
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

test("a track's title stays clear of the marks around the knob, whatever its length", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "original", from: "mix" } });
  await page.goto("/");
  for (const title of ["Somewhere Warm Without Morning", "Somewhere Warm Without a Morning", "Everything I Wanted to Say Before the Long Way Home Through a December Night"]) {
    await changeTrack(page, "Rename");
    await page.getByRole("textbox", { name: "Title" }).fill(title);
    await page.getByRole("button", { name: "Save" }).click();
    const shown = current(page).getByText(title, { exact: true });
    for (const width of [640, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 860 });
      const gap = await shown.evaluate((node) => {
        const box = node.closest("section")?.querySelector("svg[viewBox^='0 0 264']")?.getBoundingClientRect();
        if (box === undefined) throw new Error("No marks around the knob");
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        const range = document.createRange();
        range.selectNodeContents(node);
        // The longest marks reach three quarters of the knob's size from its middle.
        return Math.min(...[...range.getClientRects()].map((line) =>
          Math.hypot(Math.max(line.left - x, 0, x - line.right), Math.max(line.top - y, 0, y - line.bottom)) - 172 * 0.75));
      });
      expect(gap, `${title} at ${width}`).toBeGreaterThan(0);
    }
  }
});
