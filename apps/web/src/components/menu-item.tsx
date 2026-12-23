import type { MenuItemView } from "@one-thing/api/contract";
import { useId, useState } from "react";
import { kindName } from "../words.ts";
import { Button } from "./button.tsx";
import { RenameDialog } from "./rename-dialog.tsx";
import { SwapDialog } from "./swap-dialog.tsx";

type Props = {
  readonly item: MenuItemView;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  readonly reload: () => Promise<void>;
};

export function MenuItem({ item, isOpen, onToggle, reload }: Props) {
  const panel = useId();
  const [dialog, setDialog] = useState<"swap" | "rename" | null>(null);
  const close = () => {
    setDialog(null);
  };
  return (
    <li className={isOpen ? "-mx-3 rounded-md bg-panel px-3 sm:-mx-6 sm:px-6" : "border-b border-line"}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panel}
        onClick={onToggle}
        className="grid w-full grid-cols-[auto_1fr] items-baseline gap-x-5 py-[17px] text-left sm:grid-cols-[1fr_150px_90px]"
      >
        <span
          className={`col-span-2 leading-tight sm:col-span-1 ${isOpen ? "text-[25px] font-semibold" : "text-[21px]"}`}
        >
          {item.title}
        </span>
        <span className="text-muted">{kindName(item.kind)}</span>
        <span className="text-muted">{item.completed ? "Completed" : item.size === "tiny" ? "20 min" : ""}</span>
      </button>
      <div id={panel} hidden={!isOpen} className="pb-6">
        <div className="flex flex-wrap gap-3.5">
          {item.completed ? (
            <p className="text-muted">Completed this week.</p>
          ) : (
            <>
              <Button
                onClick={() => {
                  setDialog("swap");
                }}
              >
                Swap
              </Button>
              <Button
                onClick={() => {
                  setDialog("rename");
                }}
              >
                Edit
              </Button>
            </>
          )}
        </div>
      </div>
      {dialog === "swap" && <SwapDialog item={item} onClose={close} reload={reload} />}
      {dialog === "rename" && <RenameDialog item={item} onClose={close} reload={reload} />}
    </li>
  );
}
