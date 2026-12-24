import type { ObjectiveView, RoadmapStepView, RoadmapView } from "@one-thing/api/contract";
import { useCallback, useEffect, useState } from "react";
import { api, type Answer } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { printFor, type Ground } from "../prints.ts";
import { Drawing, groundLook } from "./drawing.tsx";
import { LoadFailed } from "./load-failed.tsx";
import { RenameDialog } from "./rename-dialog.tsx";

type Stage = RoadmapView["stages"][number];

const grounds: readonly Ground[] = ["marigold", "teal", "pink", "olive"];

export function RoadmapPage() {
  const [answer, setAnswer] = useState<Answer<RoadmapView> | null>(null);
  const [edited, setEdited] = useState<ObjectiveView | null>(null);
  const load = useCallback(async () => {
    setAnswer(await api.roadmap());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={load} />;
  const { stages, anyWeek } = answer.value;
  return (
    <main className="mt-5">
      <h1 className="headline mb-9 text-[clamp(50px,7.4vw,96px)]">Roadmap</h1>
      <ol aria-label="Stages" className="grid gap-4">
        {stages.map((stage, index) => (
          <li key={stage.id}>
            {stage.status === "current" ? (
              <CurrentStage stage={stage} number={index + 1} ground={grounds[index % grounds.length] ?? "marigold"} onEdit={setEdited} />
            ) : (
              <Folded label={String(index + 1)} title={stage.title} summary={countText(stage)} isDone={stage.status === "done"}>
                <Steps stage={stage} onEdit={setEdited} />
              </Folded>
            )}
          </li>
        ))}
      </ol>
      <h2 className="mt-12 mb-4 text-muted">Outside the stages</h2>
      <Folded label={null} title="Ableton, any week" summary={`${anyWeek.length} to choose from`} isDone={false}>
        <ul aria-label="Ableton, any week">
          {anyWeek.map((objective) => (
            <Row key={objective.id} objective={objective} details={sizeDetails(objective)} onEdit={setEdited} />
          ))}
        </ul>
      </Folded>
      {edited !== null && (
        <RenameDialog
          heading="Edit objective"
          description="Changes it everywhere. Anything already completed keeps its old wording."
          title={edited.title}
          rename={(title) => api.rename(edited.id, title)}
          onClose={() => {
            setEdited(null);
          }}
          reload={load}
        />
      )}
    </main>
  );
}

const countText = ({ steps }: Stage): string => `${steps.filter((each) => each.isDone).length} of ${steps.length} done`;
const sizeDetails = ({ size }: ObjectiveView): readonly string[] => (size === "tiny" ? ["20 minutes or less"] : []);

type OnEdit = (objective: ObjectiveView) => void;
type CurrentProps = { readonly stage: Stage; readonly number: number; readonly ground: Ground; readonly onEdit: OnEdit };

/** The stage I am in: a sheet of color, with the drawing of what comes next. */
function CurrentStage({ stage, number, ground, onEdit }: CurrentProps) {
  const next = stage.steps.find((each) => !each.isDone && each.waitsFor.length === 0);
  return (
    <section aria-label={stage.title} className={`on-print sheet relative grid gap-x-12 gap-y-6 px-5 py-9 sm:px-10 lg:grid-cols-[300px_minmax(0,1fr)] ${groundLook[ground]}`}>
      <div aria-hidden="true" className="relative max-lg:hidden">
        <p className="headline text-[150px] text-off">{number}</p>
        {next !== undefined && (
          <div className="-mt-14">
            <Drawing name={printFor(next.objective).drawing} />
          </div>
        )}
      </div>
      <div>
        <p className="font-semibold">Stage {number}, where you are now</p>
        <h2 className="headline mt-2 text-[clamp(34px,4.4vw,56px)] text-balance">{stage.title}</h2>
        <p className="mt-4">{countText(stage)}</p>
        <Steps stage={stage} onEdit={onEdit} />
      </div>
    </section>
  );
}

type FoldedProps = {
  readonly label: string | null;
  readonly title: string;
  readonly summary: string;
  readonly isDone: boolean;
  readonly children: React.ReactNode;
};

/** A strip that opens to show what is in it. */
function Folded({ label, title, summary, isDone, children }: FoldedProps) {
  return (
    <details className="group">
      <summary className="sheet flex min-h-20 cursor-pointer list-none items-center gap-x-5 bg-off px-5 py-4 sm:px-10 [&::-webkit-details-marker]:hidden">
        {label !== null && <span className="headline w-9 shrink-0 text-[40px]">{label}</span>}
        <span className="mr-auto">
          <span className="block text-[21px] leading-tight font-extrabold tracking-[-0.025em] text-balance">{title}</span>
          <span className="mt-1 flex items-center gap-1.5">
            {isDone && <span aria-hidden="true" className="lamp size-[14px] bg-flame" />}
            {summary}
          </span>
        </span>
        <span aria-hidden="true" className="text-[34px] leading-none font-black transition-transform group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="px-5 pb-6 sm:px-10">{children}</div>
    </details>
  );
}

function Steps({ stage, onEdit }: { readonly stage: Stage; readonly onEdit: OnEdit }) {
  return (
    <>
      {stage.note !== null && <p className="mt-4 max-w-xl">{stage.note}</p>}
      <ol aria-label={stage.title} className="mt-4">
        {stage.steps.map((step) => (
          <Row key={step.objective.id} objective={step.objective} isDone={step.isDone} details={stepDetails(step)} onEdit={onEdit} />
        ))}
      </ol>
    </>
  );
}

function stepDetails({ objective, isDone, isOptional, waitsFor }: RoadmapStepView): readonly string[] {
  if (isDone) return [];
  const names = new Intl.ListFormat("en-US").format(waitsFor.map((title) => `“${title}”`));
  return [...(waitsFor.length > 0 ? [`After ${names}`] : []), ...sizeDetails(objective), ...(isOptional ? ["Optional"] : [])];
}

type RowProps = {
  readonly objective: ObjectiveView;
  /** Left out for something that is never used up. */
  readonly isDone?: boolean;
  readonly details: readonly string[];
  readonly onEdit: OnEdit;
};

function Row({ objective, isDone, details, onEdit }: RowProps) {
  return (
    <li className="flex items-center gap-4 border-t-2 border-current py-3">
      {isDone !== undefined && <span aria-hidden="true" className={`lamp size-[18px] shrink-0 ${isDone ? "bg-flame" : "bg-off"}`} />}
      <div className="mr-auto">
        <p className="text-[17px] leading-snug font-semibold">
          {objective.title}
          {isDone !== undefined && <span className="sr-only">{isDone ? ", done" : ", to do"}</span>}
        </p>
        {details.map((each) => (
          <p key={each} className="text-[15px] text-muted">
            {each}
          </p>
        ))}
      </div>
      {isDone !== true && !isReadOnly && (
        <button
          type="button"
          aria-label={`Edit ${objective.title}`}
          onClick={() => {
            onEdit(objective);
          }}
          className="min-h-11 shrink-0 px-2 font-semibold underline underline-offset-4"
        >
          Edit
        </button>
      )}
    </li>
  );
}
