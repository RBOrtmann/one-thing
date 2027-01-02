import type { RestView } from "@one-thing/api/contract";
import { readoutFor } from "@one-thing/api/readouts";
import { useCallback, useEffect, useRef, useState } from "react";
import { pointOf, type Point } from "../motion.ts";
import { songInAddress } from "../song-address.ts";
import { agoText, dayName } from "../words.ts";
import { Button } from "./button.tsx";
import { Drawing } from "./drawing.tsx";
import { Device, Meter } from "./hardware.tsx";
import { NudgeSwitch } from "./nudge-switch.tsx";
import { ObjectivePage } from "./objective-page.tsx";
import { Plate } from "./plate.tsx";
import { RestedSong } from "./rested-song.tsx";
import { useInertRoot } from "./use-inert-root.ts";
import type { Nudges } from "./use-nudges.ts";
import { WholeWords } from "./whole-words.tsx";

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
    <section aria-labelledby="resting" className="grid grid-cols-1 gap-5">
      <h2 id="resting" className="sr-only">
        Resting
      </h2>
      {news !== null && (
        <Plate>
          <p ref={notice} role="status" tabIndex={-1} className="outline-none">
            {news}
          </p>
        </Plate>
      )}
      {rests.length > 0 && (
        <ul aria-labelledby="resting" className="grid grid-cols-1 gap-5">
          {rests.map((rest) => (
            <Row
              key={rest.id}
              rest={rest}
              today={today}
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
  readonly isOpen: boolean;
  readonly origin: Point | null;
  readonly onOpen: (from: Point) => void;
  readonly onClose: () => void;
  /** After it was picked up or let go. */
  readonly onEnded: (news: string) => Promise<void>;
};

function Row({ rest, today, isOpen, origin, nudges, onOpen, onClose, onEnded, reload }: RowProps) {
  const readout = readoutFor(rest.objective);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (wasOpen.current && !isOpen) button.current?.focus({ preventScroll: true });
    wasOpen.current = isOpen;
  }, [isOpen]);
  const setDown = `You set this down ${agoText(rest.setDownOn, today)}`;
  return (
    <li>
      <Device finish={readout.finish} radius={34} pad={12} bodyClassName="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="screen w-[130px] flex-none p-4.5">
          <div className={rest.isReady ? "" : "opacity-40"}>
            <Drawing name={readout.drawing} />
          </div>
        </div>
        <div className="max-w-full flex-1 basis-[130px] wrap-break-word">
          <h3>
            <WholeWords text={rest.title} className="title text-[17px]" />
          </h3>
          <p className="mt-1.5 text-sub">{rest.isReady ? `Your ears are fresh. ${setDown}.` : `Resting. Back ${dayName(rest.backOn)}`}</p>
        </div>
        <p>
          <span className="sr-only">
            {rest.rested} of {rest.days} days
          </span>
          <Meter done={rest.rested} total={rest.days} />
        </p>
        <Button
          ref={button}
          look={rest.isReady ? "main" : "plain"}
          aria-haspopup="dialog"
          aria-label={`${rest.isReady ? "Have a listen to" : "Open"} ${rest.title}`}
          className="max-sm:ml-auto"
          onClick={(event) => {
            onOpen(pointOf(event, event.currentTarget));
          }}
        >
          {rest.isReady ? "Have a listen" : "Open"}
        </Button>
      </Device>
      <ObjectivePage title={rest.title} subtitle={setDown} readout={readout} isOpen={isOpen} origin={origin} onClose={onClose}>
        <RestedSong rest={rest} today={today} isOpen={isOpen} nudges={nudges} onEnded={onEnded} reload={reload} />
      </ObjectivePage>
    </li>
  );
}
