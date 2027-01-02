// Runs apart from the page, also while the app is closed. It only shows nudges and opens what they are about, and
// never touches what the app loads, so it can't keep an old version of it around.
import { NudgeView } from "@one-thing/api/contract";
import { nudgeAddress, type OpenNudge } from "../src/song-address.ts";

declare const self: ServiceWorkerGlobalScope;

/** Marks a nudge that isn't about a song. The ones that are carry the ID of their rest. */
const weekTag = "this-week";

self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("push", (event) => {
  // Browsers take the permission away from an app that receives a message and shows nothing.
  event.waitUntil(show(event.data));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.tag === weekTag ? null : event.notification.tag));
});

async function show(data: PushMessageData | null): Promise<void> {
  const nudge = read(data);
  const tag = nudge?.rest ?? weekTag;
  // One that takes the place of another comes without a sound, so the old one goes first.
  for (const old of await self.registration.getNotifications({ tag })) old.close();
  await self.registration.showNotification(nudge?.title ?? "One Thing", {
    body: nudge?.body ?? "Open the app to see what’s waiting.",
    tag,
    icon: "/share/art/icon.png",
  });
}

function read(data: PushMessageData | null): NudgeView | null {
  try {
    return NudgeView.parse(data?.json());
  } catch (error) {
    console.error(error);
    return null;
  }
}

/** Uses the window that is open, if there is one, so nothing that was started in it is lost. */
async function open(rest: string | null): Promise<void> {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  // A page for friends is on the same address, but isn't part of the app.
  const shown = windows.find((each) => !/^\/share(?:\/|$)/.test(new URL(each.url).pathname));
  if (shown === undefined) {
    await self.clients.openWindow(nudgeAddress(rest));
    return;
  }
  shown.postMessage({ type: "open_nudge", rest } satisfies OpenNudge);
  await shown.focus();
}
