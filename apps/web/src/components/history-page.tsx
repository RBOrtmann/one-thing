import type { CompletionView, HistoryView } from "@one-thing/api/contract";
import { useCallback, useEffect, useState } from "react";
import { api, type Answer } from "../api.ts";
import { kindName, weekRange } from "../words.ts";
import { LoadFailed } from "./load-failed.tsx";
import { PlayerBar } from "./player-bar.tsx";
import { ProofList } from "./proof.tsx";
import { usePlayer, type Player } from "./use-player.ts";

export function HistoryPage() {
  const [answer, setAnswer] = useState<Answer<HistoryView> | null>(null);
  const player = usePlayer();
  const load = useCallback(async () => {
    setAnswer(await api.history());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={load} />;
  const { weeks } = answer.value;
  return (
    <main className={`mt-8 max-w-2xl sm:mt-13 ${player.current === null ? "" : "pb-24"}`}>
      <h1 className="mb-2 text-[34px] leading-tight font-medium tracking-[-0.02em] sm:text-[58px]">History</h1>
      {weeks.length === 0 ? (
        <p className="text-muted">Complete an objective, and it shows up here with its proof.</p>
      ) : (
        <ol aria-label="Weeks">
          {weeks.map((week) => (
            <Week key={week.id} week={week} latestYear={yearOf(weeks[0] ?? week)} player={player} />
          ))}
        </ol>
      )}
      <PlayerBar player={player} />
    </main>
  );
}

type WeekView = HistoryView["weeks"][number];

/** The year a week ends in, because that is the date the year is written after. */
const yearOf = (week: WeekView): string => week.sunday.slice(0, 4);

type WeekProps = { readonly week: WeekView; readonly latestYear: string; readonly player: Player };

function Week({ week, latestYear, player }: WeekProps) {
  const year = yearOf(week);
  const range = weekRange(week.monday, week.sunday) + (year === latestYear ? "" : `, ${year}`);
  return (
    <li className="border-b border-line py-4">
      <h2 className="text-[15px] text-muted">
        {range}
        {week.completions.length > 0 && statusNote(week.status)}
      </h2>
      {week.completions.length === 0 ? (
        <p className="mt-1 text-xl text-muted">Nothing this week</p>
      ) : (
        <div className="grid gap-5">
          {week.completions.map((completion) => (
            <Completion key={completion.id} completion={completion} week={range} player={player} />
          ))}
        </div>
      )}
    </li>
  );
}

/** Added to the dates only when the completions don't speak for themselves. */
function statusNote(status: WeekView["status"]): string {
  switch (status) {
    case "won":
      return "";
    case "open":
      return ", not won yet";
    case "missed":
      return ", not won";
  }
}

type CompletionProps = { readonly completion: CompletionView; readonly week: string; readonly player: Player };

function Completion({ completion, week, player }: CompletionProps) {
  return (
    <section aria-label={completion.title}>
      <div className="mt-1 flex items-baseline justify-between gap-x-5">
        <h3 className="min-w-0 text-xl leading-snug font-medium">{completion.title}</h3>
        <p className="flex-none text-[15px] text-muted">{kindName(completion.kind)}</p>
      </div>
      {completion.note !== null && <p className="mt-1 whitespace-pre-line text-muted">{completion.note}</p>}
      <ProofList proofs={completion.proofs} week={week} player={player} />
    </section>
  );
}
