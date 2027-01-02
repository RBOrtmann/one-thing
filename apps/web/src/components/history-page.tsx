import { trackSteps, type CompletionView, type HistoryView } from "@one-thing/api/contract";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, fileAddress, type Answer } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { ownSounds } from "../own-sounds.ts";
import { readoutFor } from "@one-thing/api/readouts";
import { weekRange } from "../words.ts";
import { Button } from "./button.tsx";
import { CompletionDevice } from "./completion-device.tsx";
import { EditNote } from "./edit-note.tsx";
import { ExportSection } from "./export-section.tsx";
import { Device, Led, Rails } from "./hardware.tsx";
import { LoadFailed } from "./load-failed.tsx";
import { Plate } from "./plate.tsx";
import { PlayerBar } from "./player-bar.tsx";
import { ShareButton } from "./share-button.tsx";
import { usePlayer, type Player, type Track } from "./use-player.ts";
import { WholeWords } from "./whole-words.tsx";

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
    <main className={`relative isolate ${player.current === null ? "" : "pb-24"}`}>
      <h1 className="sr-only">History</h1>
      <Rails />
      {weeks.length === 0 ? (
        <Plate>
          <p>Complete an objective, and it shows up here with its proof.</p>
        </Plate>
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
            <ol aria-label="Weeks" className="grid grid-cols-1 gap-9">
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
      <ol aria-label="Versions" className="grid grid-cols-1 gap-9">
        {versions.map(({ completion, week }) => (
          <li key={completion.id}>
            <DatePlate>{week}</DatePlate>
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
      {week.completions.length === 0 ? (
        <Device finish="case" radius={30} pad={18} bodyClassName="flex flex-wrap items-center gap-x-4 gap-y-1 !px-6">
          <Led isOn={false} />
          <h2 className="title text-[15.5px]">{range}</h2>
          <p className="text-sub sm:ml-auto">Nothing this week</p>
        </Device>
      ) : (
        <>
          <DatePlate>
            {range}
            {statusNote(week.status)}
          </DatePlate>
          <div className="grid grid-cols-1 gap-9">
            {week.completions.map((completion) => (
              <Completion key={completion.id} completion={completion} week={range} player={player} reload={reload} />
            ))}
          </div>
        </>
      )}
    </li>
  );
}

/** The dates of what hangs under it, on a small plate. */
function DatePlate({ children }: { readonly children: ReactNode }) {
  return (
    <Device finish="case" radius={17} pad={5} className="mb-5 w-fit [--speck-strength:0]" bodyClassName="!px-4">
      <h2 className="font-semibold">{children}</h2>
    </Device>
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

type CompletionProps = { readonly completion: CompletionView; readonly week: string; readonly player: Player; readonly reload: () => Promise<void> };

function Completion({ completion, week, player, reload }: CompletionProps) {
  const { objectiveId, kind, track, title, note, proofs } = completion;
  return (
    <section aria-label={title}>
      <CompletionDevice
        readout={readoutFor({ id: objectiveId, kind, step: track?.step ?? null })}
        heading={
          <h3>
            <WholeWords text={title} className="title text-[18px] sm:text-[22px]" />
          </h3>
        }
        note={note}
        proofs={proofs}
        week={week}
        player={player}
        addressOf={fileAddress}
      >
        <div className="flex flex-wrap gap-3">
          {completion.canShare && <ShareButton completion={completion} reload={reload} />}
          <EditNote completion={completion} title={title} reload={reload} />
        </div>
      </CompletionDevice>
    </section>
  );
}
