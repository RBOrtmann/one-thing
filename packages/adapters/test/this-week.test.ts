import {
  completeObjective, getSwapOptions, getThisWeek, loadState, renameObjective, swapObjective, type Dependencies, type Proof,
} from "@one-thing/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  CompletionIdText, FakeClock, FileRefText, ObjectiveIdText, OwnerIdText, seedRoadmap, SqliteRepository, TimeZoneText,
} from "../src/index.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const id = (text: string) => ObjectiveIdText.parse(text);
const sound: Proof = { type: "audio", file: FileRefText.parse("f1"), originalName: "a.mp3", size: 1 };
const page: Proof = { type: "document", file: FileRefText.parse("f2"), originalName: "a.png", size: 1 };

let clock: FakeClock;
let deps: Dependencies;
let count = 0;

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z"); // Tuesday of W01, the first of four weeks in January
  deps = { repository, clock, timeZone: TimeZoneText.parse("America/New_York") };
});

const look = async () => must(await getThisWeek(deps, owner));
const menuIds = async () => (await look()).menu.map((each) => each.objective.id);

async function finish(objectiveId: string, proof: Proof): Promise<void> {
  const { week, standing, roadmap } = must(await loadState(deps, owner));
  const objective = roadmap.objectives.find((each) => each.id === objectiveId);
  if (objective === undefined) throw new Error(`No objective ${objectiveId}`);
  count += 1;
  const done = must(
    completeObjective({
      week, currentWeek: week.id, mode: standing.mode, objectiveId: objective.id, objectives: roadmap.objectives,
      completionId: CompletionIdText.parse(`c${count}`), completedAt: clock.now(), note: null, proofs: [proof],
    }),
  );
  expect(await deps.repository.recordCompletion({ week, objective }, done)).toBe("saved");
}

describe("this week", () => {
  test("starts the week on the first visit, and shows the same menu on the next", async () => {
    const first = await look();
    expect(first.week).toMatchObject({ status: "open", id: "2027-W01" });
    expect(first.days).toEqual({ monday: "2027-01-04", sunday: "2027-01-10" });
    expect(first.standing).toEqual({ month: "2027-01", required: 2, won: 0, mode: "mixed" });
    expect(await menuIds()).toEqual(["new-idea", "arrangement-sketch", "bounce-old-project", "check-spotify-names"]);
    clock.set("2027-01-11T04:59:59Z"); // Sunday night in New York
    expect((await look()).menu).toEqual(first.menu);
  });

  test("two visits at the same moment start one week", async () => {
    const [one, two] = await Promise.all([look(), look()]);
    expect(one).toEqual(two);
    expect(await deps.repository.weeks(owner)).toHaveLength(1);
  });

  test("marks unvisited weeks as missed, and the next week starts fresh", async () => {
    await look();
    clock.set("2027-01-19T15:00:00Z"); // W03
    const now = await look();
    expect(now.week).toMatchObject({ status: "open", id: "2027-W03" });
    expect(now.year.weeks.slice(0, 4).map((each) => each.status)).toEqual(["missed", "missed", "open", null]);
    expect(now.year.weeks).toHaveLength(52);
  });

  test("doesn't count weeks from before the first use as missed", async () => {
    clock.set("2027-01-19T15:00:00Z");
    expect((await look()).year.weeks.slice(0, 3).map((each) => each.status)).toEqual([null, null, "open"]);
  });

  test("a setup win followed by Ableton work lights an Ableton lamp", async () => {
    await look();
    await finish("check-spotify-names", page);
    expect(await look()).toMatchObject({ week: { status: "won", wonBy: `c${count}` }, standing: { won: 0 } });
    await finish("new-idea", sound);
    expect(await look()).toMatchObject({ week: { status: "won", wonBy: `c${count - 1}` }, standing: { won: 1 } });
  });

  test("offers only Ableton objectives once every week left is needed", async () => {
    await look();
    clock.set("2027-01-19T15:00:00Z");
    const now = await look();
    expect(now.standing).toMatchObject({ mode: "ableton_only", won: 0 });
    expect(now.menu.every((each) => each.objective.countsAsAbleton)).toBe(true);
    await finish("compare-distributors", page); // recorded, but doesn't win
    expect((await look()).week.status).toBe("open");
  });

  test("a completed objective stays on the menu, marked as completed", async () => {
    await look();
    await finish("check-spotify-names", page);
    expect((await look()).menu.map((each) => each.completed)).toEqual([false, false, false, true]);
  });
});

describe("swapping", () => {
  test("offers only what keeps the menu valid", async () => {
    await look();
    const setupOptions = must(await getSwapOptions(deps, owner, id("check-spotify-names")));
    expect(setupOptions.length).toBeGreaterThan(0);
    expect(setupOptions.every((each) => each.kind === "release_setup")).toBe(true);
    const tinyOptions = must(await getSwapOptions(deps, owner, id("bounce-old-project")));
    expect(tinyOptions.every((each) => each.size === "tiny")).toBe(true);
    expect(must(await getSwapOptions(deps, owner, id("new-idea"))).map((each) => each.id)).toContain("compare-distributors");
  });

  test("every option it offers works", async () => {
    await look();
    for (const option of must(await getSwapOptions(deps, owner, id("check-spotify-names")))) {
      const [last] = (await menuIds()).slice(-1);
      if (last === undefined) throw new Error("expected a menu");
      expect(await swapObjective(deps, owner, { replaced: last, replacement: option.id })).toEqual({ ok: true, value: null });
      expect((await menuIds()).at(-1)).toBe(option.id);
    }
  });

  test("explains why a swap isn't possible", async () => {
    await look();
    const swap = (replaced: string, replacement: string) =>
      swapObjective(deps, owner, { replaced: id(replaced), replacement: id(replacement) });
    expect(await swap("bounce-old-project", "mix-pass")).toEqual({
      ok: false, error: { code: "breaks_menu_rules", problems: ["needs_tiny"] },
    });
    expect(await swap("new-idea", "bounce-old-project")).toEqual({
      ok: false, error: { code: "breaks_menu_rules", problems: ["repeated"] },
    });
    expect(await swap("mix-pass", "one-plugin")).toEqual({ ok: false, error: { code: "not_on_menu" } });
    expect(await swap("new-idea", "register-track")).toEqual({ ok: false, error: { code: "objective_unavailable" } });
    await finish("new-idea", sound);
    expect(await swap("new-idea", "mix-pass")).toEqual({ ok: false, error: { code: "already_completed" } });
  });
});

describe("renaming", () => {
  test("changes the objective everywhere", async () => {
    await look();
    expect(await renameObjective(deps, owner, id("new-idea"), "  Start a 16-bar idea ")).toEqual({ ok: true, value: null });
    expect((await look()).menu[0]?.objective.title).toBe("Start a 16-bar idea");
  });

  test("rejects an empty or very long title, and an unknown objective", async () => {
    const code = async (objective: string, title: string) => {
      const result = await renameObjective(deps, owner, id(objective), title);
      return result.ok ? null : result.error.code;
    };
    expect(await code("new-idea", "   ")).toBe("title_required");
    expect(await code("new-idea", "a".repeat(201))).toBe("title_too_long");
    expect(await code("new-idea", "a".repeat(200))).toBeNull();
    expect(await code("nope", "Title")).toBe("objective_unknown");
  });
});
