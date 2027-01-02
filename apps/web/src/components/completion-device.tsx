import type { ProofView } from "@one-thing/api/contract";
import type { Readout } from "@one-thing/api/readouts";
import type { ReactNode } from "react";
import { useIsNarrow } from "../is-narrow.ts";
import { clockText } from "../words.ts";
import { Drawing } from "./drawing.tsx";
import { Device, Dial } from "./hardware.tsx";
import { Note } from "./note.tsx";
import { OtherProofs, Sounds, soundsIn } from "./proof.tsx";
import { SoundButton, soundOf } from "./sound.tsx";
import type { Player } from "./use-player.ts";

type Props = {
  readonly readout: Readout;
  readonly heading: ReactNode;
  readonly note: string | null;
  readonly proofs: readonly ProofView[];
  readonly week: string;
  readonly player: Player;
  readonly addressOf: (file: string) => string;
  readonly hidesSingleName?: boolean;
  /** What can be done with it. */
  readonly children?: ReactNode;
};

/** Something completed, as a device that plays it. One sound gets the whole device, with a knob that follows it. */
export function CompletionDevice({ readout, heading, note, proofs, week, player, addressOf, hidesSingleName = false, children }: Props) {
  const isNarrow = useIsNarrow();
  const sounds = soundsIn(proofs);
  const [first, ...rest] = sounds;
  const only = first !== undefined && rest.length === 0 ? { file: first, week, player } : null;
  const { playing, played } = only === null ? { playing: null, played: 0 } : soundOf(only);
  const hasPanel = only !== null || note !== null || proofs.length > sounds.length || children !== undefined;
  return (
    <Device
      finish={readout.finish}
      radius={isNarrow ? 38 : 44}
      pad={isNarrow ? 18 : 24}
      bolts={isNarrow ? 15 : 17}
      bodyClassName={`grid grid-cols-[minmax(0,1fr)] gap-5 ${hasPanel ? "lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8" : ""}`}
    >
      <div className="screen flex flex-col justify-between gap-7 px-5.5 py-7 sm:p-9">
        {heading}
        {sounds.length === 0 && (
          <div className="w-[min(100%,300px)]">
            <Drawing name={readout.drawing} />
          </div>
        )}
        <Sounds sounds={sounds} week={week} player={player} isLarge hidesSingleName={hidesSingleName} />
        {only !== null && (
          <p aria-hidden="true" className={`number text-[62px] ${playing === null ? "text-unlit" : "text-accent"}`}>
            {clockText(playing?.position ?? 0)}
          </p>
        )}
      </div>
      {hasPanel && (
        <div className="flex flex-col justify-center gap-5 px-1 pb-6 sm:pb-1">
          {only !== null && (
            <>
              <div className="flex items-center justify-between gap-3 px-2">
                <SoundButton {...only} isLarge />
                <span className="flex max-[389px]:[zoom:0.78] max-[359px]:[zoom:0.55]">
                  <Dial share={played} size={112} />
                </span>
              </div>
              <span aria-hidden="true" className="grille mx-2 block" />
            </>
          )}
          {note !== null && <Note text={note} />}
          <OtherProofs proofs={proofs} addressOf={addressOf} />
          {children}
        </div>
      )}
    </Device>
  );
}
