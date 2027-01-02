// The parts that every screen is built from. How they look is in styles.css. All of them are decoration to a screen
// reader, so anything they show is also said in words by whoever uses them.
import type { Finish } from "@one-thing/api/readouts";
import type { ReactNode, Ref } from "react";

const finishLook: Readonly<Record<Finish, string>> = {
  case: "finish-case",
  olive: "finish-olive",
  metal: "finish-metal",
  clay: "finish-clay",
};

const corners = ["top-(--inset) left-(--inset)", "top-(--inset) right-(--inset)", "bottom-(--inset) left-(--inset)", "right-(--inset) bottom-(--inset)"];

type DeviceProps = {
  readonly finish: Finish;
  /** Of the body's corners and around what is in it, in pixels. */
  readonly radius?: number;
  readonly pad?: number;
  /** How far the bolts are from the edges, in pixels. Without it, there are none. */
  readonly bolts?: number;
  /** For inside a button, where only phrasing content is allowed. */
  readonly isInline?: boolean;
  readonly className?: string;
  readonly bodyClassName?: string;
  readonly children: ReactNode;
};

export function Device({ finish, radius = 38, pad = 18, bolts, isInline = false, className = "", bodyClassName = "", children }: DeviceProps) {
  const Part = isInline ? "span" : "div";
  return (
    <Part className={`finish device ${finishLook[finish]} ${className}`} style={{ "--radius": `${radius}px`, "--pad": `${pad}px` }}>
      <Part className={`body ${bodyClassName}`}>
        {children}
        {bolts !== undefined &&
          corners.map((corner) => <span key={corner} aria-hidden="true" className={`bolt ${corner}`} style={{ "--inset": `${bolts}px` }} />)}
      </Part>
    </Part>
  );
}

type KnobProps = {
  /** Where it points, in degrees from the top. */
  readonly angle: number;
  readonly size: number;
  /** The part that turns. */
  readonly ref?: Ref<HTMLSpanElement>;
};

export function Knob({ angle, size, ref }: KnobProps) {
  return (
    <span aria-hidden="true" className="knob" style={{ "--size": `${size}px`, "--angle": `${angle}deg` }}>
      <span ref={ref} />
    </span>
  );
}

const sweep = 270;
const marks = 28;

/** Where a knob points when something is part of the way, from 0 to 1. */
export const angleAt = (share: number): number => share * sweep - sweep / 2;

type DialProps = {
  /** From 0 to 1. */
  readonly share: number;
  readonly size: number;
  /** Shows something other than the knob in the middle of the marks. */
  readonly children?: ReactNode;
};

/** A knob with marks around it, lit as far as it has been turned. */
export function Dial({ share, size, children }: DialProps) {
  const box = size * 1.54;
  const mark = (index: number): string => {
    const angle = (angleAt(index / (marks - 1)) * Math.PI) / 180;
    const isMajor = index % 9 === 0;
    const at = (reach: number) =>
      `${(box / 2 + reach * size * Math.sin(angle)).toFixed(1)} ${(box / 2 - reach * size * Math.cos(angle)).toFixed(1)}`;
    return `M${at(isMajor ? 0.63 : 0.655)}L${at(isMajor ? 0.75 : 0.695)}`;
  };
  return (
    <span aria-hidden="true" className="relative grid flex-none place-items-center" style={{ width: box, height: box }}>
      <svg viewBox={`0 0 ${box} ${box}`} className="absolute inset-0">
        {Array.from({ length: marks }, (_, index) => {
          const isLit = share > 0 && index <= Math.round(share * (marks - 1));
          return (
            <path
              key={index}
              d={mark(index)}
              className={isLit ? "stroke-[color:var(--flare)]" : index % 9 === 0 ? "stroke-[color:var(--major)]" : "stroke-[color:var(--tick)]"}
              strokeWidth={isLit ? 2.4 : 1.7}
            />
          );
        })}
      </svg>
      {children ?? <Knob angle={angleAt(share)} size={size} />}
    </span>
  );
}

export function Led({ isOn, className = "" }: { readonly isOn: boolean; readonly className?: string }) {
  return <span aria-hidden="true" data-on={isOn} className={`led ${className}`} />;
}

/** One light for each thing to do, lit when it is done. */
export function Meter({ done, total }: { readonly done: number; readonly total: number }) {
  return (
    <span aria-hidden="true" className="meter">
      {Array.from({ length: total }, (_, index) => (
        <span key={index} data-on={index < done} />
      ))}
    </span>
  );
}

/** Two rails from the top of the page to the last device on it. What holds them has to be positioned and isolated. */
export function Rails() {
  return (
    <>
      <span aria-hidden="true" className="rail -top-40 bottom-7 left-13 -z-1 w-[11px] sm:top-5" data-ends="true" />
      <span aria-hidden="true" className="rail right-13 -top-40 bottom-7 -z-1 w-[11px] sm:top-5" data-ends="true" />
    </>
  );
}

/** A slider with its cap as far up as the share, from 0 to 1. */
export function Slider({ share }: { readonly share: number }) {
  return (
    <span aria-hidden="true" className="slot block flex-none max-sm:h-[190px] sm:h-[262px]" style={{ "--share": String(share), "--level": `${Math.round(share * 100)}%` }}>
      <span className="cap" />
    </span>
  );
}

export function Pipe({ className }: { readonly className: string }) {
  return <span aria-hidden="true" className={`pipe ${className}`} />;
}

/** The app's mark: a lit orange button with a 1 on it. */
export function Mark() {
  return (
    <span
      aria-hidden="true"
      className="grid size-8 flex-none place-items-center rounded-full bg-linear-to-b from-[#ff8152] to-[#ee4d1b] text-[18px] leading-none font-extrabold text-soot shadow-[inset_0_1.5px_0_rgb(255_225_205/0.85),0_0_0_3px_rgb(10_11_14/0.85),0_4px_7px_rgb(0_0_0/0.4)]"
    >
      1
    </span>
  );
}

const icons = {
  arrow: "M3.5 10h13M11.5 5l5 5-5 5",
  back: "M16.5 10h-13M8.5 5l-5 5 5 5",
  /** Points down, and up when what it belongs to is open. */
  open: "M4.5 7.5l5.5 5.5 5.5-5.5",
  check: "M4 10.5l4 4L16 5.5",
  more: "M4.5 10h.01M10 10h.01M15.5 10h.01",
  pencil: "M4 16l.8-3.4L13.5 4l2.5 2.5-8.6 8.7z",
  up: "M10 16V4M5 9l5-5 5 5",
  down: "M10 4v12M5 11l5 5 5-5",
} as const;

export function Icon({ name }: { readonly name: keyof typeof icons }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`size-5 flex-none fill-none stroke-current [stroke-linecap:round] [stroke-linejoin:round] ${name === "more" ? "stroke-3" : "stroke-2"}`}
    >
      <path d={icons[name]} />
    </svg>
  );
}
