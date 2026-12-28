import type { RestView } from "@one-thing/api/contract";
import { printFor } from "@one-thing/api/prints";
import { useCallback, useEffect, useRef, useState } from "react";
import { pointOf, type Point } from "../motion.ts";
import { songInAddress } from "../song-address.ts";
import { agoText, dayName } from "../words.ts";
import { Button } from "./button.tsx";
import { Drawing, groundLook } from "./drawing.tsx";
import { NudgeSwitch } from "./nudge-switch.tsx";
import { ObjectivePage } from "./objective-page.tsx";
import { RestedSong } from "./rested-song.tsx";
import { useInertRoot } from "./use-inert-root.ts";
import type { Nudges } from "./use-nudges.ts";

type Props = {
  readonly rests: readonly RestView[];
  readonly today: string;
  readonly nudges: Nudges;
  readonly reload: () => Promise<void>;
};

/** Songs that were set down, and the page that each one opens. */
export function Resting({ rests, today, nudges, reload }: Props) {
  // A nudge opens its song.
  const [openId, setOpenId] = useState(songInAddress);
  const [origin, setOrigin] = useState<Point | null>(null);
  const [news, setNews] = useState<string | null>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const close = useCallback(() => {
    setOpenId(null);
  }, []);
  useInertRoot(rests.some((each) => each.id === openId));
  // Otherwise, reloading the page would open the song again.
  useEffect(() => {
    if (songInAddress() !== null) window.history.replaceState(null, "", window.location.pathname);
  }, []);
  // What was pressed is gone, so what happened takes the focus.
  useEffect(() => {
    if (news !== null) notice.current?.focus();
  }, [news]);

  if (rests.length === 0 && news === null) return null;
  return (
    <section aria-labelledby="resting">
      <h2 id="resting" className="mb-3 text-muted">
        Resting
      </h2>
      {news !== null && (
        <p ref={notice} role="status" tabIndex={-1} className="mb-3 outline-none">
          {news}
        </p>
      )}
      {rests.length > 0 && (
        <ul aria-labelledby="resting" className="border-b-2 border-ink">
          {rests.map((rest, index) => (
            <Row
              key={rest.id}
              rest={rest}
              today={today}
              turn={index % 2 === 0 ? "-rotate-3" : "rotate-2"}
              isOpen={rest.id === openId}
              origin={origin}
              nudges={nudges}
              onOpen={(from) => {
                setOrigin(from);
                setOpenId(rest.id);
                setNews(null);
              }}
              onClose={close}
              onEnded={async (text) => {
                await reload();
                setOpenId(null);
                setNews(text);
              }}
              reload={reload}
            />
          ))}
        </ul>
      )}
      {rests.length > 0 && <NudgeSwitch nudges={nudges} />}
    </section>
  );
}

type RowProps = Omit<Props, "rests"> & {
  readonly rest: RestView;
  readonly turn: string;
  readonly isOpen: boolean;
  readonly origin: Point | null;
  readonly onOpen: (from: Point) => void;
  readonly onClose: () => void;
  /** After it was picked up or let go. */
  readonly onEnded: (news: string) => Promise<void>;
};

function Row({ rest, today, turn, isOpen, origin, nudges, onOpen, onClose, onEnded, reload }: RowProps) {
  const print = printFor(rest.objective);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current && !isOpen) button.current?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen]);
  const setDown = `You set this down ${agoText(rest.setDownOn, today)}`;
  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-t-2 border-ink py-4 sm:grid-cols-[64px_minmax(0,1fr)_auto] sm:gap-x-5">
      <span className={`block ${turn} ${rest.isReady ? groundLook[print.ground] : "bg-off"}`}>
        <span className={`block ${rest.isReady ? "" : "opacity-45"}`}>
          <Drawing name={print.drawing} />
        </span>
      </span>
      <div>
        <h3 className="text-[21px] leading-[1.15] font-extrabold tracking-[-0.03em]">{rest.title}</h3>
        <p className={rest.isReady ? "" : "text-muted"}>
          {rest.isReady ? `Your ears are fresh. ${setDown}.` : `Back ${dayName(rest.backOn)}`}
        </p>
        <p className="mt-2 flex flex-wrap gap-1.25">
          <span className="sr-only">
            {rest.rested} of {rest.days} days
          </span>
          {Array.from({ length: rest.days }, (_, day) => (
            <span key={day} aria-hidden="true" data-passed={day < rest.rested} className="day lamp size-3.25" />
          ))}
        </p>
      </div>
      <Button
        ref={button}
        look={rest.isReady ? "main" : "plain"}
        aria-haspopup="dialog"
        aria-label={`${rest.isReady ? "Have a listen to" : "Open"} ${rest.title}`}
        className="max-sm:col-start-2 max-sm:justify-self-start"
        onClick={(event) => {
          onOpen(pointOf(event, event.currentTarget));
        }}
      >
        {rest.isReady ? "Have a listen" : "Open"}
      </Button>
      <ObjectivePage title={rest.title} subtitle={setDown} week={null} print={print} isOpen={isOpen} origin={origin} onClose={onClose}>
        <RestedSong rest={rest} today={today} isOpen={isOpen} nudges={nudges} onEnded={onEnded} reload={reload} />
      </ObjectivePage>
    </li>
  );
}
