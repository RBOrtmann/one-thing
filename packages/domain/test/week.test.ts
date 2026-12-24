import { describe, expect, test } from "vitest";
import {
  closeWeek, completeObjective, isAbletonWeek, parseWebLink, type CompleteRequest, type Completion, type Week, type WonWeek,
} from "../src/index.ts";
import { audio, completionId, must, objective, objectiveId, openWeek, owner, screenshot, setup, week } from "./build.ts";

const idea = objective("idea");
const bounce = objective("bounce", { size: "tiny" });
const distributor = setup("distributor");
const objectives = [idea, bounce, distributor];
const open = openWeek("2027-W02", objectives);

const request = (changes: Partial<CompleteRequest> = {}): CompleteRequest => ({
  week: open,
  currentWeek: week("2027-W02"),
  mode: "mixed",
  objectiveId: idea.id,
  objectives,
  completionId: completionId("c1"),
  completedAt: new Date("2027-01-13T20:00:00Z"),
  note: null,
  proofs: [audio],
  ...changes,
});

describe("completing an objective", () => {
  test("one eligible completion wins the week", () => {
    const { week: after, completion } = must(completeObjective(request({ note: "Felt good" })));
    expect(after).toEqual({ ...open, status: "won", wonBy: "c1" });
    expect(completion).toMatchObject({
      note: "Felt good",
      completedAt: new Date("2027-01-13T20:00:00Z"),
      weekId: "2027-W02", objectiveId: "idea", title: "Title of idea", proofs: [audio] });
  });

  test("a setup objective can win a mixed week, and any objective can win when the month is short", () => {
    const setupDone = { objectiveId: distributor.id, proofs: [screenshot] } as const;
    expect(must(completeObjective(request(setupDone))).week.status).toBe("won");
    expect(must(completeObjective(request({ ...setupDone, mode: "short" }))).week.status).toBe("won");
  });

  test("an extra completion is recorded, and the first winner stays", () => {
    const won = must(completeObjective(request())).week;
    const extra = must(completeObjective(request({ week: won, completionId: completionId("c2") })));
    expect(extra.week).toBe(won);
    expect(extra.completion.id).toBe("c2");
  });

  test("in an Ableton-only week, setup is recorded without winning, even off the menu", () => {
    const abletonWeek = openWeek("2027-W02", [idea, bounce]);
    const base = { week: abletonWeek, mode: "ableton_only" } as const;
    const side = must(completeObjective(request({ ...base, objectiveId: distributor.id, proofs: [screenshot] })));
    expect(side.week).toBe(abletonWeek);
    expect(side.objective.progress).toBe("done");
    expect(must(completeObjective(request(base))).week.status).toBe("won");
    const publish = objective("publish", { kind: "publish", acceptedProofs: ["link", "audio"] });
    expect(completeObjective(request({ ...base, objectiveId: publish.id, objectives: [...objectives, publish] }))).toEqual({
      ok: false,
      error: { code: "not_on_menu" },
    });
  });

  test("a one-time objective is used up, and a repeatable one isn't", () => {
    expect(must(completeObjective(request())).objective).toBe(idea);
    const once = must(completeObjective(request({ objectiveId: distributor.id, proofs: [screenshot] }))).objective;
    expect(once.progress).toBe("done");
    expect(
      completeObjective(request({ objectiveId: once.id, objectives: [idea, bounce, once], proofs: [screenshot] })),
    ).toEqual({ ok: false, error: { code: "objective_unavailable", reason: "done" } });
  });

  test("rejects proof the objective doesn't accept, even next to proof it does", () => {
    expect(completeObjective(request({ proofs: [audio, screenshot] }))).toEqual({
      ok: false,
      error: { code: "proof_type_not_accepted", type: "document" },
    });
  });

  test("rejects an objective that isn't on the menu, is blocked or doesn't exist", () => {
    const code = (changes: Partial<CompleteRequest>) => {
      const result = completeObjective(request(changes));
      return result.ok ? null : result.error;
    };
    expect(code({ week: openWeek("2027-W02", [bounce]) })).toEqual({ code: "not_on_menu" });
    const offMenuSetup = { week: openWeek("2027-W02", [idea]), objectiveId: distributor.id, proofs: [screenshot] } as const;
    expect(code(offMenuSetup)).toEqual({ code: "not_on_menu" });
    expect(code({ ...offMenuSetup, mode: "short" })).toEqual({ code: "not_on_menu" });
    const blocked = objective("idea", { prerequisites: [distributor.id] });
    expect(code({ objectives: [blocked, distributor] })).toEqual({ code: "objective_unavailable", reason: "blocked" });
    expect(code({ objectiveId: objectiveId("nope") })).toEqual({ code: "objective_unavailable", reason: "unknown" });
  });

  test("rejects a week that is over, whether or not it was won", () => {
    const over = { ok: false, error: { code: "week_closed" } };
    expect(completeObjective(request({ week: closeWeek(open) }))).toEqual(over);
    const won = must(completeObjective(request())).week;
    expect(completeObjective(request({ week: won, currentWeek: week("2027-W03") }))).toEqual(over);
    expect(completeObjective(request({ currentWeek: week("2027-W03") }))).toEqual(over);
  });
});

