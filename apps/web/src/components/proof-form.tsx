import { pickedLimit, type CompleteInput, type CompletedView, type ObjectiveView } from "@one-thing/api/contract";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api } from "../api.ts";
import { isReadOnly } from "../device.ts";
import { pickFiles, preparePicker } from "../dropbox-picker.ts";
import { centerOf, type Point } from "../motion.ts";
import { errorText, fileEndings, sizeText } from "../words.ts";
import { Button } from "./button.tsx";
import { UploadList } from "./upload-list.tsx";
import { useUploads } from "./use-uploads.ts";

type Props = {
  readonly objective: ObjectiveView;
  readonly isOpen: boolean;
  /** Is told where the button is, because winning the week starts there. */
  readonly onCompleted: (result: CompletedView, from: Point) => Promise<void>;
  /** What it takes, above what is added. */
  readonly intro: ReactNode;
  /** Buttons for other things to do with the objective. */
  readonly children: ReactNode;
};

export function ProofForm({ objective, isOpen, onCompleted, intro, children }: Props) {
  const ids = useId();
  const picker = useRef<HTMLInputElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const { uploads, add, retry, remove } = useUploads();
  const [link, setLink] = useState("");
  const [finding, setFinding] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [canPick, setCanPick] = useState(false);

  const accepted = objective.acceptedProofs;
  const endings = fileEndings(accepted);
  const uploadLabel = isReadOnly && accepted.includes("document") ? "Add photos or files" : "Upload files";
  const acceptsFiles = endings.length > 0;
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
    ({ state }) => state.type === "sending" || state.type === "copying" || (state.type === "stored" && !accepted.includes(state.file.type)),
  );
  const isReady = proofs.length > 0 && !isBlocked && !isSaving;

  useEffect(() => {
    if (!isOpen || !acceptsFiles) return;
    let isCurrent = true;
    void preparePicker().then((isThere) => {
      if (isCurrent) setCanPick(isThere);
    });
    return () => {
      isCurrent = false;
    };
  }, [isOpen, acceptsFiles]);

  const pick = () => {
    const isThere = pickFiles(endings, add);
    setProblem(isThere ? null : "Dropbox’s file picker didn’t load. Try again in a moment, or upload the file instead.");
  };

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
      className="flex flex-col gap-5"
      // The app explains a bad link itself, in the same place as other problems.
      noValidate
      data-unsaved={uploads.length > 0 || [link, finding, note].some((text) => text !== "") || undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (isReady) void complete();
      }}
    >
      {acceptsFiles && (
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
      <div className="screen flex flex-1 flex-col justify-center gap-7 px-6 py-8 sm:px-9">
        {intro}
        <UploadList uploads={uploads} accepted={accepted} onRetry={retry} onRemove={remove} />
        <div className="grid grid-cols-1 gap-5 empty:hidden">
          {acceptsLink && (
            <label>
              {acceptsFiles ? "Or paste a link" : "Paste a link to complete this"}
              <input
                type="url"
                value={link}
                placeholder="https://"
                onChange={(event) => {
                  setLink(event.target.value);
                }}
                className="field mt-2"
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
                className="field mt-2"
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
                className="field mt-2"
              />
            </label>
          )}
        </div>
        <p id={`${ids}-problem`} role="alert" className="font-semibold text-accent empty:hidden">
          {problem}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        {acceptsFiles && (
          <Button look={proofs.length > 0 ? "plain" : "main"} onClick={() => picker.current?.click()}>
            {uploadLabel}
          </Button>
        )}
        {canPick && <Button onClick={pick}>Pick from Dropbox</Button>}
        {children}
      </div>
      {canPick && (
        <p className="text-sub text-[13px]">
          A file picked from Dropbox can be up to {sizeText(pickedLimit)}. The app keeps its own copy.
          {/* An app on the Home Screen may not hear back from Dropbox's window. The Files app can open Dropbox too. */}
          {isReadOnly && ` If Dropbox doesn’t hand it over, choose “${uploadLabel}” and look for Dropbox in the Files app.`}
        </p>
      )}
      <Button ref={submit} shape="large" type="submit" look={proofs.length > 0 ? "main" : "plain"} disabled={!isReady} aria-describedby={`${ids}-problem`}>
        {isSaving ? "Completing" : "Complete"}
      </Button>
    </form>
  );
}
