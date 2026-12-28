import type { TrackView } from "@one-thing/api/contract";
import { useState } from "react";
import { api } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { stepName } from "../words.ts";
import { Button } from "./button.tsx";
import { RenameDialog } from "./rename-dialog.tsx";
import { RestDialog } from "./rest-dialog.tsx";
import { TrackDialog } from "./track-dialog.tsx";
import type { Nudges } from "./use-nudges.ts";

type Props = { readonly tracks: readonly TrackView[]; readonly today: string; readonly nudges: Nudges; readonly reload: () => Promise<void> };

/** The track I am finishing, and how far it has come. */
export function CurrentTrack({ tracks, today, nudges, reload }: Props) {
  const [dialog, setDialog] = useState<"choose" | "rename" | "rest" | null>(null);
  const track = tracks.find((each) => each.isCurrent) ?? null;
  const close = () => {
    setDialog(null);
  };
  return (
    <section aria-label="Current track" className="flex flex-wrap items-center gap-x-8 gap-y-4 border-y-2 border-ink py-4">
      {track === null ? (
        <p className="mr-auto">
          <span className="block text-[21px] font-extrabold tracking-[-0.025em]">Which track are you finishing?</span>
          <span className="text-muted">Name one{isReadOnly && " on your Mac"}, and its next step is on the menu until it is out.</span>
        </p>
      ) : (
        <>
          <p className="mr-auto">
            <span className="block text-muted">Finishing</span>
            <span className="block text-[25px] leading-tight font-extrabold tracking-[-0.035em]">{track.title}</span>
          </p>
          <ol aria-label="Steps" className="flex flex-wrap gap-x-5 gap-y-2">
            {track.steps.map(({ step, done }) => (
              <li key={step} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`lamp size-[18px] ${done ? "bg-flame" : "bg-off"}`} />
                {stepName(step)}
                <span className="sr-only">{done ? ", done" : ", to do"}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <div hidden={isReadOnly} className="flex flex-wrap gap-3">
        {track !== null && (
          <Button
            onClick={() => {
              setDialog("rename");
            }}
          >
            Rename
          </Button>
        )}
        {track !== null && (
          <Button
            onClick={() => {
              setDialog("rest");
            }}
          >
            Let it rest
          </Button>
        )}
        <Button
          onClick={() => {
            setDialog("choose");
          }}
        >
          {track === null ? "Choose a track" : "Change track"}
        </Button>
      </div>
      {dialog === "choose" && <TrackDialog tracks={tracks} onClose={close} reload={reload} />}
      {dialog === "rest" && track !== null && (
        <RestDialog
          heading="Let it rest"
          today={today}
          nudges={nudges}
          save={({ weeks, note }) => api.letItRest({ song: { type: "track", track: track.id }, weeks, note })}
          onClose={close}
          reload={reload}
        />
      )}
      {dialog === "rename" && track !== null && (
        <RenameDialog
          heading="Rename track"
          description="Changes its remaining steps too. Anything already completed keeps its old wording."
          title={track.title}
          rename={(title) => api.renameTrack(track.id, title)}
          onClose={close}
          reload={reload}
        />
      )}
    </section>
  );
}
