import { devices, expect, test, type Page } from "@playwright/test";
import { completeWith } from "./complete.ts";
import { tone } from "./sounds.ts";
import { splitWords } from "./split-words.ts";

const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["iPhone 15"];
const iPhone = { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };
const dialog = (page: Page) => page.getByRole("dialog", { name: "Share this" });
const opened = (page: Page) => page.locator("[data-objective=open]");

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

async function makeLink(page: Page, title: string): Promise<string> {
  await page.goto("/history");
  await page.getByRole("button", { name: `Share ${title}` }).click();
  await dialog(page).getByRole("button", { name: "Make a link" }).click();
  return dialog(page).getByLabel("Link").inputValue();
}

test("a friend opens the link on an iPhone and plays the sound, until the link is turned off", async ({ page, browser, request }) => {
  const title = await completeWith(request, "audio", [
    { name: "Night drive.wav", content: tone(20) }, { name: "Drums.wav", content: tone(20) },
  ], "Just for me");
  const link = await makeLink(page, title);

  // The page has to work with only what is public.
  const context = await browser.newContext(iPhone);
  const phone = await context.newPage();
  const problems: string[] = [];
  phone.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  const asked: string[] = [];
  phone.on("request", (each) => asked.push(new URL(each.url()).pathname));
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: title })).toBeVisible();
  await expect(phone.getByText("Done in the week of January 4 to 10, 2027")).toBeVisible();
  await expect(phone.getByText("Just for me")).toHaveCount(0);
  await phone.getByRole("button", { name: "Play Night drive.wav" }).tap();
  await expect(phone.getByRole("slider", { name: "Position in Night drive.wav" })).toHaveAttribute("aria-valuetext", /0:0[1-9] of 0:20/);
  await phone.getByRole("button", { name: "Pause Night drive.wav" }).tap();
  expect(asked.filter((path) => !path.startsWith("/share/"))).toEqual([]);
  expect(problems).toEqual([]);
  expect(await phone.evaluate("document.documentElement.scrollWidth")).toBe(iPhone.viewport.width);

  await dialog(page).getByRole("button", { name: "Turn off link" }).click();
  await expect(dialog(page).getByRole("status")).toHaveText("The link is off. It won't open again.");
  await phone.goto(link);
  await expect(phone.getByRole("heading", { name: "Nothing here" })).toBeVisible();
  await context.close();
});

test("copies the link, and shows later that it is shared", async ({ page, context, request }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const title = await completeWith(request, "audio", [{ name: "One.wav", content: tone() }]);
  const link = await makeLink(page, title);
  await dialog(page).getByRole("button", { name: "Copy link" }).click();
  await expect(dialog(page).getByRole("status")).toHaveText("Copied.");
  expect(await page.evaluate("navigator.clipboard.readText()")).toBe(link);
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await page.reload();
  await page.getByRole("button", { name: `Shared: ${title}` }).click();
  await expect(dialog(page).getByLabel("Link")).toHaveValue(link);
});

test("a single sound shows its name in the app, but not on the page friends open", async ({ page, request }) => {
  const title = await completeWith(request, "audio", [{ name: "One.wav", content: tone() }]);
  const link = await makeLink(page, title);
  await expect(page.getByText("One.wav", { exact: true })).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole("button", { name: "Play One.wav" })).toBeVisible();
  await expect(page.getByText("One.wav", { exact: true })).toHaveCount(0);
});

test("sends the link with the iPhone's own share sheet", async ({ browser, request, baseURL }) => {
  const title = await completeWith(request, "audio", [{ name: "One.wav", content: tone() }]);
  const context = await browser.newContext({ ...iPhone, ...(baseURL === undefined ? {} : { baseURL }) });
  const phone = await context.newPage();
  await phone.addInitScript("navigator.share = (data) => { window.sent = data; return Promise.resolve(); }");
  const link = await makeLink(phone, title);
  await dialog(phone).getByRole("button", { name: "Send" }).tap();
  expect(await phone.evaluate("window.sent")).toEqual({ url: link });
  await context.close();
});

test("something proven only by a note can't be shared", async ({ page, request }) => {
  const title = await completeWith(request, "note", [{ text: "Compared three." }]);
  await page.goto("/history");
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Share/ })).toHaveCount(0);
  await page.goto("/");
  await page.getByRole("button", { name: /Completed$/ }).click();
  await expect(opened(page).getByText("Compared three.")).toBeVisible();
  await expect(opened(page).getByRole("button", { name: /^Share/ })).toHaveCount(0);
});

for (const size of ["Mac", "iPhone"] as const) {
  test(`shares from this week's menu on the ${size}, without going to History`, async ({ browser, request, baseURL }) => {
    const title = await completeWith(request, "audio", [{ name: "One.wav", content: tone(20) }]);
    const context = await browser.newContext({ ...(size === "iPhone" ? iPhone : {}), ...(baseURL === undefined ? {} : { baseURL }) });
    const page = await context.newPage();
    await page.goto("/");
    await page.getByRole("button", { name: /Completed$/ }).click();
    await opened(page).getByRole("button", { name: `Share ${title}` }).click();
    await dialog(page).getByRole("button", { name: "Make a link" }).click();
    const link = await dialog(page).getByLabel("Link").inputValue();

    const friend = await context.newPage();
    await friend.goto(link);
    await expect(friend.getByRole("heading", { name: title })).toBeVisible();

    // Escape closes only the dialog, and the objective stays open under it.
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await opened(page).getByRole("button", { name: `Shared: ${title}` }).click();
    await dialog(page).getByRole("button", { name: "Turn off link" }).click();
    await expect(dialog(page).getByRole("status")).toHaveText("The link is off. It won't open again.");
    await dialog(page).getByRole("button", { name: "Close" }).click();
    await expect(opened(page).getByRole("button", { name: `Share ${title}` })).toBeVisible();
    await context.close();
  });
}

test("words in a track's title stay whole in History and on the page friends open", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "TRANSFORMATION", kind: "original", from: "arrange" } });
  const step = await completeWith(request, "audio", [{ name: "Arranged.wav", content: tone(5) }]);
  expect(step).toContain("TRANSFORMATION");
  const link = await makeLink(page, step);
  for (const address of ["/history", link]) {
    await page.goto(address);
    const title = page.getByRole("heading", { name: step }).getByText(step);
    for (const width of [320, 360, 375, 402, 640, 700, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => splitWords(title), `${address} at ${width}`).toEqual([]);
    }
  }
});
