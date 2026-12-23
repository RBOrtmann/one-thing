import type { ThisWeekView } from "@one-thing/api/contract";
import type { Ref } from "react";
import { weekNumber } from "../words.ts";

type Props = {
  readonly year: ThisWeekView["year"];
  readonly current: string;
  readonly hasJustWon: boolean;
  /** This week's square. */
  readonly ref: Ref<HTMLLIElement>;
};
type Square = ThisWeekView["year"]["weeks"][number];

export function YearSquares({ year, current, hasJustWon, ref }: Props) {
  return (
    <section aria-labelledby="year">
      <h2 id="year" className="text-muted">
        {year.year}, one square per week
      </h2>
      <ol className="mt-3 grid grid-cols-[repeat(13,1fr)] gap-1.5 sm:grid-cols-[repeat(26,1fr)]">
        {year.weeks.map((square) => {
          const isCurrent = square.id === current;
          const text = `Week ${weekNumber(square.id)}, ${squareText(square.status, isCurrent)}`;
          return (
            <li
              key={square.id}
              ref={isCurrent ? ref : undefined}
              title={text}
              aria-current={isCurrent ? "date" : undefined}
              className={`square h-[26px] ${square.status === "won" ? "bg-flame" : "bg-off"} ${
                isCurrent ? "border-3 border-ink" : ""
              } ${isCurrent && hasJustWon ? "animate-light" : ""}`}
            >
              <span className="sr-only">{text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function squareText(status: Square["status"], isCurrent: boolean): string {
  switch (status) {
    case "open":
      return "this week, still open";
    case "won":
      return isCurrent ? "this week, won" : "won";
    case "missed":
      return "missed";
    case null:
      return "no record";
  }
}
