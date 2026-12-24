import type { ObjectiveInput, ObjectiveView, ProofType, RoadmapView } from "@one-thing/api/contract";
import { useId, useState, type ReactNode } from "react";
import { api, type Answer } from "../api.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Choices } from "./choices.tsx";
import { Dialog } from "./dialog.tsx";

type Kind = ObjectiveView["kind"];

/** What the dialog is for: a new objective in a stage, or in none, or one that is there already. */
export type Editing =
  | { readonly objective: null; readonly stage: string | null }
  | {
      readonly objective: ObjectiveView;
      readonly stage: string | null;
      readonly isOptional: boolean;
      readonly prerequisites: readonly string[];
    };

type Props = {
  readonly editing: Editing;
  readonly stages: RoadmapView["stages"];
  readonly onClose: () => void;
  readonly onRemoved: (objective: ObjectiveView) => void;
  readonly reload: () => Promise<void>;
};

const kinds: readonly { readonly value: Kind; readonly name: string }[] = [
  { value: "ableton", name: "Work in Ableton" },
  { value: "release_setup", name: "Release setup" },
  { value: "publish", name: "Publishing" },
];
/** In the order the app stores them. */
const proofs: readonly { readonly type: ProofType; readonly name: string }[] = [
  { type: "audio", name: "Audio" },
  { type: "archive", name: "ZIP" },
  { type: "document", name: "Image or PDF" },
  { type: "link", name: "Link" },
  { type: "note", name: "Written note" },
];
const fieldLook = "block w-full border-2 border-ink bg-paper px-3 py-2.5";
/** Not a stage's ID, because those can't contain spaces. */
const anyWeek = "any week";

function usualProofs(kind: Kind): readonly ProofType[] {
  switch (kind) {
    case "ableton":
      return ["audio"];
    case "release_setup":
      return ["document", "note"];
    case "publish":
      return ["link"];
  }
}

/** Adds an objective to the roadmap, or changes or removes one. */
export function ObjectiveDialog({ editing, stages, onClose, onRemoved, reload }: Props) {
  const ids = useId();
  const { objective } = editing;
  const [title, setTitle] = useState(objective?.title ?? "");
  const [place, setPlace] = useState(editing.stage ?? anyWeek);
  const [kind, setKind] = useState<Kind>(objective?.kind ?? (editing.stage === null ? "ableton" : "release_setup"));
  const [accepted, setAccepted] = useState<readonly ProofType[]>(objective?.acceptedProofs ?? usualProofs(kind));
  const [isTiny, setIsTiny] = useState(objective?.size === "tiny");
  const [isOptional, setIsOptional] = useState(editing.objective !== null && editing.isOptional);
  const [after, setAfter] = useState<readonly string[]>(editing.objective === null ? [] : editing.prerequisites);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const isInStage = place !== anyWeek;
  const steps = stages.flatMap((stage) => stage.steps).filter((each) => !each.isDone && each.objective.id !== objective?.id);
  const waiting = steps.filter((each) => after.includes(each.objective.id)).length;

  const changeKind = (next: Kind) => {
    if (next === kind) return;
    setKind(next);
    setAccepted(usualProofs(next));
  };
  const send = async (change: Promise<Answer<unknown>>, done: () => void) => {
    setIsSaving(true);
    const answer = await change;
    if (answer.ok) {
      await reload();
      done();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };
  const save = () => {
    const [first, ...others] = proofs.flatMap(({ type }) => (accepted.includes(type) ? [type] : []));
    if (first === undefined) {
      setProblem("Choose at least one kind of proof.");
      return;
    }
    const input: ObjectiveInput = {
      title,
      size: isTiny ? "tiny" : "normal",
      acceptedProofs: [first, ...others],
      place: isInStage
        ? { type: "stage", milestoneId: place, kind, optional: isOptional, prerequisites: [...after] }
        : { type: "any_week" },
    };
    void send(objective === null ? api.addObjective(input) : api.editObjective(objective.id, input), onClose);
  };

  return (
    <Dialog
      title={objective === null ? "Add objective" : "Edit objective"}
      description={
        objective === null
          ? "It goes at the end of its list. You can move it from there."
          : "Changes it everywhere. Anything already completed keeps its old wording."
      }
      onClose={onClose}
    >
      <form
        className="-mx-1 overflow-y-auto px-1"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <label htmlFor={`${ids}title`} className="mb-1.5 block text-muted">
          Title
        </label>
        <textarea
          id={`${ids}title`}
          rows={3}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          className={`${fieldLook} resize-none`}
        />
        <label htmlFor={`${ids}place`} className="mt-3 mb-1.5 block text-muted">
          Where it belongs
        </label>
        <select
          id={`${ids}place`}
          value={place}
          onChange={(event) => {
            setPlace(event.target.value);
            if (event.target.value === anyWeek) changeKind("ableton");
          }}
          className={`${fieldLook} min-h-12`}
        >
          {stages.map((stage, index) => (
            <option key={stage.id} value={stage.id}>
              {index + 1}. {stage.title}
            </option>
          ))}
          <option value={anyWeek}>Ableton, any week, as often as I like</option>
        </select>
        {isInStage && <Choices legend="What kind of work is it?" options={kinds} chosen={kind} onChoose={changeKind} />}
        {kind === "publish" ? (
          <p className="mt-3">The public link is its proof.</p>
        ) : (
          <fieldset className="mt-3">
            <legend className="text-muted">What proves it is done? Any one of these</legend>
            <div className="flex flex-wrap gap-x-6">
              {proofs.map(({ type, name }) => (
                <Check key={type} isOn={accepted.includes(type)} onChange={(isOn) => {
                  setAccepted(isOn ? [...accepted, type] : accepted.filter((each) => each !== type));
                }}>
                  {name}
                </Check>
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-3">
          <Check isOn={isTiny} onChange={setIsTiny}>
            Takes 20 minutes or less
          </Check>
          {isInStage && (
            <Check isOn={isOptional} onChange={setIsOptional}>
              Optional, so the stage can finish without it
            </Check>
          )}
        </div>
        {isInStage && steps.length > 0 && (
          <details className="mt-1">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4 -outline-offset-3">
              {waiting === 0 ? "Waits for nothing" : `Waits for ${waiting} ${waiting === 1 ? "other" : "others"}`}
            </summary>
            <fieldset>
              <legend className="text-muted">Finish these first</legend>
              {steps.map((each) => (
                <Check
                  key={each.objective.id}
                  isOn={after.includes(each.objective.id)}
                  onChange={(isOn) => {
                    setAfter(isOn ? [...after, each.objective.id] : after.filter((id) => id !== each.objective.id));
                  }}
                >
                  {each.objective.title}
                </Check>
              ))}
            </fieldset>
          </details>
        )}
        <p role="alert" className="mt-2">
          {problem}
        </p>
        <div className="mt-4 flex flex-wrap gap-3.5 pb-1">
          <Button type="submit" look="main" disabled={isSaving}>
            {objective === null ? "Add" : "Save"}
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          {objective !== null && (
            <Button
              className="sm:ml-auto"
              disabled={isSaving}
              onClick={() =>
                void send(api.setRemoved(objective.id, true), () => {
                  onRemoved(objective);
                })
              }
            >
              Remove
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

type CheckProps = { readonly isOn: boolean; readonly onChange: (isOn: boolean) => void; readonly children: ReactNode };

function Check({ isOn, onChange, children }: CheckProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 py-1.5 leading-snug">
      <input
        type="checkbox"
        checked={isOn}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
        className="size-5 shrink-0 accent-ink"
      />
      {children}
    </label>
  );
}
