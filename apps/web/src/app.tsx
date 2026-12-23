import type { ThisWeekView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Answer } from "./api.ts";
import { Button } from "./components/button.tsx";
import { ThisWeek } from "./components/this-week.tsx";
import { errorText } from "./words.ts";

export function App() {
  const [answer, setAnswer] = useState<Answer<ThisWeekView> | null>(null);
  const latest = useRef(0);
  const isOutOfDate = useRef(false);
  const load = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    const next = await api.thisWeek();
    // Answers can arrive out of order.
    if (request !== latest.current) return;
    if (next.ok) isOutOfDate.current = false;
    // A failed refresh must not take away what is on the screen, unless a saved change is missing from it.
    const keepsShown = !next.ok && !isOutOfDate.current;
    setAnswer((shown) => (keepsShown && shown?.ok === true ? shown : next));
  }, []);
  const reloadAfterChange = useCallback(() => {
    isOutOfDate.current = true;
    return load();
  }, [load]);
  useEffect(() => {
    void load();
    // A page left open over Sunday night would otherwise keep showing last week. An open dialog or a
    // started form is left alone, because its objective might disappear along with what was added.
    const refresh = () => {
      const isBusy = document.querySelector("[role=dialog], [data-unsaved]") !== null;
      if (document.visibilityState === "visible" && !isBusy) void load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col px-5 py-9 sm:px-14">
      <header className="-my-2 flex items-center gap-8">
        <p className="mr-auto text-[19px] font-semibold">One Thing</p>
        <nav aria-label="Main">
          <a href="/" aria-current="page" className="inline-flex min-h-11 items-center">
            <span className="border-b-2 border-lamp pb-1">This week</span>
          </a>
        </nav>
      </header>
      {answer === null ? null : answer.ok ? (
        <ThisWeek key={answer.value.id} week={answer.value} reload={reloadAfterChange} />
      ) : (
        <main className="mt-13" role="alert">
          <p className="mb-4">{errorText(answer.error)}</p>
          <Button onClick={() => void load()}>Try again</Button>
        </main>
      )}
    </div>
  );
}
