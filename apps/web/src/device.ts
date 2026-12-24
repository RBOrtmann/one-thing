/**
 * Whether this is a phone or tablet, where the app only shows things. Changes are made on the Mac. A narrow window on
 * the Mac still has a mouse, so it keeps every control.
 */
export const isReadOnly = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
