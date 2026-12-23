import type { ObjectiveView } from "@one-thing/api/contract";
import { useId, useState } from "react";
import { api } from "../api.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = { readonly item: ObjectiveView; readonly onClose: () => void; readonly reload: () => Promise<void> };

export function RenameDialog({ item, onClose, reload }: Props) {
  const field = useId();
  const message = useId();
  const [title, setTitle] = useState(item.title);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    const answer = await api.rename(item.id, title);
    if (answer.ok) {
      await reload();
      onClose();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <Dialog
      title="Edit objective"
      description="Changes it for future weeks too. Anything already completed keeps its old wording."
      onClose={onClose}
    >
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
          className="block w-full resize-none rounded-[5px] border border-edge bg-chassis px-3 py-2.5"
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
