import type { ThisWeekView } from "@one-thing/api/contract";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Answer } from "../api.ts";
import { LoadFailed } from "./load-failed.tsx";
import { ThisWeek } from "./this-week.tsx";

export function ThisWeekPage() {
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
      const isBusy = document.querySelector("[data-dialog], [data-unsaved]") !== null;
      if (document.visibilityState === "visible" && !isBusy) void load();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);

  if (answer === null) return null;
  if (!answer.ok) return <LoadFailed error={answer.error} retry={load} />;
  return <ThisWeek week={answer.value} reload={reloadAfterChange} />;
}
