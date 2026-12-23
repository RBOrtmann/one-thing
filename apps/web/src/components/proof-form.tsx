import { uploadLimit, type CompleteInput, type CompletedView, type ObjectiveView } from "@one-thing/api/contract";
import { useId, useRef, useState, type ReactNode } from "react";
import { api } from "../api.ts";
import { errorText, fileEndings, filesText, sizeText } from "../words.ts";
import { Button } from "./button.tsx";
import { UploadList } from "./upload-list.tsx";
import { useUploads } from "./use-uploads.ts";

type Props = {
  readonly objective: ObjectiveView;
  readonly onCompleted: (result: CompletedView) => void;
  readonly reload: () => Promise<void>;
  /** Buttons for other things to do with the objective. */
  readonly children: ReactNode;
};

const fieldLook = "mt-1.5 block w-full rounded-[5px] border border-edge bg-chassis px-3 py-2.5 text-ink";

export function ProofForm({ objective, onCompleted, reload, children }: Props) {
  const ids = useId();
  const picker = useRef<HTMLInputElement>(null);
  const { uploads, add, retry, remove } = useUploads();
  const [link, setLink] = useState("");
  const [finding, setFinding] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const accepted = objective.acceptedProofs;
  const endings = fileEndings(accepted);
  const acceptsLink = accepted.includes("link");
  const acceptsNote = accepted.includes("note");

  const proofs: CompleteInput["proofs"] = [
    ...uploads.flatMap(({ state }) =>
      state.type === "stored" ? [{ type: "upload" as const, file: state.file.file, waveform: state.waveform }] : [],
    ),
    ...(link.trim() === "" ? [] : [{ type: "link" as const, url: link }]),
    ...(finding.trim() === "" ? [] : [{ type: "note" as const, text: finding }]),
  ];
  const isBlocked = uploads.some(
    ({ state }) => state.type === "sending" || (state.type === "stored" && !accepted.includes(state.file.type)),
  );
  const isReady = proofs.length > 0 && !isBlocked && !isSaving;

  const complete = async () => {
    setIsSaving(true);
    setProblem(null);
    const answer = await api.complete({ objectiveId: objective.id, note, proofs });
    if (answer.ok) {
      onCompleted(answer.value);
      await reload();
      return;
    }
    setProblem(errorText(answer.error));
    setIsSaving(false);
  };

  return (
    <form
      // The app explains a bad link itself, in the same place as other problems.
      noValidate
      data-unsaved={uploads.length > 0 || [link, finding, note].some((text) => text !== "") || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (isReady) void complete();
      }}
    >
      {endings.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept={endings.join(",")}
            aria-label={`Files for ${objective.title}`}
            onChange={(event) => {
              add([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
          <Button onClick={() => picker.current?.click()}>Upload files</Button>
          <p className="text-muted">
            Add {filesText(accepted)} to complete this, up to {sizeText(uploadLimit)} each
          </p>
        </div>
      )}
      <UploadList uploads={uploads} accepted={accepted} onRetry={retry} onRemove={remove} />
      <div className="mt-4 grid max-w-xl gap-4 empty:hidden">
        {acceptsLink && (
          <label className="text-muted">
            {endings.length > 0 ? "Or paste a link" : "Paste a link to complete this"}
            <input
              type="url"
              value={link}
              placeholder="https://"
              onChange={(event) => {
                setLink(event.target.value);
              }}
              className={fieldLook}
            />
          </label>
        )}
        {acceptsNote && (
          <label className="text-muted">
            Or write down what you found or decided
            <textarea
              rows={3}
              value={finding}
              onChange={(event) => {
                setFinding(event.target.value);
              }}
              className={fieldLook}
            />
          </label>
        )}
        {proofs.length > 0 && !acceptsNote && (
          <label className="text-muted">
            Note, if you like
            <textarea
              rows={2}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
              className={fieldLook}
            />
          </label>
        )}
      </div>
      <p id={`${ids}-problem`} role="alert" className="mt-4 empty:hidden">
        {problem}
      </p>
      <div className="mt-5 flex flex-wrap gap-3.5">
        <Button type="submit" look="main" disabled={!isReady} aria-describedby={`${ids}-problem`}>
          {isSaving ? "Completing" : "Complete"}
        </Button>
        {children}
      </div>
    </form>
  );
}
