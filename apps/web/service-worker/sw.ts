// Runs apart from the page, also while the app is closed. It only shows nudges and opens their song, and
// never touches what the app loads, so it can't keep an old version of it around.
import { NudgeView } from "@one-thing/api/contract";
import { songAddress, type OpenSong } from "../src/song-address.ts";

declare const self: ServiceWorkerGlobalScope;

self.addEventListener("install", () => {
  void self.skipWaiting();
});

self.addEventListener("push", (event) => {
  // Browsers take the permission away from an app that receives a message and shows nothing.
  event.waitUntil(show(event.data));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.tag));
});

async function show(data: PushMessageData | null): Promise<void> {
  const nudge = read(data);
  await self.registration.showNotification(nudge?.title ?? "A song is ready", {
    body: nudge?.body ?? "Your ears are fresh, go have a listen.",
    tag: nudge?.rest ?? "",
    icon: "/mark-180.png",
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
async function open(rest: string): Promise<void> {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  // A page for friends is on the same address, but isn't part of the app.
  const shown = windows.find((each) => !/^\/share(?:\/|$)/.test(new URL(each.url).pathname));
  if (shown === undefined) {
    await self.clients.openWindow(songAddress(rest));
    return;
  }
  shown.postMessage({ type: "open_song", rest } satisfies OpenSong);
  await shown.focus();
}
