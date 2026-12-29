import { z } from "zod";

/** What a nudge leads to: the page with one rested song open, or this week when it isn't about a song. */
export const nudgeAddress = (rest: string | null): string => (rest === null ? "/" : `/?song=${encodeURIComponent(rest)}`);
export const songInAddress = (): string | null => new URLSearchParams(location.search).get("song");

/** What the service worker tells a window that is open already. */
export const OpenNudge = z.object({ type: z.literal("open_nudge"), rest: z.string().nullable() });
export type OpenNudge = z.infer<typeof OpenNudge>;
