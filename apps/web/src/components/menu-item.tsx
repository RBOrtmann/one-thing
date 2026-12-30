import type { CompletedView, MenuItemView, ObjectiveView, ThisWeekView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { pointOf, type Point } from "../motion.ts";
import type { Print } from "@one-thing/api/prints";
import { kindName, weekNumber, weekRange } from "../words.ts";
import { Button } from "./button.tsx";
import { CompletedProof } from "./completed-proof.tsx";
import { Drawing, groundLook } from "./drawing.tsx";
import { EditNote } from "./edit-note.tsx";
import { Facts } from "./facts.tsx";
import { ObjectivePage } from "./objective-page.tsx";
import { ProofForm } from "./proof-form.tsx";
import { RenameDialog } from "./rename-dialog.tsx";
import { RestOffer } from "./rest-offer.tsx";
import { Seal } from "./seal.tsx";
import { ShareButton } from "./share-button.tsx";
import { SwapDialog } from "./swap-dialog.tsx";
import type { Nudges } from "./use-nudges.ts";
import { useTilt } from "./use-tilt.ts";

type Props = {
  readonly item: ObjectiveView;
  readonly week: ThisWeekView;
  readonly nudges: Nudges;
  readonly print: Print;
  /** Its place in the row, from 0. */
  readonly place: number;
  readonly isCompleted: boolean;
  /** What was added when it was completed. */
  readonly completion: MenuItemView["completion"];
  /** Titles of the roadmap steps it finishes too. */
  readonly alsoFinishes: readonly string[];
  /** Only an item on the menu can be swapped. */
  readonly isOnMenu: boolean;
  readonly isOpen: boolean;
  /** Where the page grows from and shrinks back to. */
  readonly origin: Point | null;
  readonly onOpen: (from: Point) => void;
  readonly onClose: () => void;
  readonly onSwapped: (replacement: string) => void;
  readonly onCompleted: (result: CompletedView, from: Point) => Promise<void>;
  readonly reload: () => Promise<void>;
};

const turns = ["-3.5deg", "-1.2deg", "1.5deg", "3.5deg"];
const drops = ["12px", "0px", "2px", "14px"];

export function MenuItem(props: Props) {
  const { item, week, nudges, print, place, isCompleted, completion, alsoFinishes, isOnMenu, isOpen, origin, onOpen, onClose, onSwapped, onCompleted, reload } = props;
  const card = useRef<HTMLButtonElement>(null);
  const { print: hanging, ...tilt } = useTilt();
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
  return (
    <li className="mx-auto w-[260px] sm:w-full">
      <button
        ref={card}
        type="button"
        aria-haspopup="dialog"
        onClick={(event) => {
          onOpen(pointOf(event, hanging.current ?? event.currentTarget));
        }}
        {...tilt}
        className="block w-full animate-deal text-left"
        style={{
          animationDelay: `${place * 90}ms`,
          "--turn": turns[place % turns.length],
          "--drop": drops[place % drops.length],
        }}
      >
        <span ref={hanging} className={`print relative block ${isCompleted ? "bg-off" : groundLook[print.ground]}`}>
          <span className={`block ${isCompleted ? "opacity-40" : ""}`}>
            <Drawing name={print.drawing} />
          </span>
          {isCompleted && <Seal />}
        </span>
        <span className="grid gap-2.5 px-1 pt-6">
          <span className="text-[19px] leading-[1.14] font-extrabold tracking-[-0.025em] text-balance">{item.title}</span>
          <span className="flex flex-wrap gap-1.5 text-[14px] font-semibold">
            <span className={`rounded-full px-[11px] py-0.5 ${groundLook[print.ground]}`}>{kind}</span>
            {isCompleted ? (
              <span className="rounded-full bg-flame px-[11px] py-0.5">Completed</span>
            ) : (
              item.size === "tiny" && <span className="rounded-full px-[11px] py-0.5 inset-ring-[1.5px] inset-ring-ink">20 min</span>
            )}
          </span>
        </span>
      </button>
      <ObjectivePage
        title={item.title}
        subtitle={`Week ${weekNumber(week.id)}, ${kind}${item.size === "tiny" ? ", 20 minutes or less" : ""}`}
        week={weekNumber(week.id)}
        print={print}
        isOpen={isOpen}
        origin={origin}
        onClose={onClose}
      >
        {isCompleted ? (
          <>
            <p className="mt-6 text-[19px] font-extrabold">Completed this week.</p>
            {completion !== null && (
              <CompletedProof completion={completion} week={weekRange(week.monday, week.sunday)} isOpen={isOpen}>
                <div className="mt-4 flex flex-wrap gap-3">
                  {completion.canShare && (
                    <ShareButton completion={{ id: completion.id, title: item.title, share: completion.share }} reload={reload} />
                  )}
                  <EditNote completion={completion} reload={reload} />
                </div>
                {completion.rest !== null && (
                  <RestOffer completion={completion} rest={completion.rest} today={week.today} nudges={nudges} reload={reload} />
                )}
              </CompletedProof>
            )}
          </>
        ) : (
          <>
            <Facts objective={item} ableton={week.ableton} />
            {alsoFinishes.length > 0 && (
              <p className="mt-5">
                Also finishes {new Intl.ListFormat("en-US").format(alsoFinishes.map((title) => `“${title}”`))} on the roadmap.
              </p>
            )}
            <ProofForm objective={item} isOpen={isOpen} onCompleted={onCompleted}>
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
          </>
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
