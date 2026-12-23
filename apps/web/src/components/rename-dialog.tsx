import { useId, useState } from "react";
import type { Answer } from "../api.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = {
  readonly heading: string;
  readonly description: string;
  readonly title: string;
  readonly rename: (title: string) => Promise<Answer<unknown>>;
  readonly onClose: () => void;
  readonly reload: () => Promise<void>;
};

export function RenameDialog({ heading, description, title: current, rename, onClose, reload }: Props) {
  const field = useId();
  const message = useId();
  const [title, setTitle] = useState(current);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    const answer = await rename(title);
    if (answer.ok) {
      await reload();
      onClose();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <Dialog title={heading} description={description} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label htmlFor={field} className="mb-1.5 block text-muted">
          Title
        </label>
        <textarea
          id={field}
          rows={3}
          value={title}
          aria-invalid={problem !== null}
          aria-describedby={message}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          className="block w-full resize-none border-2 border-ink px-3 py-2.5"
        />
        <p id={message} role="alert" className="mt-2">
          {problem}
        </p>
        <div className="mt-4 flex gap-3.5">
          <Button type="submit" look="main" disabled={isSaving}>
            Save
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
