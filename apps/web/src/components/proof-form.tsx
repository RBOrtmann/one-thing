import type { CompleteInput, CompletedView, ObjectiveView } from "@one-thing/api/contract";
import { useId, useRef, useState, type ReactNode } from "react";
import { api } from "../api.ts";
import { centerOf, type Point } from "../motion.ts";
import { errorText, fileEndings } from "../words.ts";
import { Button } from "./button.tsx";
import { UploadList } from "./upload-list.tsx";
import { useUploads } from "./use-uploads.ts";

type Props = {
  readonly objective: ObjectiveView;
  /** Is told where the button is, because winning the week starts there. */
  readonly onCompleted: (result: CompletedView, from: Point) => Promise<void>;
  /** Buttons for other things to do with the objective. */
  readonly children: ReactNode;
};

const fieldLook = "mt-1.5 block w-full border-2 border-ink bg-paper px-3 py-2.5";

export function ProofForm({ objective, onCompleted, children }: Props) {
  const ids = useId();
  const picker = useRef<HTMLInputElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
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
      await onCompleted(answer.value, submit.current === null ? { x: 0, y: 0 } : centerOf(submit.current));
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
      )}
      <UploadList uploads={uploads} accepted={accepted} onRetry={retry} onRemove={remove} />
      <div className="mt-6 grid gap-4 empty:hidden">
        {acceptsLink && (
          <label>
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
          <label>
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
          <label>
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
      <p id={`${ids}-problem`} role="alert" className="mt-4 font-semibold empty:hidden">
        {problem}
      </p>
      <div className="mt-6 flex flex-wrap gap-2.5">
        {endings.length > 0 && (
          <Button look={proofs.length > 0 ? "plain" : "main"} onClick={() => picker.current?.click()}>
            Upload files
          </Button>
        )}
        <Button ref={submit} type="submit" look={proofs.length > 0 ? "main" : "plain"} disabled={!isReady} aria-describedby={`${ids}-problem`}>
          {isSaving ? "Completing" : "Complete"}
        </Button>
        {children}
      </div>
    </form>
  );
}
