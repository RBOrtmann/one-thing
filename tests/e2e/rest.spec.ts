import { ShareView, ThisWeekView } from "@one-thing/api/contract";
import { devices, expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { completeWith } from "./complete.ts";
import { silence } from "./sounds.ts";

const start = "2027-01-05T15:00:00Z";
test.beforeEach(async ({ request }) => {
  await request.post(`/test/reset?now=${start}`);
});

const resting = (page: Page) => page.getByRole("region", { name: "Resting" });
const row = (page: Page, title: string) => resting(page).getByRole("listitem").filter({ hasText: title });
const current = (page: Page) => page.getByRole("region", { name: "Current track" });
const thisWeek = async (request: APIRequestContext) => ThisWeekView.parse(await (await request.get("/api/this-week")).json());
const restDialog = (page: Page) => page.getByRole("dialog", { name: "Let it rest" });

/** Finishes this week's first objective with a sound, and opens it. */
async function finishSketch(page: Page): Promise<void> {
  await completeWith(page.request, "audio", [{ name: "Rain loop.mp3", content: silence(1) }]);
  await page.goto("/");
  await page.getByRole("button", { name: /Completed$/ }).click();
}

test("a sketch rests for two weeks, comes back with its note and sound, and becomes the track I'm finishing", async ({ page, request }) => {
  await finishSketch(page);
  const opened = page.locator("[data-objective=open]");
  await opened.getByRole("button", { name: "Let it rest" }).click();
  // This version of the app has no key to send with, so it doesn't promise a nudge.
  await expect(restDialog(page)).toContainText("You’ll find it under Resting");
  await expect(restDialog(page).getByRole("textbox", { name: "What’s it called?" })).toHaveValue("Rain loop");
  await expect(restDialog(page).getByRole("radio", { name: "1 week Tue, Jan 12" })).toBeChecked();
  await restDialog(page).getByRole("radio", { name: "2 weeks Tue, Jan 19" }).check();
  await restDialog(page).getByRole("textbox", { name: /^Note/ }).fill("Try the bass lower");
  await restDialog(page).getByRole("button", { name: "Let it rest" }).click();
  await expect(opened.getByRole("status")).toHaveText("Resting. Back Tuesday, January 19.");
  await expect(opened.getByRole("status")).toBeFocused();
  await opened.getByRole("button", { name: "Back to the week" }).click();
  await expect(row(page, "Rain loop")).toContainText("Back Tuesday, January 19");
  await expect(row(page, "Rain loop")).toContainText("0 of 14 days");

  await request.post("/test/clock?now=2027-01-19T15:00:00Z");
  await page.reload();
  await expect(row(page, "Rain loop")).toContainText("Your ears are fresh. You set this down 2 weeks ago.");
  await row(page, "Rain loop").getByRole("button", { name: "Have a listen to Rain loop" }).click();
  const song = page.getByRole("dialog", { name: "Rain loop" });
  await expect(song.getByRole("note")).toHaveText("Try the bass lower");
  await song.getByRole("button", { name: "Play Rain loop.mp3" }).click();
  await expect(song.getByRole("region", { name: "Player" })).toBeVisible();
  await song.getByRole("button", { name: "Pick it back up" }).click();
  const pickUp = page.getByRole("dialog", { name: "Pick it back up" });
  await pickUp.getByRole("radio", { name: "Mix", exact: true }).check();
  await pickUp.getByRole("button", { name: "Finish this one" }).click();
  await expect(resting(page).getByRole("status")).toHaveText("You’re finishing “Rain loop” now.");
  await expect(resting(page).getByRole("status")).toBeFocused();
  await expect(current(page)).toContainText("Rain loop");
  await expect(page.getByRole("list", { name: "This week’s menu" })).toContainText("Mix “Rain loop”");
  await expect(resting(page).getByRole("listitem")).toHaveCount(0);
});

test("the current track rests, then longer, and goes back to being set aside when I let it go", async ({ page, request }) => {
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "remix", from: "mix" } });
  await page.goto("/");
  await current(page).getByRole("button", { name: "Track options" }).click();
  await page.getByRole("menuitem", { name: "Let it rest" }).click();
  await expect(restDialog(page).getByRole("textbox", { name: "What’s it called?" })).toHaveCount(0);
  await restDialog(page).getByRole("button", { name: "Let it rest" }).click();
  await expect(current(page)).toContainText("Which track are you finishing?");
  await row(page, "Night Drive").getByRole("button", { name: "Open Night Drive" }).click();
  const song = page.getByRole("dialog", { name: "Night Drive" });
  await expect(song).toContainText("You set this down today");
  await song.getByRole("button", { name: "Rest it longer" }).click();
  const longer = page.getByRole("dialog", { name: "Rest it longer" });
  await longer.getByRole("radio", { name: /^2 weeks/ }).check();
  await longer.getByRole("button", { name: "Rest it longer" }).click();
  await expect(song).toContainText("Back Tuesday, January 19.");
  await page.keyboard.press("Escape");
  await expect(row(page, "Night Drive").getByRole("button")).toBeFocused();
  await row(page, "Night Drive").getByRole("button").click();
  await song.getByRole("button", { name: "Let it go" }).click();
  await expect(resting(page).getByRole("status")).toContainText("The track is set aside");
  await page.getByRole("button", { name: "Choose a track" }).click();
  await expect(page.getByRole("dialog", { name: "Choose a track" })).toContainText("Night Drive");
});

