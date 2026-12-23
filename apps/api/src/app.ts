import { ObjectiveIdText } from "@one-thing/adapters";
import {
  getSwapOptions, getThisWeek, renameObjective, swapObjective, type Dependencies, type Objective, type ObjectiveId,
  type OwnerId, type ThisWeek,
} from "@one-thing/domain";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { RenameInput, SwapInput, type ErrorCode, type ObjectiveView, type ThisWeekView } from "./contract.ts";

/** Decides who is asking. `null` means nobody we know. */
export type Identity = (request: Request) => Promise<OwnerId | null>;

type Env = { Variables: { owner: OwnerId } };

/** The API. It turns requests into use cases and results into answers, and holds no rules of its own. */
export function createApi(deps: Dependencies, identity: Identity): Hono<Env> {
  const api = new Hono<Env>();

  api.use(async (context, next) => {
    context.header("Cache-Control", "no-store");
    const owner = await identity(context.req.raw);
    if (owner === null) return refuse(context, "signed_out");
    context.set("owner", owner);
    return next();
  });

  api.get("/this-week", async (context) => {
    const result = await getThisWeek(deps, context.get("owner"));
    return result.ok ? context.json(thisWeekView(result.value)) : refuse(context, result.error.code);
  });

  api.get("/menu/:id/options", async (context) => {
    const id = objectiveId(context.req.param("id"));
    if (id === null) return refuse(context, "invalid_request");
    const result = await getSwapOptions(deps, context.get("owner"), id);
    return result.ok ? context.json({ objectives: result.value.map(objectiveView) }) : refuse(context, result.error.code);
  });

  api.post("/menu/swap", async (context) => {
    const input = SwapInput.pipe(z.object({ replaced: ObjectiveIdText, replacement: ObjectiveIdText })).safeParse(
      await body(context),
    );
    if (!input.success) return refuse(context, "invalid_request");
    const result = await swapObjective(deps, context.get("owner"), input.data);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.patch("/objectives/:id", async (context) => {
    const id = objectiveId(context.req.param("id"));
    const input = RenameInput.safeParse(await body(context));
    if (id === null || !input.success) return refuse(context, "invalid_request");
    const result = await renameObjective(deps, context.get("owner"), id, input.data.title);
    return result.ok ? context.json({ done: true }) : refuse(context, result.error.code);
  });

  api.notFound((context) => refuse(context, "not_found"));
  api.onError((error, context) => {
    console.error(error);
    return refuse(context, "server_error");
  });
  return api;
}

function refuse(context: Context, error: ErrorCode): Response {
  return context.json({ error }, statusFor(error));
}

function statusFor(error: ErrorCode): 400 | 401 | 404 | 409 | 500 {
  switch (error) {
    case "invalid_request":
    case "title_required":
    case "title_too_long":
      return 400;
    case "signed_out":
      return 401;
    case "not_found":
    case "objective_unknown":
      return 404;
    case "already_completed":
    case "breaks_menu_rules":
    case "changed_elsewhere":
    case "not_on_menu":
    case "objective_unavailable":
    case "week_closed":
      return 409;
    case "not_enough_objectives":
    case "server_error":
      return 500;
  }
}

/** JSON only, so a form on another website can't change anything without the browser asking first. */
async function body(context: Context): Promise<unknown> {
  if (context.req.header("Content-Type")?.split(";")[0]?.trim() !== "application/json") return undefined;
  try {
    return await context.req.json();
  } catch {
    return undefined;
  }
}

function objectiveId(text: string): ObjectiveId | null {
  const result = ObjectiveIdText.safeParse(text);
  return result.success ? result.data : null;
}

function objectiveView({ id, title, kind, size }: Objective): ObjectiveView {
  return { id, title, kind, size };
}

function thisWeekView({ week, days, standing, menu, year }: ThisWeek): ThisWeekView {
  return {
    id: week.id,
    status: week.status,
    monday: days.monday,
    sunday: days.sunday,
    ableton: standing,
    menu: menu.map((item) => ({ ...objectiveView(item.objective), title: item.title, completed: item.completed })),
    year: { year: year.year, weeks: year.weeks.map(({ id, status }) => ({ id, status })) },
  };
}
