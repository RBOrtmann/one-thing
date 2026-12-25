import type { ObjectiveView } from "@one-thing/api/contract";
import { errorText, sizeText } from "../words.ts";
import type { Upload, UploadState } from "./use-uploads.ts";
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
    <ul aria-label="Files" className="mt-6">
      {uploads.map((upload, index) => {
        const { source, state } = upload;
        return (
          <li key={upload.id} className="border-t-2 border-ink py-2">
            <div className="flex items-center gap-x-4">
              <span aria-hidden="true" className="w-4 font-extrabold">{index + 1}</span>
              <span className="min-w-0 flex-1 font-extrabold">{source.name}</span>
              <span className="text-[15px] text-muted">{sizeText(source.size)}</span>
              {state.type === "failed" && state.canRetry && (
                <TextButton label={`Retry ${source.name}`} onClick={() => { onRetry(upload); }}>
                  Retry
                </TextButton>
              )}
              <TextButton label={`Remove ${source.name}`} onClick={() => { onRemove(upload); }}>
                Remove
              </TextButton>
            </div>
            {state.type === "stored" && state.waveform !== null && <Waveform levels={state.waveform} className="ml-8 h-8" />}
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
          className="mt-1 ml-8 h-2 bg-off"
        >
          <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
        </div>
      );
    }
    case "copying":
      return <p className="ml-8 text-[15px] text-muted">Copying from Dropbox</p>;
    case "stored":
      return (
        <p className="ml-8 text-[15px] text-muted">
          {!accepted.includes(state.file.type)
            ? "This objective doesn’t accept this kind of file. Remove it to continue."
            : state.file.type === "archive"
              ? `Uploaded, with ${state.file.entries.length} ${state.file.entries.length === 1 ? "file" : "files"} inside`
              : "Uploaded"}
        </p>
      );
    case "failed":
      return (
        <p role="alert" className="ml-8 text-[15px] font-semibold">
          {errorText(state.error)}
        </p>
      );
  }
}

type TextButtonProps = { readonly label: string; readonly onClick: () => void; readonly children: string };

function TextButton({ label, onClick, children }: TextButtonProps) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="min-h-11 px-1 underline underline-offset-4">
      {children}
    </button>
  );
}