test("everything fits a narrow window, with targets a thumb can hit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await finishSketch(page);
  await page.locator("[data-objective=open]").getByRole("button", { name: "Let it rest" }).click();
  await restDialog(page).getByRole("textbox", { name: "What’s it called?" }).fill("a".repeat(80));
  for (const target of await restDialog(page).locator("button, label:has(input[type=radio])").all()) {
    expect((await target.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await restDialog(page).evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await restDialog(page).getByRole("radio", { name: /^2 weeks/ }).check();
  await restDialog(page).getByRole("button", { name: "Let it rest" }).click();
  await expect(restDialog(page)).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(row(page, "aaa")).toBeVisible();
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});

/** A test browser has no push service of its own, so this stands in for signing up with one. The rest is real. */
async function withPushService(context: BrowserContext, permission: "default" | "granted"): Promise<void> {
  await context.addInitScript((first) => {
    let answer: NotificationPermission = first;
    Object.defineProperty(Notification, "permission", { get: () => answer });
    Notification.requestPermission = () => {
      answer = navigator.userActivation.isActive ? "granted" : "denied";
      return Promise.resolve(answer);
    };
    const subscription = {
      options: { applicationServerKey: null }, unsubscribe: () => Promise.resolve(true),
      toJSON: () => ({ endpoint: "https://web.push.apple.com/test", keys: { p256dh: `B${"a".repeat(86)}`, auth: "a".repeat(22) } }),
    };
    Object.assign(PushManager.prototype, { getSubscription: () => Promise.resolve(null), subscribe: () => Promise.resolve(subscription) });
  }, permission);
}

test("letting a song rest asks for notifications, and signs this device up", async ({ page, request }) => {
  await request.post(`/test/reset?now=${start}&push=on`);
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "remix", from: "mix" } });
  await withPushService(page.context(), "default");
  await page.goto("/");
  await expect(resting(page)).toHaveCount(0);
  await current(page).getByRole("button", { name: "Track options" }).click();
  await page.getByRole("menuitem", { name: "Let it rest" }).click();
  await expect(restDialog(page)).toContainText("You’ll get a nudge when it’s time to come back.");
  const signedUp = page.waitForResponse("**/api/notifications/devices");
  await restDialog(page).getByRole("button", { name: "Let it rest" }).click();
  expect((await signedUp).status()).toBe(200);
  await expect(row(page, "Night Drive")).toBeVisible();
  await expect(page.getByText("Turn on notifications")).toHaveCount(0);
});

