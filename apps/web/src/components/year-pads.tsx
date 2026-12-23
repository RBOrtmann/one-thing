import type { ThisWeekView } from "@one-thing/api/contract";

type Props = { readonly year: ThisWeekView["year"]; readonly current: string; readonly hasJustWon: boolean };
type Pad = ThisWeekView["year"]["weeks"][number];

export function YearPads({ year, current, hasJustWon }: Props) {
  return (
    <section aria-labelledby="year" className="mt-auto pt-13">
      <h2 id="year" className="text-muted">
        {year.year}, one pad per week
      </h2>
      <ol className="mt-3 grid grid-cols-[repeat(13,1fr)] gap-[7px] sm:grid-cols-[repeat(26,1fr)]">
        {year.weeks.map((pad, index) => {
          const isCurrent = pad.id === current;
          const text = `Week ${index + 1}, ${padText(pad.status, isCurrent)}`;
          return (
            <li
              key={pad.id}
              title={text}
              aria-current={isCurrent ? "date" : undefined}
              className={`h-[26px] rounded ${pad.status === "won" ? "bg-lamp" : "bg-off"} ${
                isCurrent ? "outline-2 outline-offset-2 outline-ink" : ""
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

function padText(status: Pad["status"], isCurrent: boolean): string {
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
