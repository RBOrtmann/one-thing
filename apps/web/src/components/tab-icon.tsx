const shapes = {
  /** A print, with its drawing cut out. */
  print: "M5 3.5 21.5 2 23 25.5 6.5 26ZM10 9.5 9.5 15.5 14 18.5 18.5 15 17.5 9 13.5 7.5Z",
  /** A record. */
  record: "M9 2.5 19 2 25.5 9 26 19 19 25.5 9 26 2.5 19.5 2 9ZM12 10.5 10.5 14 12 17 16 17.5 17.5 14 16 10.5Z",
  /** Stages, one after the other. */
  steps: "M2 3.5 14 2.5 14.5 8.5 2.5 9ZM7.5 11.5 20 11 20.5 17 7 17.5ZM13 20 26 19.5 25.5 25.5 13.5 26Z",
  /** A wheel in slices, with its pointer. */
  wheel: "M10.5 0.5 17.5 1 14 7.5ZM13 14 6 6.5 2 14.5ZM14 15.5 3 17 7.5 24.5ZM15 15.5 10 26 19.5 25.5ZM16 14.5 22.5 23.5 26 15.5ZM15.5 13 25.5 12.5 21 6Z",
} as const;

export type TabShape = keyof typeof shapes;

/** A small cut-paper shape above a tab's name. It is decoration, so it has no text of its own. */
export function TabIcon({ shape }: { readonly shape: TabShape }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className="size-6 fill-current sm:hidden">
      <path fillRule="evenodd" d={shapes[shape]} />
    </svg>
  );
}
