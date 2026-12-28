import type { MenuItemView, RestOptionView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { api } from "../api.ts";
import { dayName } from "../words.ts";
import { Button } from "./button.tsx";
import { RestDialog } from "./rest-dialog.tsx";
import type { Nudges } from "./use-nudges.ts";

type Props = {
  readonly completion: NonNullable<MenuItemView["completion"]>;
  readonly rest: RestOptionView;
  readonly today: string;
  readonly nudges: Nudges;
  readonly reload: () => Promise<void>;
};

const titleLimit = 80;

/** Under what was just finished: set it down for a while, or when it is back. */
export function RestOffer({ completion, rest, today, nudges, reload }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const news = useRef<HTMLParagraphElement>(null);
  const isResting = rest.type === "resting";
  const wasResting = useRef(isResting);
  // The button that was pressed is gone by then, so what replaced it takes the focus.
  useEffect(() => {
    if (isResting && !wasResting.current) news.current?.focus();
    wasResting.current = isResting;
  }, [isResting]);

  const sound = completion.proofs.find((each) => each.type === "audio")?.name ?? "";
  return (
    <div className="mt-7 border-t-2 border-ink pt-4.5">
      {rest.type === "resting" ? (
        <p ref={news} role="status" tabIndex={-1} className="text-[19px] font-extrabold tracking-[-0.025em] outline-none">
          {rest.backOn > today ? `Resting. Back ${dayName(rest.backOn)}.` : "Rested. Find it under Resting."}
        </p>
      ) : (
        <>
          <p className="text-[19px] font-extrabold tracking-[-0.025em]">Need a break from it?</p>
          <p>Set {rest.track === null ? "it" : `“${rest.track}”`} down and come back with fresh ears.</p>
          <Button
            className="mt-3.5"
            onClick={() => {
              setIsOpen(true);
            }}
          >
            Let it rest
          </Button>
        </>
      )}
      {isOpen && (
        <RestDialog
          heading="Let it rest"
          name={rest.type === "can_rest" && rest.track === null ? sound.replace(/\.[^.]+$/, "").slice(0, titleLimit) : null}
          today={today}
          nudges={nudges}
          save={({ title, weeks, note }) => api.letItRest({ song: { type: "completion", completion: completion.id, title }, weeks, note })}
          onClose={() => {
            setIsOpen(false);
          }}
          reload={reload}
        />
      )}
    </div>
  );
}