describe("a missed week", () => {
  test("comes from an open week that ends, and a won week stays won", () => {
    expect(closeWeek(open)).toEqual({ ...open, status: "missed" });
    const won = must(completeObjective(request())).week;
    expect(closeWeek(won)).toBe(won);
  });

  test("does not affect the next one", () => {
    const missed = closeWeek(open);
    const next = openWeek("2027-W03", objectives);
    const after = must(completeObjective(request({ week: next, currentWeek: next.id }))).week;
    expect(after.status).toBe("won");
    expect(missed.status).toBe("missed");
  });
});

describe("Ableton weeks", () => {
  const complete = (objectiveIdName: string, id: string, current: Week): { week: Week; completion: Completion } => {
    const isSetup = objectiveIdName === "distributor";
    return must(
      completeObjective(
        request({
          week: current,
          objectiveId: objectiveId(objectiveIdName),
          completionId: completionId(id),
          proofs: [isSetup ? screenshot : audio],
        }),
      ),
    );
  };

  test("a later Ableton objective counts, whatever won the week", () => {
    const setupWin = complete("distributor", "c1", open);
    expect(isAbletonWeek(setupWin.week, [setupWin.completion])).toBe(false);
    const extra = complete("idea", "c2", setupWin.week);
    expect(extra.week).toMatchObject({ status: "won", wonBy: "c1" });
    expect(isAbletonWeek(extra.week, [setupWin.completion, extra.completion])).toBe(true);
  });

  test("completions from other weeks don't count", () => {
    const { completion } = complete("idea", "c1", open);
    const other: WonWeek = { status: "won", id: week("2027-W03"), ownerId: owner, menu: [], offered: [], wonBy: completionId("c9") };
    expect(isAbletonWeek(other, [completion])).toBe(false);
  });
});

test("web links must be http or https", () => {
  expect(parseWebLink("https://soundcloud.com/example-artist/sketch").ok).toBe(true);
  for (const bad of ["javascript:alert(1)", "soundcloud.com/example-artist", "https://", "https://me@evil.com", "https://a b.com"]) {
    expect(parseWebLink(bad)).toEqual({ ok: false, error: { code: "invalid_link" } });
  }
});

test("the compiler rejects impossible states", () => {
  // @ts-expect-error -- proves a completion without proof doesn't compile
  const noProof: CompleteRequest["proofs"] = [];
  // @ts-expect-error -- proves a recorded completion can't have an empty proof list either
  const recorded: Completion["proofs"] = [];
  // @ts-expect-error -- proves a won week without a winner doesn't compile
  const noWinner: Week = { status: "won", id: open.id, ownerId: owner, menu: [], offered: [] };
  // @ts-expect-error -- proves an open week can't have a winner
  const openWinner: Week = { ...open, wonBy: completionId("c1") };
  expect([noProof, recorded, noWinner, openWinner]).toHaveLength(4);
});
