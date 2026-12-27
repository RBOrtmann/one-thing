import type { ObjectiveView, RoadmapStepView, RoadmapView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api, type Answer } from "../api.ts";
import { printFor, type Ground } from "@one-thing/api/prints";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Drawing, groundLook } from "./drawing.tsx";
import { LoadFailed } from "./load-failed.tsx";
import { ObjectiveDialog, type Editing } from "./objective-dialog.tsx";

type Stage = RoadmapView["stages"][number];

const grounds: readonly Ground[] = ["marigold", "teal", "pink", "olive"];

export function RoadmapPage() {
  const [answer, setAnswer] = useState<Answer<RoadmapView> | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [lastRemoved, setLastRemoved] = useState<ObjectiveView | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const load = useCallback(async () => {
    setAnswer(await api.roadmap());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={load} />;
  const { stages, anyWeek, removed } = answer.value;
  const open = (next: Editing) => {
    setLastRemoved(null);
    setEditing(next);
  };
  // The button that was pressed is gone afterwards, so the focus goes to the top.
  const afterPutBack = async () => {
    setLastRemoved(null);
    await load();
    heading.current?.focus();
  };
  return (
    <main className={`mt-5 ${lastRemoved === null ? "" : "pb-28"}`}>
      <h1 ref={heading} tabIndex={-1} className="outline-none headline mb-9 text-[clamp(50px,7.4vw,96px)]">Roadmap</h1>
      <ol aria-label="Stages" className="grid gap-4">
        {stages.map((stage, index) => (
          <li key={stage.id}>
            {stage.status === "current" ? (
              <CurrentStage stage={stage} number={index + 1} ground={grounds[index % grounds.length] ?? "marigold"} onOpen={open} reload={load} />
            ) : (
              <Folded label={String(index + 1)} title={stage.title} summary={countText(stage)} isDone={stage.status === "done" && stage.steps.length > 0}>
                <Steps stage={stage} onOpen={open} reload={load} />
              </Folded>
            )}
          </li>
        ))}
      </ol>
      <h2 className="mt-12 mb-4 text-muted">Outside the stages</h2>
      <Folded label={null} title="Ableton, any week" summary={`${anyWeek.length} to choose from`} isDone={false}>
        <Rows
          label="Ableton, any week"
          stage={null}
          rows={anyWeek.map((objective) => ({
            objective,
            details: sizeDetails(objective),
            editing: { objective, stage: null, isOptional: false, prerequisites: [] },
          }))}
          onOpen={open}
          reload={load}
        />
      </Folded>
      {removed.length > 0 && (
        <div className="mt-4">
          <Folded label={null} title="Removed" summary={`${removed.length} you can put back`} isDone={false}>
            <ul aria-label="Removed">
              {removed.map((objective) => (
                <li key={objective.id} className="flex items-center gap-4 border-t-2 border-current py-3">
                  <p className="mr-auto text-[17px] leading-snug font-semibold">{objective.title}</p>
                  <PutBack objective={objective} onDone={afterPutBack} />
                </li>
              ))}
            </ul>
          </Folded>
        </div>
      )}
      <div role="status">
        {lastRemoved !== null && (
          <div className="on-ink fixed inset-x-0 bottom-(--tabs) z-10 flex items-center gap-4 bg-ink px-5 py-3 text-paper sm:px-14 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <p className="mr-auto line-clamp-2">Removed “{lastRemoved.title}”</p>
            <PutBack objective={lastRemoved} onDone={afterPutBack} />
          </div>
        )}
      </div>
      {editing !== null && (
        <ObjectiveDialog
          editing={editing}
          stages={stages}
          onClose={() => {
            setEditing(null);
          }}
          onRemoved={(objective) => {
            setEditing(null);
            setLastRemoved(objective);
            // Its Edit button is gone, so there is nothing to go back to.
            requestAnimationFrame(() => heading.current?.focus());
          }}
          reload={load}
        />
      )}
    </main>
  );
}

function PutBack({ objective, onDone }: { readonly objective: ObjectiveView; readonly onDone: () => Promise<void> }) {
  const [problem, setProblem] = useState<string | null>(null);
  const putBack = async () => {
    const answer = await api.setRemoved(objective.id, false);
    if (answer.ok) await onDone();
    else setProblem(errorText(answer.error));
  };
  return (
    <div className="shrink-0 text-right">
      <button
        type="button"
        aria-label={`Put back ${objective.title}`}
        onClick={() => {
          void putBack();
        }}
        className={textButton}
      >
        Put back
      </button>
      {problem !== null && <p role="alert">{problem}</p>}
    </div>
  );
}

const textButton = "min-h-11 shrink-0 px-2 font-semibold underline underline-offset-4";
const countText = ({ steps }: Stage): string =>
  steps.length === 0 ? "Nothing here yet" : `${steps.filter((each) => each.isDone).length} of ${steps.length} done`;
const sizeDetails = ({ size }: ObjectiveView): readonly string[] => (size === "tiny" ? ["20 minutes or less"] : []);

type Changing = { readonly onOpen: (editing: Editing) => void; readonly reload: () => Promise<void> };
type CurrentProps = { readonly stage: Stage; readonly number: number; readonly ground: Ground } & Changing;

/** The stage I am in: a sheet of color, with the drawing of what comes next. */
function CurrentStage({ stage, number, ground, onOpen, reload }: CurrentProps) {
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
        <Steps stage={stage} onOpen={onOpen} reload={reload} />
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

function Steps({ stage, onOpen, reload }: { readonly stage: Stage } & Changing) {
  return (
    <>
      {stage.note !== null && <p className="mt-4 max-w-xl">{stage.note}</p>}
      <Rows
        label={stage.title}
        stage={stage.id}
        rows={stage.steps.map((step) => ({
          objective: step.objective,
          isDone: step.isDone,
          details: stepDetails(step),
          editing: { objective: step.objective, stage: stage.id, isOptional: step.isOptional, prerequisites: step.prerequisites },
        }))}
        onOpen={onOpen}
        reload={reload}
      />
    </>
  );
}

function stepDetails({ objective, isDone, isOptional, waitsFor }: RoadmapStepView): readonly string[] {
  if (isDone) return [];
  const names = new Intl.ListFormat("en-US").format(waitsFor.map((title) => `“${title}”`));
  return [...(waitsFor.length > 0 ? [`After ${names}`] : []), ...sizeDetails(objective), ...(isOptional ? ["Optional"] : [])];
}

type RowData = {
  readonly objective: ObjectiveView;
  /** Left out for something that is never used up. */
  readonly isDone?: boolean;
  readonly details: readonly string[];
  readonly editing: Editing;
};
type RowsProps = { readonly label: string; readonly stage: string | null; readonly rows: readonly RowData[] } & Changing;

/** The objectives of one stage, or those for any week, with buttons to change them. */
function Rows({ label, stage, rows, onOpen, reload }: RowsProps) {
  /** The IDs in their new order, while I am moving them. */
  const [order, setOrder] = useState<readonly string[] | null>(null);
  const [moved, setMoved] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const shown = order === null ? rows : order.flatMap((id) => rows.filter((each) => each.objective.id === id));

  const stop = () => {
    setOrder(null);
    setMoved("");
    setProblem(null);
  };
  const save = async (objectives: readonly string[]) => {
    setIsSaving(true);
    const answer = await api.reorder({ stage, objectives: [...objectives] });
    if (answer.ok) {
      await reload();
      stop();
    } else {
      setProblem(errorText(answer.error));
    }
    setIsSaving(false);
  };
  const move = (from: number, by: 1 | -1, button: HTMLButtonElement) => {
    const ids = shown.map((each) => each.objective.id);
    const id = ids[from];
    const to = from + by;
    if (id === undefined || to < 0 || to >= ids.length) return;
    // The row moves in the page, which would drop the focus.
    flushSync(() => {
      setOrder(ids.toSpliced(from, 1).toSpliced(to, 0, id));
      setMoved(`Moved to ${to + 1} of ${ids.length}`);
    });
    button.focus();
  };

  return (
    <>
      <ol aria-label={label} className="mt-4">
        {shown.map((row, index) => (
          <Row key={row.objective.id} {...row}>
            {order !== null ? (
              <span className="flex shrink-0">
                {([["up", -1], ["down", 1]] as const).map(([name, by]) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={`Move ${row.objective.title} ${name}`}
                    aria-disabled={index + by < 0 || index + by >= shown.length}
                    onClick={(event) => {
                      move(index, by, event.currentTarget);
                    }}
                    className="size-11 text-[22px] font-black aria-disabled:opacity-30"
                  >
                    {by < 0 ? "↑" : "↓"}
                  </button>
                ))}
              </span>
            ) : (
              row.isDone !== true && (
                <button
                  type="button"
                  aria-label={`Edit ${row.objective.title}`}
                  onClick={() => {
                    onOpen(row.editing);
                  }}
                  className={textButton}
                >
                  Edit
                </button>
              )
            )}
          </Row>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {moved}
      </p>
      {problem !== null && <p role="alert">{problem}</p>}
      <div className="flex flex-wrap gap-3.5 border-t-2 border-current pt-5">
        {order === null ? (
          <>
            <Button
              aria-label={`Add to ${label}`}
              onClick={() => {
                onOpen({ objective: null, stage });
              }}
            >
              Add
            </Button>
            {rows.length > 1 && (
              <Button
                aria-label={`Reorder ${label}`}
                onClick={() => {
                  setOrder(rows.map((each) => each.objective.id));
                }}
              >
                Reorder
              </Button>
            )}
          </>
        ) : (
          <>
            <Button look="main" disabled={isSaving} onClick={() => void save(order)}>
              Save order
            </Button>
            <Button onClick={stop}>Cancel</Button>
          </>
        )}
      </div>
    </>
  );
}

type RowProps = Omit<RowData, "editing"> & { readonly children: React.ReactNode };

function Row({ objective, isDone, details, children }: RowProps) {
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
      {children}
    </li>
  );
}
