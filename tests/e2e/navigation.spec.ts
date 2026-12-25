import { devices, expect, test, type Locator } from "@playwright/test";
import { completeWith } from "./complete.ts";
import { tone } from "./sounds.ts";

const { userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];
/** The strip at the bottom of an iPhone that belongs to its home indicator. */
const homeIndicator = 34;

const edges = async (target: Locator) => {
  const box = await target.boundingBox();
  if (box === null) throw new Error("It isn't on the screen");
  return { top: box.y, bottom: box.y + box.height, left: box.x, right: box.x + box.width };
};

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

for (const width of [320, 393]) {
  test.describe(`on a phone ${width} pixels wide`, () => {
    const height = 852;
    test.use({ viewport: { width, height }, userAgent, deviceScaleFactor, isMobile, hasTouch });
    test.beforeEach(async ({ page, context }) => {
      const session = await context.newCDPSession(page);
      await session.send("Emulation.setSafeAreaInsetsOverride", { insets: { bottom: homeIndicator } });
    });

    test("the pages are tabs in one row at the bottom, clear of the home indicator", async ({ page }) => {
      await page.goto("/");
      const tabs = page.getByRole("navigation", { name: "Main" });
      await expect(tabs.getByRole("link")).toHaveText(["This week", "History", "Roadmap", "Spin"]);
      for (const name of ["History", "Roadmap", "Spin", "This week"]) {
        await tabs.getByRole("link", { name }).tap();
        await expect(tabs.locator("[aria-current=page]")).toHaveText(name);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");
        expect((await edges(tabs)).bottom).toBe(height);
        const links = await Promise.all((await tabs.getByRole("link").all()).map(edges));
        expect(new Set(links.map(({ top }) => top)).size).toBe(1);
        for (const [index, link] of links.entries()) {
          expect(link.bottom).toBeLessThanOrEqual(height - homeIndicator);
          expect(link.bottom - link.top).toBeGreaterThanOrEqual(44);
          expect(link.left).toBeGreaterThanOrEqual(links[index - 1]?.right ?? 0);
        }
        // Scrolled to the end, nothing on the page is left under the tabs.
        expect((await edges(page.getByRole("main"))).bottom).toBeLessThanOrEqual((await edges(tabs)).top);
        expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(width);
      }
    });

    test("the player sits on top of the tabs", async ({ page, request }) => {
      await completeWith(request, "audio", ["One.wav", "Two.wav", "Three.wav"].map((name) => ({ name, content: tone(20) })));
      await page.goto("/history");
      await page.getByRole("button", { name: "Play One.wav" }).first().tap();
      const player = page.getByRole("region", { name: "Player" });
      await expect(player).toBeVisible();
      expect((await edges(player)).bottom).toBe((await edges(page.getByRole("navigation"))).top);
      await page.evaluate("window.scrollTo(0, document.body.scrollHeight)");
      const last = page.getByRole("slider", { name: "Position in Three.wav" });
      expect((await edges(last)).bottom).toBeLessThanOrEqual((await edges(player)).top);
    });

    test("the offer to put something back sits on top of the tabs", async ({ page }) => {
      await page.goto("/roadmap");
      await page.getByRole("button", { name: /^Edit / }).first().tap();
      await page.getByRole("dialog").getByRole("button", { name: "Remove" }).tap();
      const putBack = page.getByRole("status").getByRole("button", { name: /^Put back/ });
      await expect(putBack).toBeVisible();
      const gap = (await edges(page.getByRole("navigation"))).top - (await edges(putBack)).bottom;
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThan(20);
      await page.getByRole("link", { name: "Spin" }).tap();
      await expect(page).toHaveURL(/\/spin$/);
    });

    test("an open objective covers the tabs", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");
      await page.getByRole("list", { name: "This week’s menu" }).getByRole("button").first().tap();
      await expect(page.locator("[data-objective=open]")).toBeVisible();
      // The page behind is inert, and elementFromPoint passes over inert elements even when they are drawn on top.
      const isCovered = await page.evaluate(([x, y]) => {
        document.getElementById("root")?.removeAttribute("inert");
        return document.elementFromPoint(x, y)?.closest("[data-objective=open]") != null;
      }, [width / 2, height - homeIndicator - 20] as const);
      expect(isCovered).toBe(true);
    });
  });
}

for (const width of [640, 1280]) {
  test(`the pages stay beside the name in a window ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/");
    const name = await edges(page.getByRole("banner").getByText("One Thing"));
    for (const link of await page.getByRole("navigation").getByRole("link").all()) {
      const { top, bottom, left } = await edges(link);
      expect(top).toBeLessThan(name.bottom);
      expect(bottom).toBeGreaterThan(name.top);
      expect(left).toBeGreaterThan(name.right);
    }
  });
}
