import { useSyncExternalStore } from "react";

// Any request can be the first to find out that the sign-in expired, so the whole page shares one answer.
let isSignedOut = false;
const listeners = new Set<() => void>();

export function noteSignedOut(value: boolean): void {
  if (value === isSignedOut) return;
  isSignedOut = value;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useSignedOut = (): boolean => useSyncExternalStore(subscribe, () => isSignedOut);
