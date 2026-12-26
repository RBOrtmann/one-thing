// The Claude connector: a small MCP server that lets Claude read the week. See docs/claude-connector.md.
import { daysLeftIn, getThisWeek, type Dependencies, type OwnerId, type ThisWeek } from "@one-thing/domain";
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { Identity } from "./app.ts";

/** The versions of the protocol that begin with a handshake, newest first. Claude uses these. */
const versions = ["2025-11-25", "2025-06-18"] as const;
const Version = z.enum(versions);

const Id = z.union([z.string(), z.int()]);
/** One message. A request has an ID and wants an answer. A notification has none. */
const Message = z.object({ jsonrpc: z.literal("2.0"), id: Id.optional(), method: z.string(), params: z.unknown().optional() });
const Handshake = z.object({ protocolVersion: z.string() });
const Call = z.object({ name: z.string(), arguments: z.unknown().optional() });
const NoArguments = z.strictObject({}).optional();

const tools = [
  {
    name: "get_this_week",
    title: "Get this week",
    description:
      "Reads the current week in One Thing, an app where completing one objective with proof wins the week. Returns the menu of objectives, whether the week is won, the days left including today, the Ableton weeks won this month, the track being finished, and what was released last. An objective of size tiny takes 20 minutes or less. When ableton.mode is ableton_only, only an objective of kind ableton can win the week. When it is short, this month's Ableton minimum is out of reach and anything can win. This can't complete an objective: that takes proof, which is added in the app.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const claudeOrigins: ReadonlySet<string> = new Set(["https://claude.ai", "https://claude.com"]);

type Env = { Variables: { owner: OwnerId } };

/** Answers Claude. Like the API, it turns requests into use cases and holds no rules of its own. */
export function createConnector(deps: Dependencies, identity: Identity): Hono<Env> {
  const connector = new Hono<Env>();

  connector.use(async (context, next) => {
    context.header("Cache-Control", "no-store");
    const owner = await identity(context.req.raw);
    if (owner === null) return context.json({ error: "signed_out" }, 401);
    context.set("owner", owner);
    return next();
  });

  connector.post("/", async (context) => {
    // Claude connects from its own servers. A request that says it comes from any other website isn't Claude's.
    const origin = context.req.header("Origin");
    if (origin !== undefined && !claudeOrigins.has(origin)) return refuse(context, 403, "This website can't use the connector");
    const version = context.req.header("MCP-Protocol-Version");
    if (version !== undefined && !Version.safeParse(version).success) {
      return refuse(context, 400, `Unsupported protocol version. Supported: ${versions.join(", ")}`);
    }
    const message = Message.safeParse(await body(context));
    if (!message.success) return refuse(context, 400, "Expected one JSON-RPC message");
    const { id, method, params } = message.data;
    if (id === undefined) return context.body(null, 202);
    const answer = await answerTo(deps, context.get("owner"), method, params);
    return context.json({ jsonrpc: "2.0", id, ...answer });
  });

  // It never sends anything by itself and keeps no sessions, so there is nothing to listen to or to end.
  connector.all("*", (context) => context.body(null, 405, { Allow: "POST" }));
  connector.onError((error, context) => {
    console.error(error);
    return refuse(context, 500, "Something went wrong in the app", -32603);
  });
  return connector;
}

type Answer = { readonly result: object } | { readonly error: { readonly code: number; readonly message: string } };
const invalid = (message: string): Answer => ({ error: { code: -32602, message } });

async function answerTo(deps: Dependencies, owner: OwnerId, method: string, params: unknown): Promise<Answer> {
  switch (method) {
    case "initialize": {
      const handshake = Handshake.safeParse(params);
      if (!handshake.success) return invalid("Expected a protocol version");
      const asked = Version.safeParse(handshake.data.protocolVersion);
      return {
        result: {
          protocolVersion: asked.success ? asked.data : versions[0],
          capabilities: { tools: {} },
          serverInfo: { name: "one-thing", title: "One Thing", version: "1.0.0" },
        },
      };
    }
    case "ping":
      return { result: {} };
    case "tools/list":
      return { result: { tools } };
    case "tools/call": {
      const call = Call.safeParse(params);
      if (!call.success) return invalid("Expected the name of a tool");
      if (call.data.name !== "get_this_week") return invalid("There is no such tool");
      if (!NoArguments.safeParse(call.data.arguments).success) return invalid("get_this_week takes no arguments");
      const week = await getThisWeek(deps, owner);
      return week.ok
        ? { result: textResult(JSON.stringify(weekView(week.value, daysLeftIn(week.value.week.id, deps.clock.now(), deps.timeZone)))) }
        : { result: { ...textResult(`The week can't be read right now (${week.error.code}).`), isError: true } };
    }
    default:
      return { error: { code: -32601, message: "This server doesn't have that method" } };
  }
}

const textResult = (text: string) => ({ content: [{ type: "text", text }] });

/** What Claude sees. It has no files, links, IDs or notes in it. */
function weekView({ week, days, standing, menu, onTheSide, tracks, releases }: ThisWeek, daysLeft: number) {
  const current = tracks.find(({ track }) => track.status === "current");
  return {
    monday: days.monday,
    sunday: days.sunday,
    status: week.status,
    daysLeft,
    ableton: standing,
    menu: menu.map(({ objective: { kind, size, acceptedProofs }, title, completed }) => ({ title, kind, size, acceptedProofs, completed })),
    canBeDoneWithoutWinning: onTheSide.map(({ title, size }) => ({ title, size })),
    currentTrack: current === undefined ? null : { title: current.track.title, kind: current.track.kind, steps: current.steps },
    releases: {
      last: releases.last === null ? null : { title: releases.last.title, on: releases.last.on },
      onSoundCloudThisMonth: releases.onSoundCloudThisMonth,
    },
  };
}

function refuse(context: Context, status: 400 | 403 | 500, message: string, code = -32600): Response {
  return context.json({ jsonrpc: "2.0", id: null, error: { code, message } }, status);
}

async function body(context: Context): Promise<unknown> {
  if (context.req.header("Content-Type")?.split(";")[0]?.trim() !== "application/json") return undefined;
  try {
    return await context.req.json();
  } catch {
    return undefined;
  }
}
