import {
  completeObjective, parseCompletionId, parseFileRef, parseOwnerId, parseWebLink, parseWeekId, type Completed, type Objective,
  type OpenWeek, type Proof, type Repository, type Result,
} from "@one-thing/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { seedRoadmap } from "../src/index.ts";

export function must<T>(result: Result<T, unknown>): T {
  if (!result.ok) throw new Error(`Expected a value, got ${JSON.stringify(result.error)}`);
  return result.value;
}

const owner = must(parseOwnerId("me"));
const stranger = must(parseOwnerId("someone-else"));
const roadmap = seedRoadmap(owner);
const find = (id: string): Objective => {
  const found = roadmap.objectives.find((each) => each.id === id);
  if (found === undefined) throw new Error(`No objective ${id}`);
  return found;
};
const idea = find("new-idea");
const bounce = find("bounce-old-project");
const distributor = find("compare-distributors");

const open = (id: string): OpenWeek => ({
  status: "open",
  id: must(parseWeekId(id)),
  ownerId: owner,
  menu: [idea.id, bounce.id, distributor.id],
});
const file = must(parseFileRef("file-1"));
const everyProof: readonly [Proof, ...Proof[]] = [
  { type: "audio", file, originalName: "Night drive.mp3", size: 1234 },
  { type: "archive", file, originalName: "racks.zip", size: 99, entries: ["Bass.adg", "Lead/One.adv"] },
  { type: "document", file, originalName: "cover.png", size: 1 },
  { type: "link", url: must(parseWebLink("https://soundcloud.com/merco/one")) },
  { type: "note", text: "Went with the second one" },
];

function complete(week: OpenWeek, objective: Objective, id: string): Completed {
  return must(
    completeObjective({
      week,
      currentWeek: week.id,
      mode: "mixed",
      objectiveId: objective.id,
      objectives: roadmap.objectives.map((each) =>
        each.id === objective.id ? { ...objective, acceptedProofs: ["audio", "archive", "document", "link", "note"] } : each,
      ),
      completionId: must(parseCompletionId(id)),
      completedAt: new Date("2027-01-13T20:00:00.123Z"),
      note: "Felt good",
      proofs: everyProof,
    }),
  );
}

/** Every Repository adapter must pass these. */
export function repositoryContract(name: string, create: () => Promise<Repository>): void {
  describe(`${name} repository`, () => {
    let repository: Repository;
    beforeEach(async () => {
      repository = await create();
      await repository.addRoadmap(owner, roadmap);
    });

    test("returns the roadmap it was given", async () => {
      expect(await repository.roadmap(owner)).toEqual(roadmap);
    });

    test("adds a roadmap once, so a restart doesn't undo edits", async () => {
      expect(await repository.renameObjective(owner, idea.id, "Start a 16-bar idea")).toBe(true);
      expect(await repository.addRoadmap(owner, roadmap)).toBe(false);
      const titles = (await repository.roadmap(owner)).objectives.map((each) => each.title);
      expect(titles).toContain("Start a 16-bar idea");
      expect(titles).not.toContain(idea.title);
    });

    test("keeps owners apart", async () => {
      await repository.startWeek(open("2027-W01"), []);
      expect(await repository.roadmap(stranger)).toEqual({ milestones: [], objectives: [] });
      expect(await repository.weeks(stranger)).toEqual([]);
      expect(await repository.completions(stranger)).toEqual([]);
      expect(await repository.renameObjective(stranger, idea.id, "Mine now")).toBe(false);
      expect(await repository.roadmap(owner)).toEqual(roadmap);
    });

    test("starts a week once and keeps the first menu", async () => {
      const week = open("2027-W01");
      await repository.startWeek(week, []);
      await repository.startWeek({ ...week, menu: [bounce.id] }, []);
      expect(await repository.weeks(owner)).toEqual([week]);
    });

    test("ends open weeks, but never changes a won one", async () => {
      const [first, second, third] = [open("2026-W53"), open("2027-W01"), open("2027-W02")];
      await repository.startWeek(first, []);
      const won = complete(first, idea, "c1");
      await repository.recordCompletion({ week: first, objective: idea }, won);
      await repository.startWeek(second, []);
      await repository.startWeek(third, [
        { ...first, status: "missed" },
        { ...second, status: "missed" },
      ]);
      expect(await repository.weeks(owner)).toEqual([won.week, { ...second, status: "missed" }, third]);
    });

    test("replaces a menu only if it hasn't changed", async () => {
      const week = open("2027-W01");
      await repository.startWeek(week, []);
      expect(await repository.replaceMenu(week, [bounce.id])).toBe("saved");
      expect(await repository.replaceMenu(week, [idea.id])).toBe("changed_elsewhere");
      expect((await repository.weeks(owner))[0]?.menu).toEqual([bounce.id]);
    });

    test("records a completion with every kind of proof, the won week and the used-up objective", async () => {
      const week = open("2027-W01");
      await repository.startWeek(week, []);
      const done = complete(week, distributor, "c1");
      expect(await repository.recordCompletion({ week, objective: distributor }, done)).toBe("saved");
      expect(await repository.completions(owner)).toEqual([done.completion]);
      expect(await repository.weeks(owner)).toEqual([done.week]);
      const saved = (await repository.roadmap(owner)).objectives.find((each) => each.id === distributor.id);
      expect(saved?.progress).toBe("done");
    });

    test("records nothing if the week or objective changed in the meantime", async () => {
      const week = open("2027-W01");
      await repository.startWeek(week, []);
      const first = complete(week, distributor, "c1");
      await repository.recordCompletion({ week, objective: distributor }, first);
      const again = await repository.recordCompletion({ week, objective: distributor }, complete(week, distributor, "c2"));
      expect(again).toBe("changed_elsewhere");
      expect(await repository.completions(owner)).toEqual([first.completion]);
      expect(await repository.weeks(owner)).toEqual([first.week]);
    });

    test("keeps the old title on a completion after a rename", async () => {
      const week = open("2027-W01");
      await repository.startWeek(week, []);
      await repository.recordCompletion({ week, objective: idea }, complete(week, idea, "c1"));
      await repository.renameObjective(owner, idea.id, "Something else");
      expect((await repository.completions(owner))[0]?.title).toBe(idea.title);
    });
  });
}
