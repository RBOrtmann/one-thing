import { Done, ErrorView, SwapOptionsView, ThisWeekView, type ErrorCode } from "@one-thing/api/contract";
import type { z } from "zod";

export type Answer<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ErrorCode | "unreachable" };

async function send<T>(schema: z.ZodType<T>, path: string, method = "GET", body?: unknown): Promise<Answer<T>> {
  try {
    const response = await fetch(`/api${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    const answer: unknown = await response.json();
    return response.ok
      ? { ok: true, value: schema.parse(answer) }
      : { ok: false, error: ErrorView.parse(answer).error };
  } catch (error) {
    console.error(error);
    return { ok: false, error: "unreachable" };
  }
}

export const api = {
  thisWeek: () => send(ThisWeekView, "/this-week"),
  swapOptions: (id: string) => send(SwapOptionsView, `/menu/${encodeURIComponent(id)}/options`),
  swap: (replaced: string, replacement: string) => send(Done, "/menu/swap", "POST", { replaced, replacement }),
  rename: (id: string, title: string) => send(Done, `/objectives/${encodeURIComponent(id)}`, "PATCH", { title }),
};
