import type { ThisWeekView } from "@one-thing/api/contract";
import { weekNumber } from "../words.ts";

type Props = { readonly year: ThisWeekView["year"]; readonly current: string };
type Status = ThisWeekView["year"]["weeks"][number]["status"];

/** The year on one line, lit where a week was won. */
export function YearMarks({ year, current }: Props) {
  return (
    <section aria-label={`${year.year}, one mark per week`}>
      <ol className="flex">
        {year.weeks.map(({ id, status }) => {
          const isCurrent = id === current;
          const text = `Week ${weekNumber(id)}, ${statusText(status, isCurrent)}`;
          return (
            <li key={id} title={text} aria-current={isCurrent ? "date" : undefined} data-won={status === "won"} className="week">
              <span className="sr-only">{text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function statusText(status: Status, isCurrent: boolean): string {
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
