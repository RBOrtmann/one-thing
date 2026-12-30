import type { CompletionView } from "@one-thing/api/contract";
import { useId, useState } from "react";
import { api } from "../api.ts";
import { errorText } from "../words.ts";
import { Button } from "./button.tsx";
import { Dialog } from "./dialog.tsx";

type Props = { readonly completion: Pick<CompletionView, "id" | "title" | "share">; readonly reload: () => Promise<void> };

export function ShareButton({ completion, reload }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        aria-label={`${completion.share === null ? "Share" : "Shared:"} ${completion.title}`}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {completion.share === null ? "Share" : "Shared"}
      </Button>
      {isOpen && (
        <ShareDialog
          completion={completion}
          reload={reload}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      )}
    </>
  );
}

const isOnlyHere = ["localhost", "127.0.0.1"].includes(window.location.hostname);

/** Makes, sends and turns off the link to one completion. Sending has a tap of its own, because Safari asks for one. */
function ShareDialog({ completion, reload, onClose }: Props & { readonly onClose: () => void }) {
  const field = useId();
  const [message, setMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const link = completion.share === null ? null : `${window.location.origin}/share/${completion.share}`;

  const setShared = async (shared: boolean) => {
    setIsSaving(true);
    const answer = await api.setShared(completion.id, shared);
    if (answer.ok) await reload();
    setMessage(answer.ok ? (shared ? null : "The link is off. It won't open again.") : errorText(answer.error));
    setIsSaving(false);
  };
  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => {
        setMessage("Copied.");
      },
      () => {
        setMessage("Copying didn't work. Select the link and copy it yourself.");
      },
    );
  };

  return (
    <Dialog
      title="Share this"
      description="Anyone with the link can open it without signing in. They see the objective, its week, and its sounds, pictures and links. Notes, PDFs and ZIPs stay private."
      onClose={onClose}
    >
      {link !== null && (
        <>
          <label htmlFor={field} className="mb-1.5 block text-muted">
            Link
          </label>
          <input
            id={field}
            readOnly
            value={link}
            onFocus={(event) => {
              event.target.select();
            }}
            className="block w-full border-2 border-ink px-3 py-2.5"
          />
          {isOnlyHere && <p className="mt-2 text-muted">This link opens only on this computer. Share from the online app to send one.</p>}
        </>
      )}
      <p role="status" className="mt-2">
        {message}
      </p>
      <div className="mt-4 flex flex-wrap gap-3.5">
        {link === null ? (
          <Button look="main" disabled={isSaving} onClick={() => void setShared(true)}>
            Make a link
          </Button>
        ) : (
          <>
            {"share" in navigator && (
              <Button
                look="main"
                onClick={() => {
                  // Closing the share sheet without choosing anything is refused too, and needs no message.
                  navigator.share({ url: link }).catch(() => undefined);
                }}
              >
                Send
              </Button>
            )}
            <Button
              onClick={() => {
                copy(link);
              }}
            >
              Copy link
            </Button>
            <Button disabled={isSaving} onClick={() => void setShared(false)}>
              Turn off link
            </Button>
          </>
        )}
        <Button onClick={onClose}>Close</Button>
      </div>
    </Dialog>
  );
}
