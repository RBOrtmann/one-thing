import { useSyncExternalStore } from "react";

const query = window.matchMedia("(width < 40rem)");

function subscribe(onChange: () => void): () => void {
  query.addEventListener("change", onChange);
  return () => {
    query.removeEventListener("change", onChange);
  };
}

/** Whether the window is as narrow as a phone. For what differs by more than its style, such as the order of things. */
export const useIsNarrow = (): boolean => useSyncExternalStore(subscribe, () => query.matches);
