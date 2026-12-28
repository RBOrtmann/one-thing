import { restLengths, type RestLength } from "@one-thing/api/contract";
import { useId, useState } from "react";
import type { Answer } from "../api.ts";
import { daysAfter, errorText, shortDayName } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";
import type { Nudges } from "./use-nudges.ts";

type Choice = { readonly title: string; readonly weeks: RestLength; readonly note: string };
type Props = {
  readonly heading: string;
  /** What to call a sketch. Left out for a song that has a name. */
  readonly name?: string | null;
  readonly note?: string;
  readonly today: string;
  readonly nudges: Nudges;
  readonly save: (choice: Choice) => Promise<Answer<unknown>>;
  readonly onClose: () => void;
  readonly reload: () => Promise<void>;
};

/** Says how long a song rests, and what to remember when it is back. */
export function RestDialog({ heading, name = null, note: firstNote = "", today, nudges, save, onClose, reload }: Props) {
  const id = useId();
  const [title, setTitle] = useState(name ?? "");
  const [weeks, setWeeks] = useState<RestLength>(restLengths[0]);
  const [note, setNote] = useState(firstNote);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    // Asked in the same moment as the press, because Safari ignores the question at any other time.
    if (nudges.state === "ask") void nudges.turnOn();
    setIsSaving(true);
    const answer = await save({ title, weeks, note });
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
      title={heading}
      description={
        nudges.state === "ask" || nudges.state === "on"
          ? "You’ll get a nudge when it’s time to come back."
          : "You’ll find it under Resting when it’s time to come back."
      }
      onClose={onClose}
    >
      <form
        className="-mx-1 overflow-y-auto px-1"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {name !== null && (
          <>
            <label htmlFor={`${id}title`} className="mb-1.5 block text-muted">
              What’s it called?
            </label>
            <input
              id={`${id}title`}
              type="text"
              value={title}
              aria-describedby={`${id}problem`}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
              className="mb-4 block min-h-12 w-full border-2 border-ink px-3 py-2"
            />
          </>
        )}
        <fieldset>
          <legend className="mb-1.5 text-muted">For how long?</legend>
          <div className="grid grid-cols-2 gap-3">
            {restLengths.map((length) => (
              <label
                key={length}
                className="relative cursor-pointer border-2 border-ink px-3.5 py-3 has-checked:bg-marigold has-focus-visible:outline-3 has-focus-visible:-outline-offset-6"
              >
                <input
                  type="radio"
                  name={`${id}weeks`}
                  checked={weeks === length}
                  onChange={() => {
                    setWeeks(length);
                  }}
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                />
                <span className="block text-[19px] font-extrabold tracking-[-0.025em]">{length === 1 ? "1 week" : `${length} weeks`}</span>
                {shortDayName(daysAfter(today, length * 7))}
              </label>
            ))}
          </div>
        </fieldset>
        <label htmlFor={`${id}note`} className="mt-4 mb-1.5 block text-muted">
          Note for future you, if you like
        </label>
        <textarea
          id={`${id}note`}
          rows={3}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
          className="block w-full resize-none border-2 border-ink px-3 py-2.5"
        />
        <p id={`${id}problem`} role="alert" className="mt-2">
          {problem}
        </p>
        <div className="mt-4 flex flex-wrap gap-3.5 pb-1">
          <Button type="submit" look="main" disabled={isSaving}>
            {heading}
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </Dialog>
  );
}
