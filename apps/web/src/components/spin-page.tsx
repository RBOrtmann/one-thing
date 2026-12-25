import type { SpinnersView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import { LoadFailed } from "./load-failed.tsx";
import { Spinner } from "./spinner.tsx";

/** Two spinners that choose for me when I have no idea what to make. */
export function SpinPage() {
  const [answer, setAnswer] = useState<Answer<SpinnersView> | null>(null);
  const latest = useRef(0);
  const load = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    const next = await api.spinners();
    // Answers can arrive out of order.
    if (request === latest.current) setAnswer(next);
    return next;
  }, []);
  useEffect(() => {
    void load();
    // A page left open overnight has new spins in the morning. If that can't be checked, what is shown stays.
    const refresh = async () => {
      const request = latest.current;
      const next = await api.spinners();
      if (next.ok && request === latest.current) setAnswer(next);
    };
    const onReturn = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [load]);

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
