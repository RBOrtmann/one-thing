export type Point = { readonly x: number; readonly y: number };

export const prefersStill = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where a click landed, or the middle of the element when it came from the keyboard. */
export function pointOf(event: { readonly clientX: number; readonly clientY: number; readonly detail: number }, element: Element): Point {
  if (event.detail > 0) return { x: event.clientX, y: event.clientY };
  return centerOf(element);
}

export function centerOf(element: Element): Point {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

/** Frames for a circle that grows from a point until it covers the window. */
export function circleFrom({ x, y }: Point): Keyframe[] {
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 4;
  return [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${reach}px at ${x}px ${y}px)` }];
}

/** Resolves when an animation ends, also if it is cut short. */
export async function ended(animation: Animation): Promise<void> {
  await animation.finished.catch(() => undefined);
}
