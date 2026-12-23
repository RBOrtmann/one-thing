import { trackSteps, type TrackKind, type TrackStep, type TrackView } from "@one-thing/api/contract";
import { useId, useState } from "react";
import { api, type Answer } from "../api.ts";
import { errorText, stepName } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = { readonly tracks: readonly TrackView[]; readonly onClose: () => void; readonly reload: () => Promise<void> };

const kinds: readonly { readonly kind: TrackKind; readonly name: string }[] = [
  { kind: "original", name: "An original" },
  { kind: "remix", name: "A remix or bootleg" },
];

/** Names a track to finish, goes back to one that was set aside, or sets the current one aside. */
export function TrackDialog({ tracks, onClose, reload }: Props) {
  const field = useId();
  const message = useId();
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState<TrackStep>("arrange");
  const [kind, setKind] = useState<TrackKind>("original");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const current = tracks.find((each) => each.isCurrent);
  const others = tracks.filter((each) => !each.isCurrent);

  const save = async (change: Promise<Answer<unknown>>) => {
    setIsSaving(true);
    const answer = await change;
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
      title={current === undefined ? "Choose a track" : "Change track"}
      description={
        current === undefined
          ? "An unfinished project is a good place to start."
          : `“${current.title}” will be set aside, and you can come back to it.`
      }
      onClose={onClose}
    >
      <div className="-mx-1 overflow-y-auto px-1">
        {others.length > 0 && (
          <>
            <h3 className="font-extrabold">Go back to one</h3>
            <ul className="-mx-1 mb-5">
              {others.map((track) => (
                <li key={track.id}>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void save(api.chooseTrack(track.id))}
                    className="group block min-h-11 w-full px-1 py-2.5 text-left font-semibold -outline-offset-3 hover:bg-off"
                  >
                    {track.title}
                    <span className="block text-[15px] font-normal text-muted group-hover:text-ink">{nextText(track)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <h3 className="mb-2 font-extrabold">Or start with another</h3>
          </>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save(api.startTrack({ title, kind, from }));
          }}
        >
          <label htmlFor={field} className="mb-1.5 block text-muted">
            Name, even a rough one
          </label>
          <input
            id={field}
            type="text"
            value={title}
            aria-invalid={problem !== null}
            aria-describedby={message}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            className="block min-h-12 w-full border-2 border-ink px-3 py-2"
          />
          <p id={message} role="alert" className="mt-2">
            {problem}
          </p>
          <Choices
            legend="What does it need next?"
            options={trackSteps.map((step) => ({ value: step, name: stepName(step) }))}
            chosen={from}
            onChoose={setFrom}
          />
          <Choices
            legend="What is it?"
            options={kinds.map((each) => ({ value: each.kind, name: each.name }))}
            chosen={kind}
            onChoose={setKind}
          />
          <div className="mt-5 flex flex-wrap gap-3.5 pb-1">
            <Button type="submit" look="main" disabled={isSaving}>
              Finish this one
            </Button>
            {current !== undefined && (
              <Button disabled={isSaving} onClick={() => void save(api.chooseTrack(null))}>
                Just set it aside
              </Button>
            )}
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}

function nextText(track: TrackView): string {
  const next = track.steps.find((each) => !each.done);
  return next === undefined ? "Finished" : `Next: ${stepName(next.step).toLowerCase()}`;
}

type ChoicesProps<T extends string> = {
  readonly legend: string;
  readonly options: readonly { readonly value: T; readonly name: string }[];
  readonly chosen: T;
  readonly onChoose: (value: T) => void;
};

function Choices<T extends string>({ legend, options, chosen, onChoose }: ChoicesProps<T>) {
  const group = useId();
  return (
    <fieldset className="mt-3">
      <legend className="text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-x-6">
        {options.map(({ value, name }) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="radio"
              name={group}
              checked={value === chosen}
              onChange={() => {
                onChoose(value);
              }}
              className="size-5 accent-ink"
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
