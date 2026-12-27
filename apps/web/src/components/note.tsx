/** Something I wrote, on its own slip of paper, so it can't be mistaken for a file name or a label. */
export function Note({ text }: { readonly text: string }) {
  return (
    <p role="note" aria-label="Note" className="slip mt-4 w-fit max-w-prose px-4 py-3 whitespace-pre-line">
      {text}
    </p>
  );
}
