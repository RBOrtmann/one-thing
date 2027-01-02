import type { ObjectiveView, RoadmapStepView, RoadmapView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { api, type Answer } from "../api.ts";
import type { Finish } from "@one-thing/api/readouts";
import { useIsNarrow } from "../is-narrow.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Device, Icon, Led, Meter, Pipe, Rails } from "./hardware.tsx";
import { LoadFailed } from "./load-failed.tsx";
import { ObjectiveDialog, type Editing } from "./objective-dialog.tsx";
import { WholeWords } from "./whole-words.tsx";

type Stage = RoadmapView["stages"][number];

const finishes: readonly Finish[] = ["case", "olive", "metal", "clay"];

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
    <main className={`relative isolate ${lastRemoved === null ? "" : "pb-28"}`}>
      <h1 ref={heading} tabIndex={-1} className="sr-only">Roadmap</h1>
      <Rails />
      <ol aria-label="Stages" className="grid grid-cols-1 gap-9">
        {stages.map((stage, index) => (
          <li key={stage.id} className="relative isolate">
            {stage.status === "current" && <Pipe className={`left-12 -z-1 ${index === 0 ? "-top-14 h-[57px] sm:hidden" : "-top-[38px] h-[39px]"}`} />}
            {stage.status === "current" ? (
              <CurrentStage stage={stage} number={index + 1} onOpen={open} reload={load} />
            ) : (
              <Folded
                label={String(index + 1)}
                title={stage.title}
                finish={finishes[index % finishes.length] ?? "case"}
                summary={countText(stage)}
                meter={<Meter done={stage.steps.filter((each) => each.isDone).length} total={stage.steps.length} />}
              >
                <Steps stage={stage} onOpen={open} reload={load} />
              </Folded>
            )}
          </li>
        ))}
      </ol>
      <h2 className="sr-only">Outside the stages</h2>
      <div className="mt-9">
        <Folded label={null} title="Ableton, any week" finish="case" summary={`${anyWeek.length} to choose from`}>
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
      </div>
      {removed.length > 0 && (
        <div className="mt-9">
          <Folded label={null} title="Removed" finish="case" summary={`${removed.length} you can put back`}>
            <ul aria-label="Removed">
              {removed.map((objective) => (
                <li key={objective.id} className="flex items-center gap-4 border-t border-line py-3">
                  <p className="mr-auto leading-snug">{objective.title}</p>
                  <PutBack objective={objective} onDone={afterPutBack} />
                </li>
              ))}
            </ul>
          </Folded>
        </div>
      )}
      <div role="status">
        {lastRemoved !== null && (
          <div className="screen fixed inset-x-0 bottom-(--tabs) z-10 flex items-center gap-4 !rounded-none !border-x-0 px-5 py-3 sm:px-14 sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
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
const iconButton = "grid size-11 shrink-0 place-items-center rounded-full text-sub hover:text-text";
const countText = ({ steps }: Stage): string =>
  steps.length === 0 ? "Nothing here yet" : `${steps.filter((each) => each.isDone).length} of ${steps.length} done`;
const sizeDetails = ({ size }: ObjectiveView): readonly string[] => (size === "tiny" ? ["20 minutes or less"] : []);

type Changing = { readonly onOpen: (editing: Editing) => void; readonly reload: () => Promise<void> };
type CurrentProps = { readonly stage: Stage; readonly number: number } & Changing;

/** The stage I am in, with its steps on a large screen. */
function CurrentStage({ stage, number, onOpen, reload }: CurrentProps) {
  const isNarrow = useIsNarrow();
  return (
    <section aria-label={stage.title}>
      <Device finish="case" radius={isNarrow ? 38 : 44} pad={isNarrow ? 18 : 24} bolts={isNarrow ? 15 : 17}>
        <div className="screen grid grid-cols-1 gap-x-12 gap-y-8 px-5.5 py-8 sm:px-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:py-11">
          <div>
            <p aria-hidden="true" className="number -ml-1 text-[150px] text-accent lg:text-[204px]">
              {number}
            </p>
            <h2 className="mt-9">
              <WholeWords text={stage.title} className="title text-[20px] sm:text-[25px]" />
            </h2>
            <p className="mt-3 text-sub">Stage {number}, where you are now. {countText(stage)}</p>
          </div>
          <div>
            <Steps stage={stage} onOpen={onOpen} reload={reload} />
          </div>
        </div>
      </Device>
    </section>
  );
}

type FoldedProps = {
  readonly label: string | null;
  readonly title: string;
  readonly finish: Finish;
  readonly summary: string;
  readonly meter?: React.ReactNode;
  readonly children: React.ReactNode;
};

/** A slim device that opens to show what is in it. */
function Folded({ label, title, finish, summary, meter, children }: FoldedProps) {
  return (
    <Device finish={finish} radius={34} pad={8} className="[--speck-strength:0]">
      <details className="group">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-x-4 rounded-[26px] px-3 py-2 sm:px-5 [&::-webkit-details-marker]:hidden">
          {label !== null && <span className="number w-10 shrink-0 text-[32px]">{label}</span>}
          <span className="mr-auto">
            <WholeWords text={title} className="title text-[15.5px]" />{" "}
            <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-sub">
              {meter}
              {summary}
            </span>
          </span>
          <span aria-hidden="true" className="transition-transform group-open:rotate-180">
            <Icon name="open" />
          </span>
        </summary>
        <div className="px-3 pt-2 pb-4 sm:px-5">{children}</div>
      </details>
    </Device>
  );
}

function Steps({ stage, onOpen, reload }: { readonly stage: Stage } & Changing) {
  return (
    <>
      {stage.note !== null && <p className="mb-4 max-w-xl text-sub">{stage.note}</p>}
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
      <ol aria-label={label}>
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
                    className={`${iconButton} aria-disabled:opacity-30`}
                  >
                    <Icon name={name} />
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
                  className={iconButton}
                >
                  <Icon name="pencil" />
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
      <div className="flex flex-wrap gap-3.5 border-t border-line pt-5">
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
    <li className="flex items-center gap-4 border-t border-line py-3 first:border-t-0 max-[359px]:gap-2.5">
      {isDone !== undefined && <Led isOn={isDone} />}
      <div className={`mr-auto ${isDone === true ? "text-sub" : ""}`}>
        <p className="leading-snug max-[359px]:text-[13px]">
          {objective.title}
          {isDone !== undefined && <span className="sr-only">{isDone ? ", done" : ", to do"}</span>}
        </p>
        {details.map((each) => (
          <p key={each} className="text-[13px] text-sub">
            {each}
          </p>
        ))}
      </div>
      {children}
    </li>
  );
}
