import type { CompletedView, ObjectiveView, ThisWeekView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import type { Point } from "../motion.ts";
import { printFor, printsFor } from "@one-thing/api/prints";
import { monthName, weekRange } from "../words.ts";
import { AbletonCount } from "./ableton-count.tsx";
import { CurrentTrack } from "./current-track.tsx";
import { MenuItem } from "./menu-item.tsx";
import { ReminderOffer } from "./reminder-offer.tsx";
import { ReleaseCount } from "./release-count.tsx";
import { Resting } from "./resting.tsx";
import { useFlood } from "./use-flood.tsx";
import { useInertRoot } from "./use-inert-root.ts";
import { useNudges } from "./use-nudges.ts";
import { YearSquares } from "./year-squares.tsx";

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
  const today = useRef<HTMLLIElement>(null);

  const isWon = week.status === "won";
  const isWonNow = isWon && wonNow === week.id;
  const items = [...week.menu, ...week.onTheSide];
  const prints = printsFor(items);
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
    void land(isWonNow ? today.current : null);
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
    print: prints.get(item.id) ?? printFor(item),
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

  const year = (
    <YearSquares key="year" ref={today} year={week.year} current={week.id} hasJustWon={isWonNow} />
  );
  return (
    <main className="flex flex-1 flex-col gap-9">
      <div className="mt-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <p className="text-muted">{weekRange(week.monday, week.sunday)}</p>
          <h1 ref={heading} tabIndex={-1} className="headline mt-2 text-[clamp(50px,7.4vw,96px)] outline-none">
            {isWon ? (
              <>
                This week <span className="block">is <span className="text-ember">won.</span></span>
              </>
            ) : (
              <>
                What’s your <span className="block"><span className="text-ember">one</span> thing?</span>
              </>
            )}
          </h1>
        </div>
        <div className="grid gap-5">
          <AbletonCount ableton={week.ableton} />
          <ReleaseCount releases={week.releases} month={week.ableton.month} />
        </div>
      </div>
      {isWon && year}
      <CurrentTrack tracks={week.tracks} today={week.today} nudges={nudges} reload={reload} />
      {week.ableton.mode === "ableton_only" && week.status === "open" && (
        <p className="max-w-xl text-[19px] leading-snug font-extrabold tracking-[-0.02em]">
          Only Ableton objectives can win this week, because {monthName(week.ableton.month)} needs every week it has left.
        </p>
      )}
      <ul
        aria-label="This week’s menu"
        className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none"
      >
        {week.menu.map((item, index) => (
          <MenuItem key={item.id} isCompleted={item.completed} completion={item.completion} alsoFinishes={item.alsoFinishes} isOnMenu {...itemProps(item, index)} />
        ))}
      </ul>
      {week.onTheSide.length > 0 && (
        <section aria-labelledby="side">
          <h2 id="side" className="mb-5 text-muted">
            Setup you can still finish, though it can’t win this week
          </h2>
          <ul aria-labelledby="side" className="grid gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
            {week.onTheSide.map((item, index) => (
              <MenuItem key={item.id} isCompleted={false} completion={null} alsoFinishes={[]} isOnMenu={false} {...itemProps(item, week.menu.length + index)} />
            ))}
          </ul>
        </section>
      )}
      {departed !== null && (
        <p ref={notice} role="status" tabIndex={-1} className="outline-none">
          Completed “{departed}”.
        </p>
      )}
      <Resting rests={week.rests} today={week.today} nudges={nudges} reload={reload} />
      {/* Resting songs have a switch of their own, for the same notifications. */}
      {!isWon && week.rests.length === 0 && <ReminderOffer nudges={nudges} />}
      {!isWon && year}
      {flood}
    </main>
  );
}
