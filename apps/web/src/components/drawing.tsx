import type { Drawing as DrawingName } from "@one-thing/api/readouts";

const sheet = new URL("../readouts.svg", import.meta.url).href;

/** One drawing from the sheet, lit in the accent of the screen it is on. It is decoration, so it has no text of its own. */
export function Drawing({ name }: { readonly name: DrawingName }) {
  return (
    <svg viewBox="0 0 220 104" aria-hidden="true" className="block w-full text-accent">
      <use href={`${sheet}#${name}`} />
    </svg>
  );
}
