import type { ObjectiveView } from "@one-thing/api/contract";
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { errorText, kindName } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = {
  readonly item: ObjectiveView;
  readonly onClose: () => void;
  readonly onSwapped: (replacement: string) => void;
  readonly reload: () => Promise<void>;
};

export function SwapDialog({ item, onClose, onSwapped, reload }: Props) {
  const [options, setOptions] = useState<readonly ObjectiveView[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    void api.swapOptions(item.id).then((answer) => {
      if (!isCurrent) return;
      if (answer.ok) setOptions(answer.value.objectives);
      else setProblem(errorText(answer.error));
    });
    return () => {
      isCurrent = false;
    };
  }, [item.id]);

  const swap = async (replacement: string) => {
    setIsSaving(true);
    const answer = await api.swap(item.id, replacement);
    if (answer.ok) {
      onSwapped(replacement);
      await reload();
      onClose();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <Dialog title="Swap for" description={`Replaces “${item.title}” this week.`} onClose={onClose}>
      {problem !== null && (
        <p role="alert" className="mb-4">
          {problem}
        </p>
      )}
      {options?.length === 0 && <p className="mb-5">Nothing else fits this place on the menu right now.</p>}
      <ul aria-label="Objectives you can swap in" className="-mx-3 mb-5 overflow-y-auto">
        {options?.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void swap(option.id)}
              className="group block min-h-11 w-full rounded-2xl px-3 py-2.5 text-left font-semibold -outline-offset-3 hover:bg-text/10"
            >
              {option.title}
              <span className="block font-[450] text-sub group-hover:text-text">
                {kindName(option.kind)}
                {option.size === "tiny" && ", 20 min"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Button className="self-start" onClick={onClose}>
        Keep it
      </Button>
    </Dialog>
  );
}
