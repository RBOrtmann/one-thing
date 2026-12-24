/**
 * Whether this is a phone or tablet. It can complete objectives, but swapping, editing and tracks stay on the Mac. A
 * narrow window on the Mac still has a mouse, so it keeps every control.
 */
export const isReadOnly = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
