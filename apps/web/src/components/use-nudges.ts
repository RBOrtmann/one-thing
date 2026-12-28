import { DeviceInput } from "@one-thing/api/contract";
import { useCallback, useEffect, useState } from "react";
import { api } from "../api.ts";
import { isReadOnly } from "../device.ts";

/** "off" is an app without a key to send with, or a browser that can't show notifications. "ask" waits for a press. */
export type NudgeState = "off" | "needs_home_screen" | "ask" | "blocked" | "failed" | "on";
export type Nudges = {
  readonly state: NudgeState;
  /** Has to be called in the same moment as a press. */
  readonly turnOn: () => Promise<void>;
};

const canNotify = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Whether this device shows a nudge when a song has rested. */
export function useNudges(): Nudges {
  const [key, setKey] = useState<string | null>(null);
  const [state, setState] = useState<NudgeState>("off");
  useEffect(() => {
    const visit = new AbortController();
    const isOver = () => visit.signal.aborted;
    void (async () => {
      const answer = await api.notifications();
      if (!answer.ok || answer.value.key === null || isOver()) return;
      const next = await stateWith(answer.value.key);
      if (isOver()) return;
      setKey(answer.value.key);
      setState(next);
    })();
    return () => {
      visit.abort();
    };
  }, []);

  const turnOn = useCallback(async () => {
    if (key === null) return;
    await Notification.requestPermission();
    setState(await stateWith(key));
  }, [key]);
  return { state, turnOn };
}

async function stateWith(key: string): Promise<NudgeState> {
  // On an iPhone, only an app on the Home Screen may show notifications.
  if (!canNotify) return isReadOnly ? "needs_home_screen" : "off";
  switch (Notification.permission) {
    case "default":
      return "ask";
    case "denied":
      return "blocked";
    case "granted":
      return (await signUp(key)) ? "on" : "failed";
  }
}

/** Tells the app where to send this device's notifications. Browsers change that now and then, so it is told on every visit. */
async function signUp(key: string): Promise<boolean> {
  try {
    await navigator.serviceWorker.register("/sw.js");
    const { pushManager } = await navigator.serviceWorker.ready;
    const applicationServerKey = bytesOf(key);
    const existing = await pushManager.getSubscription();
    const isCurrent = existing !== null && isSame(existing.options.applicationServerKey, applicationServerKey);
    if (existing !== null && !isCurrent) await existing.unsubscribe();
    const subscription = isCurrent ? existing : await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    return (await api.addDevice(DeviceInput.parse(subscription.toJSON()))).ok;
  } catch (error) {
    console.error(error);
    return false;
  }
}

function isSame(one: ArrayBuffer | null, other: Uint8Array): boolean {
  const bytes = new Uint8Array(one ?? new ArrayBuffer(0));
  return bytes.length === other.length && bytes.every((each, index) => each === other[index]);
}

function bytesOf(base64url: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64url.replaceAll("-", "+").replaceAll("_", "/")), (each) => each.charCodeAt(0));
}
