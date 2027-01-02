import type { ProofView } from "@one-thing/api/contract";
import { sizeText } from "../words.ts";
import { Note } from "./note.tsx";
import { Scrubber, SoundButton } from "./sound.tsx";
import type { Player } from "./use-player.ts";

type AudioView = Extract<ProofView, { type: "audio" }>;
type OtherView = Exclude<ProofView, AudioView>;
type SoundsProps = {
  readonly sounds: readonly AudioView[];
  readonly week: string;
  readonly player: Player;
  /** Shows a single sound large, and leaves its button to whoever shows it. */
  readonly isLarge?: boolean;
  /** Several sounds always show their names, to tell them apart. */
  readonly hidesSingleName?: boolean;
};

const link = "inline-flex min-h-11 items-center underline underline-offset-4";

export const soundsIn = (proofs: readonly ProofView[]): readonly AudioView[] => proofs.filter((each) => each.type === "audio");

/** The sounds of one completion, as one set on a screen. */
export function Sounds({ sounds, week, player, isLarge = false, hidesSingleName = false }: SoundsProps) {
  if (sounds.length === 0) return null;
  const isSet = sounds.length > 1;
  return (
    <ul aria-label={isSet ? `${sounds.length} sounds` : "Sound"} className="grid grid-cols-1 gap-5">
      {sounds.map((sound) => (
        <li key={sound.file}>
          {(isSet || !hidesSingleName) && <p className="mb-2.5 text-[13px] text-sub">{sound.name}</p>}
          <div className="flex items-center gap-4">
            {(isSet || !isLarge) && <SoundButton file={sound} week={week} player={player} />}
            <Scrubber file={sound} week={week} player={player} isLarge={isLarge && !isSet} />
          </div>
        </li>
      ))}
    </ul>
  );
}

type OthersProps = { readonly proofs: readonly ProofView[]; readonly addressOf: (file: string) => string };

/** Everything else that proves it. */
export function OtherProofs({ proofs, addressOf }: OthersProps) {
  const others = proofs.filter((each) => each.type !== "audio");
  if (others.length === 0) return null;
  return (
    <div className="grid justify-items-start gap-3">
      {others.map((proof, index) => (
        // The order never changes, so its place is its identity.
        <OtherProof key={index} proof={proof} addressOf={addressOf} />
      ))}
    </div>
  );
}

type OtherProps = Pick<OthersProps, "addressOf"> & { readonly proof: OtherView };

function OtherProof({ proof, addressOf }: OtherProps) {
  switch (proof.type) {
    case "archive":
      return (
        <details>
          <summary className="min-h-11 cursor-pointer py-2.5">
            {proof.name}, {proof.entries.length} {proof.entries.length === 1 ? "file" : "files"}
          </summary>
          <ul aria-label={`Inside ${proof.name}`} className="ml-5 text-sub">
            {proof.entries.map((entry, index) => (
              <li key={index}>{entry}</li>
            ))}
          </ul>
          <a href={addressOf(proof.file)} className={`ml-5 ${link}`}>
            Download ({sizeText(proof.size)})
          </a>
        </details>
      );
    case "document":
      return proof.isImage ? (
        <a href={addressOf(proof.file)} className="screen block w-fit overflow-hidden">
          <img src={addressOf(proof.file)} alt={proof.name} loading="lazy" className="max-h-80" />
        </a>
      ) : (
        <p>
          <a href={addressOf(proof.file)} className={link}>
            {proof.name}
          </a>
        </p>
      );
    case "link":
      return (
        <p>
          <a href={proof.url} target="_blank" rel="noreferrer" className={link}>
            {proof.url}
          </a>
        </p>
      );
    case "note":
      return <Note text={proof.text} />;
  }
}
