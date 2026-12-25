import type { SpinnersView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import { LoadFailed } from "./load-failed.tsx";
import { Spinner } from "./spinner.tsx";

/** Two spinners that choose for me when I have no idea what to make. */
export function SpinPage() {
  const [answer, setAnswer] = useState<Answer<SpinnersView> | null>(null);
  /** How many times I have asked, and which of those the page shows the answer to. */
  const asked = useRef(0);
  const shown = useRef(0);
  const ask = useCallback(async (keepsShownOnFailure: boolean) => {
    asked.current += 1;
    const request = asked.current;
    const next = await api.spinners();
    // Answers can arrive out of order, so an older one never replaces a newer one.
    if (request > shown.current && (next.ok || !keepsShownOnFailure)) {
      shown.current = request;
      setAnswer(next);
    }
    return next;
  }, []);
  const load = useCallback(() => ask(false), [ask]);
  useEffect(() => {
    void load();
    // A page left open overnight has new spins in the morning. If that can't be checked, what is shown stays.
    const onReturn = () => {
      if (document.visibilityState === "visible") void ask(true);
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [ask, load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={() => load().then(() => undefined)} />;
  return (
    <main className="mt-5">
      <h1 className="headline text-[clamp(50px,7.4vw,96px)]">
        Stuck? <span className="text-ember">Spin.</span>
      </h1>
      <p className="mt-4 mb-9 max-w-xl text-[19px] leading-snug">
        Make what comes up. Then use it as proof for an Ableton objective, like anything else you make.
      </p>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {answer.value.spinners.map((spinner) => (
          <Spinner key={spinner.type} spinner={spinner} reload={load} />
        ))}
      </div>
    </main>
  );
}
