import { expect, test } from "@playwright/test";

// Cloudflare answers for the app once a sign-in has expired, and not in JSON.
const expired = { status: 401, contentType: "text/html", body: "<h1>Sign in</h1>" };

test.beforeEach(async ({ request }) => {
  await request.post("/test/reset?now=2027-01-05T15:00:00Z");
});

for (const path of ["/", "/history", "/roadmap"]) {
  test(`offers to sign in again when ${path} opens after the sign-in expired`, async ({ page }) => {
    const markers: (string | undefined)[] = [];
    await page.route("**/api/**", async (route) => {
      markers.push(route.request().headers()["x-requested-with"]);
      await route.fulfill(expired);
    });
    await page.goto(path);
    await expect(page.getByRole("alert")).toContainText("You are signed out.");
    // Without this header, Cloudflare sends the request to another website instead of answering it.
    expect(new Set(markers)).toEqual(new Set(["XMLHttpRequest"]));

    await page.unroute("**/api/**");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("says so when the sign-in expires during an upload, and keeps the file for another try", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("list", { name: "This week’s menu" }).getByRole("button").first().click();
  const opened = page.locator("[data-objective=open]");
  await page.route("**/api/uploads?*", (route) => route.fulfill(expired));
  await opened.getByLabel(/^Files for/).setInputFiles([{ name: "Loop.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("ID3 0123456789") }]);
  await expect(opened.getByText("You are signed out. Sign in from another tab, then try again here.")).toBeVisible();

  await page.unroute("**/api/uploads?*");
  await opened.getByRole("button", { name: "Retry Loop.mp3" }).click();
  await expect(opened.getByText("Uploaded", { exact: true })).toBeVisible();
});
