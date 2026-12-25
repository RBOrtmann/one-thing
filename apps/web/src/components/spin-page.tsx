import type { SpinnersView } from "@one-thing/api/contract";
import { useCallback, useEffect, useState } from "react";
import { api, type Answer } from "../api.ts";
import { LoadFailed } from "./load-failed.tsx";
import { Spinner } from "./spinner.tsx";

/** Two spinners that choose for me when I have no idea what to make. */
export function SpinPage() {
  const [answer, setAnswer] = useState<Answer<SpinnersView> | null>(null);
  const load = useCallback(async () => {
    setAnswer(await api.spinners());
  }, []);
  useEffect(() => {
    void load();
    // A page left open overnight has new spins in the morning. If that can't be checked, what is shown stays.
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      const next = await api.spinners();
      if (next.ok) setAnswer(next);
    };
    const onVisible = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={load} />;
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
