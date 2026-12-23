import type { ObjectiveView } from "@one-thing/api/contract";
import { errorText, sizeText } from "../words.ts";
import type { Upload, UploadState } from "./use-uploads.ts";

type Props = {
  readonly uploads: readonly Upload[];
  readonly accepted: ObjectiveView["acceptedProofs"];
  readonly onRetry: (upload: Upload) => void;
  readonly onRemove: (upload: Upload) => void;
};

export function UploadList({ uploads, accepted, onRetry, onRemove }: Props) {
  if (uploads.length === 0) return null;
  return (
    <ul aria-label="Files" className="mt-4 max-w-xl">
      {uploads.map((upload) => {
        const { source, state } = upload;
        return (
          <li key={upload.id} className="border-b border-line py-2">
            <div className="flex items-center gap-x-4">
              <span className="min-w-0 flex-1">{source.name}</span>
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
          className="mt-1 h-1 overflow-hidden rounded-full bg-off"
        >
          <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
        </div>
      );
    }
    case "stored":
      return (
        <p className="text-[15px] text-muted">
          {!accepted.includes(state.file.type)
            ? "This objective doesn’t accept this kind of file. Remove it to continue."
            : state.file.type === "archive"
              ? `Uploaded, with ${state.file.entries.length} ${state.file.entries.length === 1 ? "file" : "files"} inside`
              : "Uploaded"}
        </p>
      );
    case "failed":
      return (
        <p role="alert" className="text-[15px]">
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
