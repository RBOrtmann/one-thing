import type { RestView } from "@one-thing/api/contract";
import { useState } from "react";
import { api, type Answer } from "../api.ts";
import { dayName, errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { CompletedProof } from "./completed-proof.tsx";
import { PickUpDialog } from "./pick-up-dialog.tsx";
import { RestDialog } from "./rest-dialog.tsx";
import type { Nudges } from "./use-nudges.ts";

type Props = {
  readonly rest: RestView;
  readonly today: string;
  readonly isOpen: boolean;
  readonly nudges: Nudges;
  readonly onEnded: (news: string) => Promise<void>;
  readonly reload: () => Promise<void>;
};

/** Listening to a rested song again, and deciding what happens to it. */
export function RestedSong({ rest, today, isOpen, nudges, onEnded, reload }: Props) {
  const [dialog, setDialog] = useState<"pick_up" | "longer" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const close = () => {
    setDialog(null);
  };
  const pickedUp = `You’re finishing “${rest.title}” now.`;
  const letGo = `You let “${rest.title}” go. ${rest.isTrack ? "The track is set aside, and you can still go back to it." : "The sketch is still in History."}`;

  const end = async (change: Promise<Answer<unknown>>, news: string) => {
    setIsSaving(true);
    setProblem(null);
    const answer = await change;
    if (answer.ok) await onEnded(news);
    else setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <>
      <CompletedProof
        news={rest.isReady ? `Your ears are fresh.${rest.sounds.length > 0 ? " Go have a listen." : ""}` : `Back ${dayName(rest.backOn)}.`}
        completion={{ note: rest.note, proofs: rest.sounds }}
        week={rest.title}
        isOpen={isOpen}
      >
        <p className="text-sub">Picking it up makes it the track you’re finishing.</p>
        <div className="flex flex-wrap gap-3">
          <Button
            look="main"
            disabled={isSaving}
            onClick={() => {
              if (rest.isTrack) void end(api.pickUp(rest.id, { start: null }), pickedUp);
              else setDialog("pick_up");
            }}
          >
            Pick it back up
          </Button>
          <Button
            disabled={isSaving}
            onClick={() => {
              setDialog("longer");
            }}
          >
            Rest it longer
          </Button>
          <Button disabled={isSaving} onClick={() => void end(api.letItGo(rest.id), letGo)}>
            Let it go
          </Button>
        </div>
        <p role="alert" className="empty:hidden">
          {problem}
        </p>
      </CompletedProof>
      {dialog === "pick_up" && (
        <PickUpDialog
          title={rest.title}
          pickUp={(start) => api.pickUp(rest.id, { start })}
          onPickedUp={() => onEnded(pickedUp)}
          onClose={close}
        />
      )}
      {dialog === "longer" && (
        <RestDialog
          heading="Rest it longer"
          note={rest.note ?? ""}
          today={today}
          nudges={nudges}
          save={({ weeks, note }) => api.restLonger(rest.id, { weeks, note })}
          onClose={close}
          reload={reload}
        />
      )}
    </>
  );
}
