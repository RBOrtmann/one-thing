import type { Drawing as DrawingName, Ground } from "@one-thing/api/prints";

const sheet = new URL("../prints.svg", import.meta.url).href;

export const groundLook: Readonly<Record<Ground, string>> = {
  teal: "bg-teal",
  marigold: "bg-marigold",
  pink: "bg-pink",
  olive: "bg-olive",
};

/** The ones that turn are square, and the app's mark has no margin. */
const boxes = { disc: "0 0 200 200", wheel: "0 0 400 400", mark: "0 0 332 319" } as const;

/** One drawing from the sheet. It is decoration, so it has no text of its own. */
export function Drawing({ name }: { readonly name: DrawingName | keyof typeof boxes }) {
  return (
    <svg viewBox={name === "disc" || name === "wheel" || name === "mark" ? boxes[name] : "0 0 400 480"} aria-hidden="true" className="block w-full overflow-visible">
      <use href={`${sheet}#${name}`} />
    </svg>
  );
}
