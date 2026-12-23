import type { CompletedView, ObjectiveView, ThisWeekView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { monthName, weekRange } from "../words.ts";
import { AbletonCount } from "./ableton-count.tsx";
import { MenuItem } from "./menu-item.tsx";
import { YearPads } from "./year-pads.tsx";

type Props = { readonly week: ThisWeekView; readonly reload: () => Promise<void> };

/** What was last swapped in or completed here, so the focus and the message can follow it. */
type LastAction = {
  readonly week: string;
  readonly objective: string;
  /** The title, if it was completed. */
  readonly completed: string | null;
};

export function ThisWeek({ week, reload }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [wonNow, setWonNow] = useState<string | null>(null);
  const [latest, setLatest] = useState<LastAction | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const isWon = week.status === "won";
  const isWonNow = isWon && wonNow === week.id;
  // The button that was pressed is gone after completing, so the good news takes the focus.
  useEffect(() => {
    if (isWonNow) heading.current?.focus();
  }, [isWonNow]);
  // Whatever happened in an earlier week is old news.
  const last = latest?.week === week.id ? latest : null;
  // Something completed that isn't on the menu leaves the screen, so a line in its place says what happened.
  const departed = week.menu.some((each) => each.id === last?.objective) ? null : (last?.completed ?? null);
  useEffect(() => {
    if (departed !== null) notice.current?.focus();
  }, [last, departed]);

  const itemProps = (item: ObjectiveView) => ({
    isOpen: openId === item.id,
    focusRequest: last?.objective === item.id ? last : null,
    onToggle: () => {
      setOpenId(openId === item.id ? null : item.id);
      setLatest(null);
    },
    onSwapped: (replacement: string) => {
      setOpenId(replacement);
      setLatest({ week: week.id, objective: replacement, completed: null });
    },
    onCompleted: (result: CompletedView) => {
      setOpenId(null);
      setWonNow(result.wonWeek ? result.week : null);
      setLatest(result.wonWeek ? null : { week: result.week, objective: item.id, completed: item.title });
    },
    reload,
  });

  return (
    <main className="flex flex-1 flex-col">
      <div className="mt-13 mb-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <p className="text-muted">{weekRange(week.monday, week.sunday)}</p>
          <h1 ref={heading} tabIndex={-1} className="outline-none text-[40px] leading-[1.02] font-medium tracking-[-0.02em] sm:text-[58px]">
            {isWon ? "This week is won." : "What’s your one thing?"}
          </h1>
        </div>
        <AbletonCount ableton={week.ableton} />
      </div>
      {week.ableton.mode === "ableton_only" && week.status === "open" && (
        <p className="mb-4 text-muted">
          Only Ableton objectives can win this week, because {monthName(week.ableton.month)} needs every week it has left.
        </p>
      )}
      <ul aria-label="This week’s menu" className="border-t border-line">
        {week.menu.map((item) => (
          <MenuItem key={item.id} item={item} isCompleted={item.completed} isOnMenu {...itemProps(item)} />
        ))}
      </ul>
      {week.onTheSide.length > 0 && (
        <section aria-labelledby="side" className="mt-10">
          <h2 id="side" className="mb-3 text-muted">
            Setup you can still finish, though it can’t win this week
          </h2>
          <ul aria-labelledby="side" className="border-t border-line">
            {week.onTheSide.map((item) => (
              <MenuItem key={item.id} item={item} isCompleted={false} isOnMenu={false} {...itemProps(item)} />
            ))}
          </ul>
        </section>
      )}
      {departed !== null && (
        <p ref={notice} role="status" tabIndex={-1} className="mt-4 outline-none">
          Completed “{departed}”.
        </p>
      )}
      <YearPads year={week.year} current={week.id} hasJustWon={isWonNow} />
    </main>
  );
}
