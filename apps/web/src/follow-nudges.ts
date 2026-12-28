import { OpenSong, songAddress } from "./song-address.ts";

/** Opens the song of a nudge that was pressed. It asks first if something is being written that would be lost. */
export function followNudges(): void {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const message = OpenSong.safeParse(event.data);
    if (!message.success) return;
    const isBusy = document.querySelector("[data-dialog], [data-unsaved]") !== null;
    if (isBusy && !window.confirm("Open the song that is ready? What you were adding or changing here will be lost.")) return;
    window.location.assign(songAddress(message.data.rest));
  });
}
