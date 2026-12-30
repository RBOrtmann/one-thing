import { trackSteps, type CompletionView, type HistoryView } from "@one-thing/api/contract";
import { useCallback, useEffect, useState } from "react";
import { api, fileAddress, type Answer } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { ownSounds } from "../own-sounds.ts";
import { printFor } from "@one-thing/api/prints";
import { kindName, weekRange } from "../words.ts";
import { Button } from "./button.tsx";
import { EditNote } from "./edit-note.tsx";
import { ExportSection } from "./export-section.tsx";
import { LoadFailed } from "./load-failed.tsx";
import { Note } from "./note.tsx";
import { PlayerBar } from "./player-bar.tsx";
import { ProofList } from "./proof.tsx";
import { ShareButton } from "./share-button.tsx";
import { Sleeve } from "./sleeve.tsx";
import { usePlayer, type Player, type Track } from "./use-player.ts";

export function HistoryPage() {
  const [answer, setAnswer] = useState<Answer<HistoryView> | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const player = usePlayer(ownSounds);
  const load = useCallback(async () => {
    setAnswer(await api.history());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={load} />;
  const { weeks } = answer.value;
  const tracks = new Map(
    weeks.flatMap((week) => week.completions.flatMap(({ track }) => (track === null ? [] : [[track.id, track.title] as const]))),
  );
  const latestYear = yearOf(weeks[0]);
  return (
    <main className={`mt-5 ${player.current === null ? "" : "pb-24"}`}>
      <h1 className="headline mb-9 text-[clamp(50px,7.4vw,96px)]">History</h1>
      {weeks.length === 0 ? (
        <p className="text-muted">Complete an objective, and it shows up here with its proof.</p>
      ) : (
        <>
          {tracks.size > 0 && (
            <div role="group" aria-label="Show" className="mb-9 flex flex-wrap gap-3">
              {[[null, "Every week"] as const, ...tracks].map(([id, name]) => (
                <Button
                  key={id}
                  aria-pressed={id === chosen}
                  look={id === chosen ? "main" : "plain"}
                  onClick={() => {
                    setChosen(id);
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
          )}
          {chosen === null ? (
            <ol aria-label="Weeks" className="grid gap-14">
              {weeks.map((week) => (
                <Week key={week.id} week={week} latestYear={latestYear} player={player} reload={load} />
              ))}
            </ol>
          ) : (
            <TrackVersions weeks={weeks} id={chosen} latestYear={latestYear} player={player} reload={load} />
          )}
        </>
      )}
      {!isReadOnly && <ExportSection />}
      <PlayerBar player={player} />
    </main>
  );
}

type WeekView = HistoryView["weeks"][number];

/** The year a week ends in, because that is the date the year is written after. */
const yearOf = (week: WeekView | undefined): string => week?.sunday.slice(0, 4) ?? "";

/** The dates of a week, with the year when it isn't the latest one. */
function datesOf(week: WeekView, latestYear: string): string {
  const year = yearOf(week);
  return weekRange(week.monday, week.sunday) + (year === latestYear ? "" : `, ${year}`);
}

type VersionsProps = {
  readonly weeks: readonly WeekView[];
  readonly id: string;
  readonly latestYear: string;
  readonly player: Player;
  readonly reload: () => Promise<void>;
};

/** What was made for one track, from its first step to its last, so I can hear it improve. */
function TrackVersions({ weeks, id, latestYear, player, reload }: VersionsProps) {
  const versions = weeks
    .flatMap((week) =>
      week.completions.flatMap((completion) =>
        completion.track?.id === id ? [{ completion, step: completion.track.step, week: datesOf(week, latestYear) }] : [],
      ),
    )
    .toSorted((a, b) => trackSteps.indexOf(a.step) - trackSteps.indexOf(b.step));
  const sounds = versions.flatMap(({ completion, week }) =>
    completion.proofs.flatMap((proof): Track[] => (proof.type === "audio" ? [{ file: proof.file, name: proof.name, week }] : [])),
  );
  return (
    <>
      {sounds.length > 1 && (
        <Button
          className="mb-9"
          onClick={() => {
            player.playAll(sounds);
          }}
        >
          Play every version in order
        </Button>
      )}
      <ol aria-label="Versions" className="grid gap-14">
        {versions.map(({ completion, week }) => (
          <li key={completion.id}>
            <h2 className="mb-4 text-muted">{week}</h2>
            <Completion completion={completion} week={week} player={player} reload={reload} />
          </li>
        ))}
      </ol>
    </>
  );
}

type WeekProps = { readonly week: WeekView; readonly latestYear: string; readonly player: Player; readonly reload: () => Promise<void> };

function Week({ week, latestYear, player, reload }: WeekProps) {
  const range = datesOf(week, latestYear);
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
            <Completion key={completion.id} completion={completion} week={range} player={player} reload={reload} />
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

type CompletionProps = { readonly completion: CompletionView; readonly week: string; readonly player: Player; readonly reload: () => Promise<void> };

function Completion({ completion, week, player, reload }: CompletionProps) {
  const { current } = player;
  const sounds = completion.proofs.flatMap((proof) => (proof.type === "audio" ? [proof.file] : []));
  return (
    <section aria-label={completion.title} className={row}>
      <Sleeve
        print={printFor({ id: completion.objectiveId, kind: completion.kind, step: completion.track?.step ?? null })}
        hasRecord={sounds.length > 0}
        isPlaying={current?.status === "playing" && sounds.includes(current.track.file)}
      />
      <div>
        <h3 className="text-[25px] leading-[1.05] font-extrabold tracking-[-0.035em] text-balance sm:text-[28px]">
          {completion.title}
        </h3>
        <p className="mt-1.5 text-muted">{kindName(completion.kind)}</p>
        {completion.note !== null && <Note text={completion.note} />}
        <ProofList proofs={completion.proofs} week={week} player={player} addressOf={fileAddress} />
        <div className="mt-4 flex flex-wrap gap-3">
          {completion.canShare && <ShareButton completion={completion} reload={reload} />}
          <EditNote completion={completion} title={completion.title} reload={reload} />
        </div>
      </div>
    </section>
  );
}
