const shapes = {
  /** Two marks, like the weeks of the year. */
  week: "M8 20 12 6M16 20 20 6",
  /** A waveform. */
  history: "M4 11v4M9 6v14M14 9v8M19 4v18M24 11v4",
  /** Stages, one under the other. */
  roadmap: "M5 7h18M5 13h13M5 19h8",
  /** A knob. */
  spin: "M14 5a9 9 0 1 0 .01 0M14 14V8.5",
} as const;

export type TabShape = keyof typeof shapes;

/** A sign for a page, on a phone's tabs. It is decoration, so it has no text of its own. */
export function TabIcon({ shape }: { readonly shape: TabShape }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className="size-7 fill-none stroke-current stroke-[2.3] [stroke-linecap:round] sm:hidden">
      <path d={shapes[shape]} />
    </svg>
  );
}
