import type { SpinnerType, SpinnerView } from "@one-thing/api/contract";
import { useId, useState } from "react";
import { api } from "../api.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = { readonly spinner: SpinnerView; readonly onClose: () => void; readonly reload: () => Promise<unknown> };

const words: Readonly<Record<SpinnerType, { readonly title: string; readonly about: string; readonly ideas: string; readonly twists: string }>> = {
  loop: {
    title: "Edit loop lists",
    about: "One per line. A genre can end with a comma and its tempo, such as UK garage, 130-134.",
    ideas: "Genres",
    twists: "Twists",
  },
  sound: { title: "Edit sound lists", about: "One per line.", ideas: "Sounds", twists: "Limits" },
};

/** Changes both lists of a spinner, as plain lines of text. */
export function SpinnerDialog({ spinner, onClose, reload }: Props) {
  const field = useId();
  const { title, about, ...labels } = words[spinner.type];
  /** What I started from, even if the page behind this gets newer lists. */
  const [before] = useState({ ideas: spinner.ideas, twists: spinner.twists });
  const [lists, setLists] = useState({ ideas: spinner.ideas.join("\n"), twists: spinner.twists.join("\n") });
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    const answer = await api.editSpinner(spinner.type, { ideas: lists.ideas.split("\n"), twists: lists.twists.split("\n"), before });
    if (answer.ok) {
      await reload();
      onClose();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <Dialog title={title} description={about} onClose={onClose}>
      <form
        className="-mx-1 overflow-y-auto px-1"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {(["ideas", "twists"] as const).map((list) => (
          <div key={list} className="mb-3">
            <label htmlFor={`${field}${list}`} className="mb-1.5 block text-muted">
              {labels[list]}
            </label>
            <textarea
              id={`${field}${list}`}
              rows={7}
              value={lists[list]}
              onChange={(event) => {
                setLists({ ...lists, [list]: event.target.value });
              }}
              className="block w-full resize-y border-2 border-ink bg-paper px-3 py-2.5"
            />
          </div>
        ))}
        <p role="alert">{problem}</p>
        <div className="mt-4 flex gap-3.5 pb-1">
          <Button type="submit" look="main" disabled={isSaving}>
            Save
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
