import type { CompletedView, ObjectiveView, ThisWeekView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import type { Point } from "../motion.ts";
import { readoutFor, readoutsFor } from "@one-thing/api/readouts";
import { useIsNarrow } from "../is-narrow.ts";
import { monthName, weekNumber, weekRange } from "../words.ts";
import { CurrentTrack } from "./current-track.tsx";
import { TrackDialogs } from "./track-dialogs.tsx";
import type { TrackChange } from "./track-menu.tsx";
import { Device, Rails } from "./hardware.tsx";
import { MenuItem } from "./menu-item.tsx";
import { Plate } from "./plate.tsx";
import { ReminderOffer } from "./reminder-offer.tsx";
import { ReleaseCount } from "./release-count.tsx";
import { Resting } from "./resting.tsx";
import { useFlood } from "./use-flood.tsx";
import { useInertRoot } from "./use-inert-root.ts";
import { useNudges } from "./use-nudges.ts";
import { YearMarks } from "./year-marks.tsx";

type Props = { readonly week: ThisWeekView; readonly reload: () => Promise<void> };

/** The objective that is open, and the one it was swapped for until the new menu arrives. */
type Open = { readonly id: string; readonly replaces: string | null };

/** What was last completed here without winning the week, so a message can say so. */
type LastCompleted = { readonly week: string; readonly objective: string; readonly title: string };

export function ThisWeek({ week, reload }: Props) {
  const [open, setOpen] = useState<Open | null>(null);
  const [origin, setOrigin] = useState<Point | null>(null);
  const [wonNow, setWonNow] = useState<string | null>(null);
  const [latest, setLatest] = useState<LastCompleted | null>(null);
  const { element: flood, cover, land } = useFlood();
  const heading = useRef<HTMLHeadingElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const isNarrow = useIsNarrow();
  const [trackChange, setTrackChange] = useState<TrackChange | null>(null);

  const isWon = week.status === "won";
  const isWonNow = isWon && wonNow === week.id;
  const items = [...week.menu, ...week.onTheSide];
  const readouts = readoutsFor(items);
  const track = week.tracks.find((each) => each.isCurrent);
  // Without a track this finds nothing, because then an objective's track is null, not undefined.
  const next = week.menu.find((each) => each.track === track?.id && !each.completed) ?? null;
  // The track's step comes first on a phone. On a Mac it is the first one right of the middle, where the track is above it.
  const nextPlace = isNarrow ? 0 : Math.ceil(week.menu.length / 2);
  const menu = next === null ? week.menu : week.menu.filter((each) => each !== next).toSpliced(nextPlace, 0, next);
  const openId = items.find((each) => each.id === open?.id)?.id ?? items.find((each) => each.id === open?.replaces)?.id ?? null;
  const nudges = useNudges();
  useInertRoot(openId !== null);

  // The button that was pressed is gone after completing, so the good news takes the focus.
  useEffect(() => {
    if (!isWonNow) return;
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [isWonNow]);
  // The menu that arrives after a win is what the orange uncovers, whichever week it is for.
  useEffect(() => {
    void land(isWonNow ? screen.current : null);
  }, [week, isWonNow, land]);

  // Whatever happened in an earlier week is old news.
  const last = latest?.week === week.id ? latest : null;
  // Something completed that isn't on the menu leaves the screen, so a line in its place says what happened.
  const departed = week.menu.some((each) => each.id === last?.objective) ? null : (last?.title ?? null);
  useEffect(() => {
    if (departed !== null) notice.current?.focus();
  }, [last, departed]);

  const itemProps = (item: ObjectiveView, place: number) => ({
    item,
    week,
    nudges,
    place,
    readout: readouts.get(item.id) ?? readoutFor(item),
    isNext: item.id === next?.id && (isNarrow || menu.length > 1),
    isOpen: openId === item.id,
    origin,
    onOpen: (from: Point) => {
      setOrigin(from);
      setOpen({ id: item.id, replaces: null });
      setLatest(null);
    },
    onClose: () => {
      setOpen(null);
    },
    onSwapped: (replacement: string) => {
      setOrigin(null);
      setOpen({ id: replacement, replaces: item.id });
      setLatest(null);
    },
    onCompleted: async (result: CompletedView, from: Point) => {
      if (result.wonWeek) {
        await cover(from);
        setOrigin(null);
      }
      setOpen(null);
      setWonNow(result.wonWeek ? result.week : null);
      setLatest(result.wonWeek ? null : { week: result.week, objective: item.id, title: item.title });
      await reload();
    },
    reload,
  });

  const { ableton } = week;
  const month = monthName(ableton.month);
  const currentTrack = <CurrentTrack tracks={week.tracks} ableton={ableton} isNarrow={isNarrow} onChange={setTrackChange} />;
  return (
    <main className="relative isolate flex flex-1 flex-col gap-9 sm:gap-15">
      {isNarrow && <Rails />}
      <div className="grid grid-cols-1 gap-10 xl:grid-cols-2">
        <Device finish="case" radius={isNarrow ? 38 : 44} pad={isNarrow ? 18 : 24} bolts={isNarrow ? 15 : 17} bodyClassName="flex flex-col">
          <div
            ref={screen}
            data-lit={isWon}
            className={`screen flex flex-1 flex-col justify-between gap-7 px-5.5 py-7 sm:min-h-[340px] sm:p-8 ${isWonNow ? "animate-light" : ""}`}
          >
            <div className="flex flex-1 flex-wrap items-center gap-x-10 gap-y-6">
              <p className="number -ml-1 text-[168px] text-accent sm:text-[clamp(150px,15vw,204px)]">
                <span className="sr-only">Week </span>
                {weekNumber(week.id)}
              </p>
              <div className="min-w-[150px] flex-1 basis-[150px]">
                <p className="text-sub">{weekRange(week.monday, week.sunday)}</p>
                <h1 ref={heading} tabIndex={-1} className="title mt-2 text-[20px] outline-none sm:text-[23px]">
                  {isWon ? "This week is won." : "What’s your one thing?"}
                </h1>
                {ableton.mode === "ableton_only" && week.status === "open" && (
                  <p className="mt-3">Only Ableton objectives can win this week, because {month} needs every week it has left.</p>
                )}
                {ableton.mode === "short" && <p className="mt-3">{month} will end short. Anything can win this week.</p>}
              </div>
            </div>
            <YearMarks year={week.year} current={week.id} />
          </div>
          {isNarrow && currentTrack}
        </Device>
        {!isNarrow && currentTrack}
      </div>
      <div className="relative isolate">
        {!isNarrow && (
          <>
            <span aria-hidden="true" className="rail -right-40 -left-40 top-[92px] -z-1 h-[13px] max-xl:hidden" data-lies="true" />
            <span aria-hidden="true" className="rail -right-40 bottom-[92px] -left-40 -z-1 h-[13px] max-xl:hidden" data-lies="true" />
          </>
        )}
        <ul aria-label="This week’s menu" className="grid grid-cols-1 gap-9 sm:grid-cols-2 sm:gap-7.5 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
          {menu.map((item, index) => (
            <MenuItem key={item.id} isCompleted={item.completed} completion={item.completion} alsoFinishes={item.alsoFinishes} isOnMenu {...itemProps(item, index)} />
          ))}
        </ul>
      </div>
      {week.onTheSide.length > 0 && (
        <section aria-labelledby="side">
          <Plate>
            <h2 id="side">Setup you can still finish, though it can’t win this week</h2>
          </Plate>
          <ul aria-labelledby="side" className="mt-7.5 grid grid-cols-1 gap-7.5 sm:grid-cols-2 xl:grid-cols-4">
            {week.onTheSide.map((item, index) => (
              <MenuItem key={item.id} isCompleted={false} completion={null} alsoFinishes={[]} isOnMenu={false} {...itemProps(item, week.menu.length + index)} />
            ))}
          </ul>
        </section>
      )}
      <ReleaseCount releases={week.releases} month={ableton.month} />
      {departed !== null && (
        <Plate>
          <p ref={notice} role="status" tabIndex={-1} className="outline-none">
            Completed “{departed}”.
          </p>
        </Plate>
      )}
      <Resting rests={week.rests} today={week.today} nudges={nudges} reload={reload} />
      {/* Resting songs have a switch of their own, for the same notifications. */}
      {!isWon && week.rests.length === 0 && <ReminderOffer nudges={nudges} />}
      <TrackDialogs
        change={trackChange}
        tracks={week.tracks}
        today={week.today}
        nudges={nudges}
        onClose={() => {
          setTrackChange(null);
        }}
        reload={reload}
      />
      {flood}
    </main>
  );
}
