import { trackSteps, type PickUpInput, type TrackKind, type TrackStep } from "@one-thing/api/contract";
import { useState } from "react";
import type { Answer } from "../api.ts";
import { errorText, stepName } from "../words.ts";
import { Button } from "./button.tsx";
import { Choices } from "./choices.tsx";
import { Dialog } from "./dialog.tsx";
import { kinds } from "./track-dialog.tsx";

type Props = {
  readonly title: string;
  readonly pickUp: (start: NonNullable<PickUpInput["start"]>) => Promise<Answer<unknown>>;
  readonly onPickedUp: () => Promise<void>;
  readonly onClose: () => void;
};

/** A sketch becomes a track when it is picked up, so it has to be said where it starts. */
export function PickUpDialog({ title, pickUp, onPickedUp, onClose }: Props) {
  const [from, setFrom] = useState<TrackStep>("arrange");
  const [kind, setKind] = useState<TrackKind>("original");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    const answer = await pickUp({ kind, from });
    if (answer.ok) {
      onClose();
      await onPickedUp();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <Dialog
      title="Pick it back up"
      description={`“${title}” becomes the track you’re finishing. If you’re on another one, that is set aside.`}
      onClose={onClose}
    >
      <form
        className="-mx-1 overflow-y-auto px-1"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Choices
          legend="What does it need next?"
          options={trackSteps.map((step) => ({ value: step, name: stepName(step) }))}
          chosen={from}
          onChoose={setFrom}
        />
        <Choices legend="What is it?" options={kinds.map((each) => ({ value: each.kind, name: each.name }))} chosen={kind} onChoose={setKind} />
        <p role="alert" className="mt-2">
          {problem}
        </p>
        <div className="mt-4 flex flex-wrap gap-3.5 pb-1">
          <Button type="submit" look="main" disabled={isSaving}>
            Finish this one
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
