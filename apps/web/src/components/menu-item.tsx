import type { CompletedView, MenuItemView, ObjectiveView, ThisWeekView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { useIsNarrow } from "../is-narrow.ts";
import { pointOf, type Point } from "../motion.ts";
import type { Readout } from "@one-thing/api/readouts";
import { kindName, weekNumber, weekRange } from "../words.ts";
import { Button } from "./button.tsx";
import { CompletedProof } from "./completed-proof.tsx";
import { Drawing } from "./drawing.tsx";
import { EditNote } from "./edit-note.tsx";
import { Facts } from "./facts.tsx";
import { Device, Icon, Knob, Led, Pipe } from "./hardware.tsx";
import { ObjectivePage } from "./objective-page.tsx";
import { ProofForm } from "./proof-form.tsx";
import { RenameDialog } from "./rename-dialog.tsx";
import { RestOffer } from "./rest-offer.tsx";
import { ShareButton } from "./share-button.tsx";
import { SwapDialog } from "./swap-dialog.tsx";
import type { Nudges } from "./use-nudges.ts";
import { WholeWords } from "./whole-words.tsx";

type Props = {
  readonly item: ObjectiveView;
  readonly week: ThisWeekView;
  readonly nudges: Nudges;
  readonly readout: Readout;
  /** Its place in the row, from 0. */
  readonly place: number;
  readonly isCompleted: boolean;
  /** What was added when it was completed. */
  readonly completion: MenuItemView["completion"];
  /** Titles of the roadmap steps it finishes too. */
  readonly alsoFinishes: readonly string[];
  /** Only an item on the menu can be swapped. */
  readonly isOnMenu: boolean;
  /** Whether the pipe from the track leads to it, where there is room for that. */
  readonly isNext: boolean;
  readonly isOpen: boolean;
  /** Where the page grows from and shrinks back to. */
  readonly origin: Point | null;
  readonly onOpen: (from: Point) => void;
  readonly onClose: () => void;
  readonly onSwapped: (replacement: string) => void;
  readonly onCompleted: (result: CompletedView, from: Point) => Promise<void>;
  readonly reload: () => Promise<void>;
};

export function MenuItem(props: Props) {
  const { item, week, nudges, readout, place, isCompleted, completion, alsoFinishes, isOnMenu, isNext, isOpen, origin, onOpen, onClose, onSwapped, onCompleted, reload } = props;
  const card = useRef<HTMLButtonElement>(null);
  const isNarrow = useIsNarrow();
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current && !isOpen) card.current?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen]);
  const [dialog, setDialog] = useState<"swap" | "rename" | null>(null);
  const close = () => {
    setDialog(null);
  };
  const kind = kindName(item.kind);
  // Five in a row are so narrow that they leave out the knob, and have less space around the title.
  const isInFive = isOnMenu && week.menu.length > 4;
  const note = isCompleted ? "Completed" : item.size === "tiny" ? "20 min" : null;
  return (
    <li className="relative isolate flex">
      {isNext && <Pipe className="-top-[38px] left-12 -z-1 h-[39px] sm:-top-[62px] sm:left-1/2 sm:h-[63px] sm:-translate-x-1/2 sm:max-xl:hidden" />}
      <button
        ref={card}
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => {
          onOpen(pointOf(event, event.currentTarget));
        }}
        className="card flex w-full animate-settle rounded-[45px] text-left"
        style={{ animationDelay: `${place * 70}ms` }}
      >
        {isNarrow ? (
          <Device isInline className="min-w-0 flex-1" finish={readout.finish} radius={34} pad={10}>
            <span className="screen flex min-h-[92px] flex-wrap items-center gap-4.5 p-5">
              <span className={`w-[88px] flex-none ${isCompleted ? "opacity-40" : ""}`}>
                <Drawing name={readout.drawing} />
              </span>
              <span className="max-w-full flex-1 wrap-break-word">
                <WholeWords text={item.title} className="title text-[15.5px]" />{" "}
                <span className="sr-only">{kind}</span>{" "}
                {note !== null && <span className="mt-1 block text-[13px] text-sub">{note}</span>}
              </span>
              {isCompleted && <Led isOn />}
            </span>
          </Device>
        ) : (
          <Device isInline className="min-w-0 flex-1" finish={readout.finish} radius={36} pad={12} bodyClassName="flex flex-col gap-5">
            <span className={`screen block flex-1 p-6 ${isInFive ? "xl:p-4" : ""}`}>
              <span className={`block ${isCompleted ? "opacity-40" : ""}`}>
                <Drawing name={readout.drawing} />
              </span>
              <WholeWords text={item.title} className="title mt-6.5 min-h-[63px] text-[17px]" />
            </span>{" "}
            <span className="flex items-center justify-between gap-1 px-1.5 pb-1.5">
              <span className={isInFive ? "xl:hidden" : ""}>
                <Knob angle={isCompleted ? 135 : -45} size={50} />
              </span>
              <span className="label text-center text-sub">
                {kind}
                {note !== null && (
                  <>
                    {" "}
                    <span className={`block text-text ${isCompleted ? "text-[11px] tracking-normal" : ""}`}>{note}</span>
                  </>
                )}
              </span>
              <span className="well" aria-hidden="true">
                <span className="key size-[44px] !min-h-0 !p-0" data-look={isCompleted ? "main" : "plain"}>
                  <Icon name={isCompleted ? "check" : "arrow"} />
                </span>
              </span>
            </span>
          </Device>
        )}
      </button>
      <ObjectivePage
        title={item.title}
        subtitle={`Week ${weekNumber(week.id)}, ${kind}${item.size === "tiny" ? ", 20 minutes or less" : ""}`}
        readout={readout}
        isOpen={isOpen}
        origin={origin}
        onClose={onClose}
      >
        {isCompleted ? (
          <CompletedProof
            news="Completed this week."
            completion={completion ?? { note: null, proofs: [] }}
            week={weekRange(week.monday, week.sunday)}
            isOpen={isOpen}
          >
            {completion !== null && (
              <>
                <div className="flex flex-wrap gap-3">
                  {completion.canShare && (
                    <ShareButton completion={{ id: completion.id, title: item.title, share: completion.share }} reload={reload} />
                  )}
                  <EditNote completion={completion} reload={reload} />
                </div>
                {completion.rest !== null && (
                  <RestOffer completion={completion} rest={completion.rest} today={week.today} nudges={nudges} reload={reload} />
                )}
              </>
            )}
          </CompletedProof>
        ) : (
          <ProofForm
            objective={item}
            isOpen={isOpen}
            onCompleted={onCompleted}
            intro={
              <>
                <Facts objective={item} ableton={week.ableton} />
                {alsoFinishes.length > 0 && (
                  <p>Also finishes {new Intl.ListFormat("en-US").format(alsoFinishes.map((title) => `“${title}”`))} on the roadmap.</p>
                )}
              </>
            }
          >
            {isOnMenu && !isReadOnly && (
              <Button
                onClick={() => {
                  setDialog("swap");
                }}
              >
                Swap
              </Button>
            )}
            {!isReadOnly && (
              <Button
                onClick={() => {
                  setDialog("rename");
                }}
              >
                Edit
              </Button>
            )}
          </ProofForm>
        )}
      </ObjectivePage>
      {dialog === "swap" && <SwapDialog item={item} onClose={close} onSwapped={onSwapped} reload={reload} />}
      {dialog === "rename" && (
        <RenameDialog
          heading="Edit objective"
          description="Changes it for future weeks too. Anything already completed keeps its old wording."
          title={item.title}
          rename={(title) => api.rename(item.id, title)}
          onClose={close}
          reload={reload}
        />
      )}
    </li>
  );
}
