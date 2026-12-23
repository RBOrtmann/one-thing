import type { CompletionView, HistoryView } from "@one-thing/api/contract";
import { useCallback, useEffect, useState } from "react";
import { api, type Answer } from "../api.ts";
import { printFor } from "../prints.ts";
import { kindName, weekRange } from "../words.ts";
import { LoadFailed } from "./load-failed.tsx";
import { PlayerBar } from "./player-bar.tsx";
import { ProofList } from "./proof.tsx";
import { Sleeve } from "./sleeve.tsx";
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
    <main className={`mt-5 ${player.current === null ? "" : "pb-24"}`}>
      <h1 className="headline mb-9 text-[clamp(50px,7.4vw,96px)]">History</h1>
      {weeks.length === 0 ? (
        <p className="text-muted">Complete an objective, and it shows up here with its proof.</p>
      ) : (
        <ol aria-label="Weeks" className="grid gap-14">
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
    <li>
      <h2 className="mb-4 text-muted">
        {range}
        {week.completions.length > 0 && statusNote(week.status)}
      </h2>
      {week.completions.length === 0 ? (
        <div className={row}>
          <div aria-hidden="true" className="h-[92px] w-[168px] -rotate-2 border-2 border-dashed border-muted sm:w-[184px]" />
          <p className="text-[25px] font-extrabold tracking-[-0.035em] text-muted">Nothing this week</p>
        </div>
      ) : (
        <div className="grid gap-12">
          {week.completions.map((completion) => (
            <Completion key={completion.id} completion={completion} week={range} player={player} />
          ))}
        </div>
      )}
    </li>
  );
}

const row = "grid items-center gap-x-8 gap-y-6 sm:grid-cols-[320px_minmax(0,1fr)]";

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
  const { current } = player;
  const sounds = completion.proofs.flatMap((proof) => (proof.type === "audio" ? [proof.file] : []));
  return (
    <section aria-label={completion.title} className={row}>
      <Sleeve
        print={printFor({ id: completion.objectiveId, kind: completion.kind })}
        hasRecord={sounds.length > 0}
        isPlaying={current?.status === "playing" && sounds.includes(current.track.file)}
      />
      <div>
        <h3 className="text-[25px] leading-[1.05] font-extrabold tracking-[-0.035em] text-balance sm:text-[28px]">
          {completion.title}
        </h3>
        <p className="mt-1.5 text-muted">{kindName(completion.kind)}</p>
        {completion.note !== null && <p className="mt-1 whitespace-pre-line">{completion.note}</p>}
        <ProofList proofs={completion.proofs} week={week} player={player} />
      </div>
    </section>
  );
}
