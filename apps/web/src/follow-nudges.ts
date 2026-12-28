import { OpenSong, songAddress } from "./song-address.ts";

/** Opens the song of a nudge that was pressed, unless something is being written that would be lost. */
export function followNudges(): void {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const message = OpenSong.safeParse(event.data);
    if (!message.success || document.querySelector("[data-dialog], [data-unsaved]") !== null) return;
    window.location.assign(songAddress(message.data.rest));
  });
}
