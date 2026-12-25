/**
 * Whether this is a phone or tablet, where the weekly screen only shows things. The roadmap can be changed on both. A
 * narrow window on the Mac still has a mouse, so it keeps every control.
 */
export const isReadOnly = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
