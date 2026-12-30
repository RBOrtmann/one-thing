import type { ProofView } from "@one-thing/api/contract";
import { useEffect, type ReactNode } from "react";
import { fileAddress } from "../api.ts";
import { ownSounds } from "../own-sounds.ts";
import { Note } from "./note.tsx";
import { PlayerBar } from "./player-bar.tsx";
import { ProofList } from "./proof.tsx";
import { usePlayer } from "./use-player.ts";

type Props = {
  readonly completion: { readonly note: string | null; readonly proofs: readonly ProofView[] };
  /** Shown under the name of a sound in the player, such as the dates of the week. */
  readonly week: string;
  readonly isOpen: boolean;
  /** What can be done with it, kept above the room that the player takes. */
  readonly children?: ReactNode;
};

/** What was added to an objective completed this week, shown where it was added. */
export function CompletedProof({ completion, week, isOpen, children }: Props) {
  const player = usePlayer(ownSounds);
  const { current, stop } = player;
  // The page stays in the document after it is closed, and would keep playing.
  useEffect(() => {
    if (!isOpen) stop();
  }, [isOpen, stop]);
  return (
    <div className={current === null ? "" : "pb-24"}>
      {completion.note !== null && <Note text={completion.note} />}
      <ProofList proofs={completion.proofs} week={week} player={player} addressOf={fileAddress} />
      {children}
      <PlayerBar player={player} isInObjective />
    </div>
  );
}
