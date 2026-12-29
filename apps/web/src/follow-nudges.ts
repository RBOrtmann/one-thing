import { nudgeAddress, OpenNudge } from "./song-address.ts";

/** Opens what a pressed nudge is about. It asks first if something is being written that would be lost. */
export function followNudges(): void {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const message = OpenNudge.safeParse(event.data);
    if (!message.success) return;
    const isBusy = document.querySelector("[data-dialog], [data-unsaved]") !== null;
    if (isBusy && !window.confirm(`Open ${message.data.rest === null ? "this week" : "the song that is ready"}? What you were adding or changing here will be lost.`)) return;
    window.location.assign(nudgeAddress(message.data.rest));
  });
}
