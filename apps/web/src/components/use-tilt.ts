import { useEffect, useRef, type PointerEvent } from "react";
import { prefersStill } from "../motion.ts";

/** How quickly a print follows the mouse. Higher is quicker. */
const stiffness = 16;
/** After a stall, the print carries on from where it was instead of jumping ahead. */
const longestStep = 1 / 20;
const stillness = 0.002;

type Pose = { readonly tiltX: number; readonly tiltY: number; readonly lift: number };
type Moving = { readonly at: number; readonly speed: number };

const resting: Pose = { tiltX: 0, tiltY: 0, lift: 0 };
const still: Moving = { at: 0, speed: 0 };

/** One step of a spring that never overshoots. It keeps its speed when the target changes, so nothing snaps. */
function follow({ at, speed }: Moving, target: number, seconds: number): Moving {
  const distance = at - target;
  const pull = speed + stiffness * distance;
  const fade = Math.exp(-stiffness * seconds);
  return { at: target + (distance + pull * seconds) * fade, speed: (speed - stiffness * pull * seconds) * fade };
}

const hasArrived = ({ at, speed }: Moving, target: number): boolean =>
  Math.abs(at - target) < stillness && Math.abs(speed) < stillness;

/**
 * Turns the print inside a card toward the mouse. Fingers don't hover, so they are ignored.
 *
 * Each frame is worked out here instead of by a CSS transition. A transition would restart on every move of the
 * mouse, and Safari shows that as a wobble, with a jump when the mouse leaves.
 */
export function useTilt() {
  const print = useRef<HTMLSpanElement>(null);
  const target = useRef(resting);
  const now = useRef({ tiltX: still, tiltY: still, lift: still });
  const frame = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    },
    [],
  );

  const moveTo = (pose: Pose) => {
    target.current = pose;
    if (frame.current !== null) return;
    let last = performance.now();
    const step = (time: number) => {
      const seconds = Math.min(Math.max(time - last, 0) / 1000, longestStep);
      last = time;
      const { tiltX, tiltY, lift } = target.current;
      const next = {
        tiltX: follow(now.current.tiltX, tiltX, seconds),
        tiltY: follow(now.current.tiltY, tiltY, seconds),
        lift: follow(now.current.lift, lift, seconds),
      };
      now.current = next;
      const style = print.current?.style;
      style?.setProperty("--tilt-x", `${next.tiltX.at.toFixed(3)}deg`);
      style?.setProperty("--tilt-y", `${next.tiltY.at.toFixed(3)}deg`);
      style?.setProperty("--lift", next.lift.at.toFixed(4));
      const isDone = hasArrived(next.tiltX, tiltX) && hasArrived(next.tiltY, tiltY) && hasArrived(next.lift, lift);
      frame.current = isDone ? null : requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  return {
    print,
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse" || prefersStill()) return;
      const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
      moveTo({
        tiltX: (0.4 - (event.clientY - top) / height) * 20,
        tiltY: ((event.clientX - left) / width - 0.5) * 26,
        lift: 1,
      });
    },
    onPointerLeave: () => {
      moveTo(resting);
    },
  };
}
