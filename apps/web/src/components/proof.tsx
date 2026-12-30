import type { ProofView } from "@one-thing/api/contract";
import { sizeText } from "../words.ts";
import { Note } from "./note.tsx";
import { Sound } from "./sound.tsx";
import type { Player } from "./use-player.ts";

type Props = {
  readonly proofs: readonly ProofView[];
  readonly week: string;
  readonly player: Player;
  readonly addressOf: (file: string) => string;
  /** Several sounds always show their names, to tell them apart. */
  readonly hidesSingleName?: boolean;
};

const link = "inline-flex min-h-11 items-center underline underline-offset-4";

/** Everything that proves one completion. Several sounds are shown as one set. */
export function ProofList({ addressOf, hidesSingleName = false, proofs, week, player }: Props) {
  const sounds = proofs.filter((each) => each.type === "audio");
  const others = proofs.filter((each) => each.type !== "audio");
  return (
    <>
      {sounds.length > 0 && (
        <ul aria-label={sounds.length > 1 ? `${sounds.length} sounds` : "Sound"} className="mt-3 grid gap-3">
          {sounds.map((sound) => (
            <li key={sound.file}>
              {(sounds.length > 1 || !hidesSingleName) && <p className="mb-1 ml-16 text-[15px] break-words text-muted">{sound.name}</p>}
              <Sound file={sound} week={week} player={player} />
            </li>
          ))}
        </ul>
      )}
      {others.map((proof, index) => (
        // The order never changes, so its place is its identity.
        <OtherProof key={index} proof={proof} addressOf={addressOf} />
      ))}
    </>
  );
}

type OtherProps = Pick<Props, "addressOf"> & { readonly proof: Exclude<ProofView, { type: "audio" }> };

function OtherProof({ proof, addressOf }: OtherProps) {
  switch (proof.type) {
    case "archive":
      return (
        <details className="mt-1">
          <summary className="min-h-11 cursor-pointer py-2.5">
            {proof.name}, {proof.entries.length} {proof.entries.length === 1 ? "file" : "files"}
          </summary>
          <ul aria-label={`Inside ${proof.name}`} className="ml-5 text-muted">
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
        <a href={addressOf(proof.file)} className="mt-3 block w-fit">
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