test("a device that hasn't been asked is offered the weekly reminders while the week is open", async ({ page, request }) => {
  await request.post(`/test/reset?now=${start}&push=on`);
  await withPushService(page.context(), "default");
  await page.goto("/");
  const offer = page.getByRole("region", { name: "Reminders" });
  await expect(offer).toContainText("on Thursday and Sunday evening if the week is still open");
  const signedUp = page.waitForResponse("**/api/notifications/devices");
  await offer.getByRole("button", { name: "Turn on notifications" }).click();
  expect((await signedUp).status()).toBe(200);
  await expect(offer).toHaveCount(0);
});

test("the weekly reminders aren't offered once the week is won, or beside a resting song", async ({ page, request }) => {
  await request.post(`/test/reset?now=${start}&push=on`);
  await withPushService(page.context(), "default");
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "remix", from: "mix" } });
  const [track] = (await thisWeek(request)).tracks;
  await request.post("/api/rests", { data: { song: { type: "track", track: track?.id }, weeks: 1, note: "" } });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Turn on notifications" })).toHaveCount(1);
  await expect(resting(page).getByRole("button", { name: "Turn on notifications" })).toBeVisible();

  await request.post(`/test/reset?now=${start}&push=on`);
  await completeWith(request, "audio", [{ name: "Rain loop.mp3", content: silence(1) }]);
  const asked = page.waitForResponse("**/api/notifications");
  await page.reload();
  await asked;
  await expect(page.getByRole("heading", { level: 1 })).toContainText("won");
  await expect(page.getByRole("button", { name: "Turn on notifications" })).toHaveCount(0);
});

test("a device that hasn't been asked offers to turn them on beside the resting songs", async ({ page, request }) => {
  await request.post(`/test/reset?now=${start}&push=on`);
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "remix", from: "mix" } });
  const [track] = (await thisWeek(request)).tracks;
  await request.post("/api/rests", { data: { song: { type: "track", track: track?.id }, weeks: 1, note: "" } });
  await withPushService(page.context(), "default");
  await page.goto("/");
  await resting(page).getByRole("button", { name: "Turn on notifications" }).click();
  await expect(resting(page).getByRole("button", { name: "Turn on notifications" })).toHaveCount(0);
});

test("an iPhone that hasn't put the app on its Home Screen is told to", async ({ browser, request, baseURL }) => {
  await request.post(`/test/reset?now=${start}&push=on`);
  const context = await browser.newContext({ ...devices["iPhone 15"], ...(baseURL === undefined ? {} : { baseURL }) });
  await context.addInitScript(() => {
    Reflect.deleteProperty(window, "PushManager");
  });
  const page = await context.newPage();
  await finishSketch(page);
  await page.locator("[data-objective=open]").getByRole("button", { name: "Let it rest" }).click();
  await restDialog(page).getByRole("button", { name: "Let it rest" }).click();
  await page.locator("[data-objective=open]").getByRole("button", { name: "Back to the week" }).click();
  await expect(resting(page)).toContainText("open the app from your Home Screen");
  await context.close();
});

