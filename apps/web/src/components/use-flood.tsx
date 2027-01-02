import { useCallback, useRef, type ReactNode } from "react";
import { circleFrom, ended, prefersStill, type Point } from "../motion.ts";

const readingTime = 700;

export type Flood = {
  readonly element: ReactNode;
  /** Fills the window with orange, from a point outward. Resolves once nothing else can be seen. */
  readonly cover: (from: Point) => Promise<void>;
  /** Shrinks the orange into an element, or fades it out if there is none. Does nothing if it isn't covering. */
  readonly land: (target: Element | null) => Promise<void>;
};

/** The one satisfying moment: winning a week. Nothing waits for `land`, and it can't be clicked or focused. */
export function useFlood(): Flood {
  const sheet = useRef<HTMLDivElement>(null);
  const covering = useRef<Animation | null>(null);

  const cover = useCallback(async (from: Point) => {
    const node = sheet.current;
    if (node === null || prefersStill()) return;
    node.hidden = false;
    covering.current = node.animate(circleFrom(from), {
      duration: 700, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards",
    });
    await ended(covering.current);
  }, []);

  const land = useCallback(async (target: Element | null) => {
    const node = sheet.current;
    const cover = covering.current;
    if (node === null || cover === null) return;
    covering.current = null;
    await new Promise((resolve) => setTimeout(resolve, readingTime));
    const leaving = node.animate(target === null ? [{ opacity: 1 }, { opacity: 0 }] : shrinkInto(target), {
      duration: 760, easing: "cubic-bezier(.7,0,.15,1)", fill: "forwards",
    });
    // Without this, the circle that covered the window would still cut the last frames.
    cover.cancel();
    await ended(leaving);
    node.hidden = true;
    leaving.cancel();
  }, []);

  const element = (
    <div
      ref={sheet}
      hidden
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 grid place-items-center bg-flame p-5 text-soot text-center"
    >
      <p className="number text-[clamp(46px,11vw,150px)] leading-[0.95] text-balance">This week is won.</p>
    </div>
  );
  return { element, cover, land };
}

function shrinkInto(target: Element): Keyframe[] {
  const { top, right, bottom, left } = target.getBoundingClientRect();
  return [
    { clipPath: "inset(0px 0px 0px 0px)" },
    { clipPath: `inset(${top}px ${window.innerWidth - right}px ${window.innerHeight - bottom}px ${left}px)` },
  ];
}
