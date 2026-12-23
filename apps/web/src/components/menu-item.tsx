import type { CompletedView, ObjectiveView } from "@one-thing/api/contract";
import { useEffect, useId, useRef, useState } from "react";
import { kindName } from "../words.ts";
import { Button } from "./button.tsx";
import { ProofForm } from "./proof-form.tsx";
import { RenameDialog } from "./rename-dialog.tsx";
import { SwapDialog } from "./swap-dialog.tsx";

type Props = {
  readonly item: ObjectiveView;
  readonly isCompleted: boolean;
  /** Only an item on the menu can be swapped. */
  readonly isOnMenu: boolean;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  /** A new object after a swap or a completion, because the button that had the focus is gone. */
  readonly focusRequest: object | null;
  readonly onSwapped: (replacement: string) => void;
  readonly onCompleted: (result: CompletedView) => void;
  readonly reload: () => Promise<void>;
};

export function MenuItem(props: Props) {
  const { item, isCompleted, isOnMenu, isOpen, focusRequest, onToggle, onSwapped, onCompleted, reload } = props;
  const panel = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusRequest !== null) toggle.current?.focus();
  }, [focusRequest]);
  const [dialog, setDialog] = useState<"swap" | "rename" | null>(null);
  const close = () => {
    setDialog(null);
  };
  return (
    <li className={isOpen ? "-mx-3 rounded-md bg-panel px-3 sm:-mx-6 sm:px-6" : "border-b border-line"}>
      <button
        ref={toggle}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panel}
        onClick={onToggle}
        className="grid w-full grid-cols-[auto_1fr] items-baseline gap-x-5 py-[17px] text-left sm:grid-cols-[1fr_150px_90px]"
      >
        <span
          className={`col-span-2 min-w-0 leading-tight sm:col-span-1 ${isOpen ? "text-[25px] font-semibold" : "text-[21px]"}`}
        >
          {item.title}
        </span>
        <span className="text-muted">{kindName(item.kind)}</span>
        <span className="text-muted">{isCompleted ? "Completed" : item.size === "tiny" ? "20 min" : ""}</span>
      </button>
      <div id={panel} hidden={!isOpen} className="pb-6">
        {isCompleted ? (
          <p className="text-muted">Completed this week.</p>
        ) : (
          <ProofForm objective={item} onCompleted={onCompleted} reload={reload}>
            {isOnMenu && (
              <Button
                onClick={() => {
                  setDialog("swap");
                }}
              >
                Swap
              </Button>
            )}
            <Button
              onClick={() => {
                setDialog("rename");
              }}
            >
              Edit
            </Button>
          </ProofForm>
        )}
      </div>
      {dialog === "swap" && <SwapDialog item={item} onClose={close} onSwapped={onSwapped} reload={reload} />}
      {dialog === "rename" && <RenameDialog item={item} onClose={close} reload={reload} />}
    </li>
  );
}
