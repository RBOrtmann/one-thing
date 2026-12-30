import { noteParts } from "../note-parts.ts";

/** Something I wrote, on its own slip of paper, so it can't be mistaken for a file name or a label. */
export function Note({ text }: { readonly text: string }) {
  return (
    <p role="note" aria-label="Note" className="slip mt-4 w-fit max-w-prose px-4 py-3 whitespace-pre-line">
      {noteParts(text).map((part, index) =>
        part.type === "text" ? (
          part.text
        ) : (
          // Nothing in a link has a state of its own, so its place can be its identity.
          <a key={index} href={part.text} target="_blank" rel="noreferrer" className="underline underline-offset-4 focus-visible:outline-offset-1">
            {part.text}
          </a>
        ),
      )}
    </p>
  );
}
