import { api, fileAddress } from "./api.ts";
import type { SoundSource } from "./components/use-player.ts";

/** My own proof, which needs my sign-in. */
export const ownSounds: SoundSource = {
  addressOf: fileAddress,
  onFailure: () => {
    // A player doesn't say why it failed. If the sign-in expired, any request finds out, and the page or the player says so.
    void api.roadmap();
  },
};
