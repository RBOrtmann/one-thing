import type { ObjectiveView, ThisWeekView } from "@one-thing/api/contract";
import { useEffect, useRef, useState } from "react";
import { monthName, weekRange } from "../words.ts";
import { AbletonCount } from "./ableton-count.tsx";
import { MenuItem } from "./menu-item.tsx";
import { YearPads } from "./year-pads.tsx";

type Props = { readonly week: ThisWeekView; readonly reload: () => Promise<void> };

export function ThisWeek({ week, reload }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [focused, setFocused] = useState<{ readonly id: string } | null>(null);
  const [finished, setFinished] = useState<ObjectiveView | null>(null);
  const [hasJustWon, setHasJustWon] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const isWon = week.status === "won";
  // The button that was pressed is gone after completing, so the good news takes the focus.
  useEffect(() => {
    if (hasJustWon && isWon) heading.current?.focus();
  }, [hasJustWon, isWon]);
  // Something finished that isn't on the menu leaves the screen, so a line in its place says what happened.
  const hasLeft = finished !== null && !week.menu.some((each) => each.id === finished.id);
  useEffect(() => {
    if (hasLeft) notice.current?.focus();
  }, [finished, hasLeft]);

  const itemProps = (item: ObjectiveView) => ({
    isOpen: openId === item.id,
    focusRequest: focused?.id === item.id ? focused : null,
    onToggle: () => {
      setOpenId(openId === item.id ? null : item.id);
      setFocused(null);
      setFinished(null);
    },
    onSwapped: (replacement: string) => {
      setOpenId(replacement);
      setFocused({ id: replacement });
    },
    onCompleted: (wonWeek: boolean) => {
      setOpenId(null);
      setHasJustWon(wonWeek);
      setFocused(wonWeek ? null : { id: item.id });
      setFinished(wonWeek ? null : item);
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
      {hasLeft && (
        <p ref={notice} role="status" tabIndex={-1} className="mt-4 outline-none">
          Completed “{finished.title}”.
        </p>
      )}
      <YearPads year={week.year} current={week.id} hasJustWon={hasJustWon && isWon} />
    </main>
  );
}