test("a nudge shows, and opens its song in the window that is there", async ({ page, request, baseURL }) => {
  await request.post(`/test/reset?now=${start}&push=on`);
  await request.post("/api/tracks", { data: { title: "Night Drive", kind: "remix", from: "mix" } });
  await request.post("/api/rests", { data: { song: { type: "track", track: (await thisWeek(request)).tracks[0]?.id }, weeks: 1, note: "" } });
  const rest = (await thisWeek(request)).rests[0]?.id ?? "";
  const context = page.context();
  await withPushService(context, "granted");
  const starting = context.waitForEvent("serviceworker");
  await page.goto("/history");
  await page.goto("/");
  const worker = await starting;
  await expect.poll(() => page.evaluate("navigator.serviceWorker.getRegistration().then((each) => each?.active?.state)")).toBe("activated");

  // This browser has no place to show notifications, so what would be shown is kept.
  await worker.evaluate("self.shown = []; self.registration.showNotification = (title, { body, tag }) => { self.shown.push([title, body, tag]); return Promise.resolve(); }");
  const browserControl = await context.newCDPSession(page);
  const registrations: string[] = [];
  browserControl.on("ServiceWorker.workerRegistrationUpdated", (event) => {
    registrations.push(...event.registrations.map((each) => each.registrationId));
  });
  await browserControl.send("ServiceWorker.enable");
  await expect.poll(() => registrations.length).toBeGreaterThan(0);
  const deliver = (data: string) => browserControl.send("ServiceWorker.deliverPushMessage", { origin: baseURL ?? "", registrationId: registrations[0] ?? "", data });
  const shown = () => worker.evaluate("self.shown");
  await deliver(JSON.stringify({ rest, title: "Night Drive is ready", body: "Go have a listen." }));
  await expect.poll(shown).toEqual([["Night Drive is ready", "Go have a listen.", rest]]);

  const press = () => worker.evaluate(`self.dispatchEvent(Object.assign(new ExtendableEvent("notificationclick"), { notification: { tag: "${rest}", close: () => undefined } }))`);
  // Something that would be lost is asked about first.
  await current(page).getByRole("button", { name: "Choose a track" }).click();
  const asked = page.waitForEvent("dialog");
  await press();
  const question = await asked;
  expect(question.message()).toContain("will be lost");
  await question.dismiss();
  await expect(page.getByRole("dialog", { name: "Choose a track" })).toBeVisible();
  await page.keyboard.press("Escape");
  await press();
  await expect(page.getByRole("dialog", { name: "Night Drive" })).toContainText("You set this down today");
  await expect(page).toHaveURL("/");
  // The one from Thursday has to go, or Sunday's would take its place without a sound.
  await worker.evaluate("self.closed = []; self.registration.getNotifications = ({ tag }) => Promise.resolve([{ close: () => self.closed.push(tag) }])");
  await deliver(JSON.stringify({ rest: null, title: "Still open", body: "Two to choose from." }));
  await expect.poll(shown).toContainEqual(["Still open", "Two to choose from.", "this-week"]);
  expect(await worker.evaluate("self.closed")).toEqual(["this-week"]);
  // Something has to show even if the message can't be read, or the browser takes the permission away.
  await deliver("not a nudge");
  await expect.poll(shown).toContainEqual(["One Thing", "Open the app to see what’s waiting.", "this-week"]);
});

test("a nudge doesn't go to a page made for friends", async ({ page, request }) => {
  await completeWith(request, "audio", [{ name: "Rain loop.mp3", content: silence(1) }]);
  const completion = (await thisWeek(request)).menu.find((each) => each.completion !== null)?.completion?.id ?? "";
  const { share } = ShareView.parse(await (await request.put(`/api/completions/${completion}/shared`, { data: { shared: true } })).json());
  const context = page.context();
  const starting = context.waitForEvent("serviceworker");
  await page.goto(`/share/${share ?? ""}`);
  await page.evaluate("navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(() => null)");
  const worker = await starting;
  await worker.evaluate("self.opened = []; self.clients.openWindow = (address) => { self.opened.push(address); return Promise.resolve(null); }");
  await worker.evaluate("self.dispatchEvent(Object.assign(new ExtendableEvent('notificationclick'), { notification: { tag: 'abc', close: () => undefined } }))");
  await expect.poll(() => worker.evaluate("self.opened")).toEqual(["/?song=abc"]);
  await worker.evaluate("self.dispatchEvent(Object.assign(new ExtendableEvent('notificationclick'), { notification: { tag: 'this-week', close: () => undefined } }))");
  await expect.poll(() => worker.evaluate("self.opened")).toEqual(["/?song=abc", "/"]);
});
