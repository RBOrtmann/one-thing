import type { ProofView } from "@one-thing/api/contract";
import { useId, useState } from "react";
import { api } from "../api.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = {
  readonly completion: { readonly id: string; readonly note: string | null; readonly proofs: readonly ProofView[] };
  /** Tells its button apart from the others, where several completions are listed. */
  readonly title?: string;
  readonly reload: () => Promise<void>;
};

/** Changes what I wrote about something I completed, or adds it afterward. */
export function EditNote({ completion, title, reload }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  // The same choice as the domain's `noteOf`: a written proof is the note if there is no other.
  const note = completion.note ?? completion.proofs.find((each) => each.type === "note")?.text ?? null;
  const label = note === null ? "Add a note" : "Edit note";
  return (
    <>
      <Button
        aria-label={title === undefined ? label : `${label}: ${title}`}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {label}
      </Button>
      {isOpen && (
        <NoteDialog
          heading={label}
          before={note ?? ""}
          save={(text, before) => api.editNote(completion.id, { text, before })}
          reload={reload}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
}

type DialogProps = {
  readonly heading: string;
  readonly before: string;
  readonly save: (text: string, before: string) => ReturnType<typeof api.editNote>;
  readonly reload: () => Promise<void>;
  readonly onClose: () => void;
};

function NoteDialog({ heading: firstHeading, before: firstBefore, save, reload, onClose }: DialogProps) {
  const id = useId();
  // The page behind can load again while this is open, and what I started from must stay what it was.
  const [heading] = useState(firstHeading);
  const [before] = useState(firstBefore);
  const [text, setText] = useState(before);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    setIsSaving(true);
    const answer = await save(text, before);
    if (answer.ok) {
      await reload();
      onClose();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <Dialog title={heading} description="Only you see it. Nothing else about what you completed changes." onClose={onClose}>
      <form
        className="-mx-1 overflow-y-auto px-1"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor={`${id}note`} className="mb-1.5 block text-muted">
          Note
        </label>
        <textarea
          id={`${id}note`}
          rows={6}
          value={text}
          aria-invalid={problem !== null}
          aria-describedby={`${id}problem`}
          onChange={(event) => {
            setText(event.target.value);
          }}
          className="block w-full resize-none border-2 border-ink px-3 py-2.5"
        />
        <p id={`${id}problem`} role="alert" className="mt-2">
          {problem}
        </p>
        <div className="mt-4 flex flex-wrap gap-3.5 pb-1">
          <Button type="submit" look="main" disabled={isSaving}>
            Save
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
