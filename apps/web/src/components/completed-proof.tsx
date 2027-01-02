import type { ProofView } from "@one-thing/api/contract";
import { useEffect, type ReactNode } from "react";
import { fileAddress } from "../api.ts";
import { ownSounds } from "../own-sounds.ts";
import { Note } from "./note.tsx";
import { PlayerBar } from "./player-bar.tsx";
import { OtherProofs, Sounds, soundsIn } from "./proof.tsx";
import { usePlayer } from "./use-player.ts";

type Props = {
  /** What to say about it, above its sounds. */
  readonly news: string;
  readonly completion: { readonly note: string | null; readonly proofs: readonly ProofView[] };
  /** Shown under the name of a sound in the player, such as the dates of the week. */
  readonly week: string;
  readonly isOpen: boolean;
  /** What can be done with it, kept above the room that the player takes. */
  readonly children: ReactNode;
};

/** What was added to an objective completed this week, shown where it was added. */
export function CompletedProof({ news, completion, week, isOpen, children }: Props) {
  const player = usePlayer(ownSounds);
  const { current, stop } = player;
  // The page stays in the document after it is closed, and would keep playing.
  useEffect(() => {
    if (!isOpen) stop();
  }, [isOpen, stop]);
  return (
    <div className={`flex flex-col gap-5 ${current === null ? "max-sm:pb-6" : "pb-24"}`}>
      <div className="screen grid flex-1 content-center gap-8 px-6 py-8 sm:px-9">
        <p className="title text-[19px]">{news}</p>
        <Sounds sounds={soundsIn(completion.proofs)} week={week} player={player} />
      </div>
      {completion.note !== null && <Note text={completion.note} />}
      <OtherProofs proofs={completion.proofs} addressOf={fileAddress} />
      {children}
      <PlayerBar player={player} isInObjective />
    </div>
  );
}
