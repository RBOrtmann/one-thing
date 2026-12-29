// The Claude connector: a small MCP server that lets Claude read the week, the history and the roadmap. See docs/claude-connector.md.
import {
  daysLeftIn, getHistory, getRoadmap, getThisWeek, isFileProof, localDateAt, ok, type Dependencies, type HistoryWeek, type OwnerId, type Result, type RoadmapOverview, type ThisWeek,
} from "@one-thing/domain";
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

type Tool = {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly read: (deps: Dependencies, owner: OwnerId) => Promise<Result<object, { readonly code: string }>>;
};

const tools: readonly Tool[] = [
  {
    name: "get_this_week",
    title: "Get this week",
    description:
      "Reads the current week in One Thing, an app where completing one objective with proof wins the week. Returns the menu of objectives, whether the week is won, the days left including today, the Ableton weeks won this month, the track being finished, and what was released last. An objective of size tiny takes 20 minutes or less. When ableton.mode is ableton_only, only an objective of kind ableton can win the week. When it is short, this month's Ableton minimum is out of reach and anything can win. This can't complete an objective: that takes proof, which is added in the app.",
    read: async (deps, owner) => {
      const week = await getThisWeek(deps, owner);
      return week.ok ? ok(weekView(week.value, daysLeftIn(week.value.week.id, deps.clock.now(), deps.timeZone))) : week;
    },
  },
  {
    name: "get_history",
    title: "Get history",
    description:
      "Reads the past weeks in One Thing, newest first, with what was completed in each: its title, the day, the track it was a step of, and the kinds of proof with their file names. The current week is in it once something in it is completed. A missed week has no penalty, and a week from before the app was used has nothing in it. It returns the latest 52 weeks, and olderWeeks counts the ones left out. The files, links and notes themselves can only be opened in the app.",
    read: async (deps, owner) => {
      const history = await getHistory(deps, owner);
      return history.ok ? ok(historyView(history.value, deps)) : history;
    },
  },
  {
    name: "get_roadmap",
    title: "Get the roadmap",
    description:
      "Reads the roadmap in One Thing: its stages in order, each with its objectives and whether they are done. The stage with status current is the one being worked on. An objective can't be started until everything in waitsFor is done. An optional one doesn't hold up its stage. anyWeek lists the objectives that can be done again and again. This can't add, change or complete anything: that happens in the app.",
    read: async (deps, owner) => ok(roadmapView(await getRoadmap(deps, owner))),
  },
];
const toolList = tools.map(({ name, title, description }) => ({
  name, title, description,
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}));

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
      return { result: { tools: toolList } };
    case "tools/call": {
      const call = Call.safeParse(params);
      if (!call.success) return invalid("Expected the name of a tool");
      const tool = tools.find((each) => each.name === call.data.name);
      if (tool === undefined) return invalid("There is no such tool");
      if (!NoArguments.safeParse(call.data.arguments).success) return invalid(`${tool.name} takes no arguments`);
      const answer = await tool.read(deps, owner);
      return answer.ok
        ? { result: textResult(JSON.stringify(answer.value)) }
        : { result: { ...textResult(`This can't be read right now (${answer.error.code}).`), isError: true } };
    }
    default:
      return { error: { code: -32601, message: "This server doesn't have that method" } };
  }
}

const textResult = (text: string) => ({ content: [{ type: "text", text }] });

// What Claude sees. None of it has files, links, IDs or notes in it.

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

/** As many weeks as make a year. All of them would grow without end. */
const shownWeeks = 52;

function historyView(history: readonly HistoryWeek[], { timeZone }: Dependencies) {
  return {
    weeks: history.slice(0, shownWeeks).map(({ week, days, completions }) => ({
      monday: days.monday,
      sunday: days.sunday,
      status: week.status,
      completed: completions.map(({ completion, step }) => ({
        title: completion.title,
        kind: completion.kind,
        on: localDateAt(completion.completedAt, timeZone),
        wonTheWeek: week.status === "won" && week.wonBy === completion.id,
        track: step === null ? null : { title: step.track.title, step: step.step },
        proof: completion.proofs.map((each) => (isFileProof(each) ? { type: each.type, name: each.originalName } : { type: each.type })),
      })),
    })),
    olderWeeks: Math.max(0, history.length - shownWeeks),
  };
}

function roadmapView({ stages, anyWeek }: RoadmapOverview) {
  return {
    stages: stages.map(({ milestone, status, steps }) => ({
      title: milestone.title,
      status,
      objectives: steps.map(({ objective: { title, kind, size, optional, progress }, waitsFor }) => ({
        title, kind, size, optional, done: progress === "done", waitsFor: waitsFor.map((each) => each.title),
      })),
    })),
    anyWeek: anyWeek.map(({ title, kind, size }) => ({ title, kind, size })),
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
