import { z } from "zod";

/** The page with one rested song open, which is what a nudge leads to. */
export const songAddress = (rest: string): string => `/?song=${encodeURIComponent(rest)}`;
export const songInAddress = (): string | null => new URLSearchParams(location.search).get("song");

/** What the service worker tells a window that is open already. */
export const OpenSong = z.object({ type: z.literal("open_song"), rest: z.string() });
export type OpenSong = z.infer<typeof OpenSong>;
