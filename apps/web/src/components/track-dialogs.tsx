import type { TrackView } from "@one-thing/api/contract";
import { api } from "../api.ts";
import { RenameDialog } from "./rename-dialog.tsx";
import { RestDialog } from "./rest-dialog.tsx";
import { TrackDialog } from "./track-dialog.tsx";
import type { TrackChange } from "./track-menu.tsx";
import type { Nudges } from "./use-nudges.ts";

type Props = {
  readonly change: TrackChange | null;
  readonly tracks: readonly TrackView[];
  readonly today: string;
  readonly nudges: Nudges;
  readonly onClose: () => void;
  readonly reload: () => Promise<void>;
};

/** What changes the current track. Apart from the track itself, which moves when the window gets narrow, so nothing typed is lost. */
export function TrackDialogs({ change, tracks, today, nudges, onClose, reload }: Props) {
  const track = tracks.find((each) => each.isCurrent) ?? null;
  return (
    <>
      {change === "choose" && <TrackDialog tracks={tracks} onClose={onClose} reload={reload} />}
      {change === "rest" && track !== null && (
        <RestDialog
          heading="Let it rest"
          today={today}
          nudges={nudges}
          save={({ weeks, note }) => api.letItRest({ song: { type: "track", track: track.id }, weeks, note })}
          onClose={onClose}
          reload={reload}
        />
      )}
      {change === "rename" && track !== null && (
        <RenameDialog
          heading="Rename track"
          description="Changes its remaining steps too. Anything already completed keeps its old wording."
          title={track.title}
          rename={(title) => api.renameTrack(track.id, title)}
          onClose={onClose}
          reload={reload}
        />
      )}
    </>
  );
}
