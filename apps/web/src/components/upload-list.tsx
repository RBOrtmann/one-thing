import type { ObjectiveView } from "@one-thing/api/contract";
import { errorText, sizeText } from "../words.ts";
import type { Upload, UploadState } from "./use-uploads.ts";
import { Led } from "./hardware.tsx";
import { Waveform } from "./waveform.tsx";

type Props = {
  readonly uploads: readonly Upload[];
  readonly accepted: ObjectiveView["acceptedProofs"];
  readonly onRetry: (upload: Upload) => void;
  readonly onRemove: (upload: Upload) => void;
};

export function UploadList({ uploads, accepted, onRetry, onRemove }: Props) {
  if (uploads.length === 0) return null;
  return (
    <ul aria-label="Files" className="grid grid-cols-1 gap-5">
      {uploads.map((upload) => {
        const { source, state } = upload;
        return (
          <li key={upload.id}>
            <div className="flex flex-wrap items-center gap-x-3">
              <Led isOn={state.type === "stored"} className="!size-2" />
              <span className="min-w-0 flex-1 basis-[130px] font-semibold">{source.name}</span>
              <span className="text-sub">{sizeText(source.size)}</span>
              {state.type === "failed" && state.canRetry && (
                <TextButton label={`Retry ${source.name}`} onClick={() => { onRetry(upload); }}>
                  Retry
                </TextButton>
              )}
              <TextButton label={`Remove ${source.name}`} onClick={() => { onRemove(upload); }}>
                Remove
              </TextButton>
            </div>
            {state.type === "stored" && state.waveform !== null && <Waveform levels={state.waveform} className="h-10" />}
            <Progress name={source.name} state={state} accepted={accepted} />
          </li>
        );
      })}
    </ul>
  );
}

function Progress({ name, state, accepted }: { readonly name: string; readonly state: UploadState; readonly accepted: Props["accepted"] }) {
  switch (state.type) {
    case "sending": {
      const percent = Math.round(state.share * 100);
      return (
        <div
          role="progressbar"
          aria-label={`Uploading ${name}`}
          aria-valuenow={percent}
          className="mt-1 h-2 rounded-full bg-unlit"
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
        </div>
      );
    }
    case "copying":
      return <p className="text-sub">Copying from Dropbox</p>;
    case "stored":
      return (
        <p className="text-sub">
          {!accepted.includes(state.file.type)
            ? "This objective doesn’t accept this kind of file. Remove it to continue."
            : state.file.type === "archive"
              ? `Uploaded, with ${state.file.entries.length} ${state.file.entries.length === 1 ? "file" : "files"} inside`
              : "Uploaded"}
        </p>
      );
    case "failed":
      return (
        <p role="alert" className="font-semibold">
          {errorText(state.error)}
        </p>
      );
  }
}

type TextButtonProps = { readonly label: string; readonly onClick: () => void; readonly children: string };

function TextButton({ label, onClick, children }: TextButtonProps) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="min-h-11 px-1 text-sub underline hover:text-text underline-offset-4">
      {children}
    </button>
  );
}
