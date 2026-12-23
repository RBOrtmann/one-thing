import type { ThisWeekView } from "@one-thing/api/contract";
import { useState } from "react";
import { monthName, weekRange } from "../words.ts";
import { AbletonCount } from "./ableton-count.tsx";
import { MenuItem } from "./menu-item.tsx";
import { YearPads } from "./year-pads.tsx";

type Props = { readonly week: ThisWeekView; readonly reload: () => Promise<void> };

export function ThisWeek({ week, reload }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [swappedIn, setSwappedIn] = useState<string | null>(null);
  return (
    <main className="flex flex-1 flex-col">
      <div className="mt-13 mb-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <p className="text-muted">{weekRange(week.monday, week.sunday)}</p>
          <h1 className="text-[40px] leading-[1.02] font-medium tracking-[-0.02em] sm:text-[58px]">
            {week.status === "won" ? "This week is won." : "What’s your one thing?"}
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
          <MenuItem
            key={item.id}
            item={item}
            isOpen={openId === item.id}
            onToggle={() => {
              setOpenId(openId === item.id ? null : item.id);
            }}
            isSwappedIn={swappedIn === item.id}
            onSwapped={(id) => {
              setOpenId(id);
              setSwappedIn(id);
            }}
            reload={reload}
          />
        ))}
      </ul>
      <YearPads year={week.year} current={week.id} />
    </main>
  );
}
