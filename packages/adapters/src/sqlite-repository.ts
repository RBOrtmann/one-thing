import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type {
  Completed, Completion, Milestone, MissedWeek, Objective, ObjectiveId, OpenWeek, OwnerId, Proof, Repository, Roadmap, Week,
  WonWeek,
} from "@one-thing/domain";
import { z } from "zod";
import {
  CompletionIdText, FileRefText, MilestoneIdText, ObjectiveIdText, OwnerIdText, WebLinkText, WeekIdText,
} from "./parsing.ts";

/** Each entry upgrades the database by one version. Never edit one that has been released: add another. */
const migrations = [
  `
  CREATE TABLE milestones (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, note TEXT, position INTEGER NOT NULL,
    PRIMARY KEY (owner_id, id)
  ) STRICT;
  CREATE TABLE objectives (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL, size TEXT NOT NULL,
    accepted_proofs TEXT NOT NULL, counts_as_ableton INTEGER NOT NULL, progress TEXT NOT NULL, optional INTEGER NOT NULL,
    milestone_id TEXT, prerequisites TEXT NOT NULL, position INTEGER NOT NULL,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, milestone_id) REFERENCES milestones (owner_id, id)
  ) STRICT;
  CREATE TABLE weeks (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, menu TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'won', 'missed')), won_by TEXT,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, won_by) REFERENCES completions (owner_id, id) DEFERRABLE INITIALLY DEFERRED,
    CHECK ((status = 'won') = (won_by IS NOT NULL))
  ) STRICT;
  CREATE TABLE completions (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, week_id TEXT NOT NULL, objective_id TEXT NOT NULL, title TEXT NOT NULL,
    kind TEXT NOT NULL, counts_as_ableton INTEGER NOT NULL, completed_at TEXT NOT NULL, note TEXT, proofs TEXT NOT NULL,
    PRIMARY KEY (owner_id, id),
    FOREIGN KEY (owner_id, week_id) REFERENCES weeks (owner_id, id),
    FOREIGN KEY (owner_id, objective_id) REFERENCES objectives (owner_id, id)
  ) STRICT;
  `,
];

const json = <T extends z.ZodType>(schema: T) =>
  z.string().transform((text, context): unknown => {
    try {
      return JSON.parse(text);
    } catch {
      context.addIssue({ code: "custom", message: "invalid JSON" });
      return z.NEVER;
    }
  }).pipe(schema);
const flag = z.union([z.literal(0), z.literal(1)]).transform((value) => value === 1);
const kind = z.enum(["ableton", "release_setup", "publish"]);
const nonEmpty = <T extends z.ZodType>(schema: T) => z.tuple([schema], schema).readonly();
const idList = json(z.array(ObjectiveIdText).readonly());

const MilestoneRow = z
  .object({ owner_id: OwnerIdText, id: MilestoneIdText, title: z.string(), note: z.string().nullable(), position: z.int() })
  .transform(({ owner_id, ...row }): Milestone => ({ ...row, ownerId: owner_id }));

const ObjectiveRow = z
  .object({
    owner_id: OwnerIdText,
    id: ObjectiveIdText,
    title: z.string(),
    kind,
    size: z.enum(["tiny", "normal"]),
    accepted_proofs: json(nonEmpty(z.enum(["audio", "archive", "document", "link", "note"]))),
    counts_as_ableton: flag,
    progress: z.enum(["repeatable", "to_do", "done"]),
    optional: flag,
    milestone_id: MilestoneIdText.nullable(),
    prerequisites: idList,
    position: z.int(),
  })
  .transform(
    ({ owner_id, accepted_proofs, counts_as_ableton, milestone_id, ...row }): Objective => ({
      ...row,
      ownerId: owner_id,
      acceptedProofs: accepted_proofs,
      countsAsAbleton: counts_as_ableton,
      milestoneId: milestone_id,
    }),
  );

const weekColumns = { owner_id: OwnerIdText, id: WeekIdText, menu: idList };
const WeekRow = z
  .discriminatedUnion("status", [
    z.object({ status: z.literal("open"), won_by: z.null(), ...weekColumns }),
    z.object({ status: z.literal("won"), won_by: CompletionIdText, ...weekColumns }),
    z.object({ status: z.literal("missed"), won_by: z.null(), ...weekColumns }),
  ])
  .transform((row): Week => {
    const details = { id: row.id, ownerId: row.owner_id, menu: row.menu };
    return row.status === "won"
      ? { status: "won", wonBy: row.won_by, ...details }
      : { status: row.status, ...details };
  });

const storedFile = { file: FileRefText, originalName: z.string(), size: z.int().nonnegative() };
const StoredProof: z.ZodType<Proof> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("audio"), ...storedFile }),
  z.object({ type: z.literal("archive"), entries: z.array(z.string()).readonly(), ...storedFile }),
  z.object({ type: z.literal("document"), ...storedFile }),
  z.object({ type: z.literal("link"), url: WebLinkText }),
  z.object({ type: z.literal("note"), text: z.string() }),
]);

const CompletionRow = z
  .object({
    owner_id: OwnerIdText,
    id: CompletionIdText,
    week_id: WeekIdText,
    objective_id: ObjectiveIdText,
    title: z.string(),
    kind,
    counts_as_ableton: flag,
    completed_at: z.iso.datetime().transform((text) => new Date(text)),
    note: z.string().nullable(),
    proofs: json(nonEmpty(StoredProof)),
  })
  .transform(
    ({ owner_id, week_id, objective_id, counts_as_ableton, completed_at, ...row }): Completion => ({
      ...row,
      ownerId: owner_id,
      weekId: week_id,
      objectiveId: objective_id,
      countsAsAbleton: counts_as_ableton,
      completedAt: completed_at,
    }),
  );

/** Keeps the data in one SQLite file, or in memory with `:memory:`. */
export class SqliteRepository implements Repository {
  readonly #db: DatabaseSync;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.#migrate();
  }

  close(): void {
    this.#db.close();
  }

  roadmap(owner: OwnerId): Promise<Roadmap> {
    return this.#run(() => ({
      milestones: this.#rows(MilestoneRow, "SELECT * FROM milestones WHERE owner_id = ? ORDER BY position", owner),
      objectives: this.#rows(ObjectiveRow, "SELECT * FROM objectives WHERE owner_id = ? ORDER BY position", owner),
    }));
  }

  weeks(owner: OwnerId): Promise<readonly Week[]> {
    return this.#run(() => this.#rows(WeekRow, "SELECT * FROM weeks WHERE owner_id = ? ORDER BY id", owner));
  }

  completions(owner: OwnerId): Promise<readonly Completion[]> {
    const sql = "SELECT * FROM completions WHERE owner_id = ? ORDER BY completed_at, rowid";
    return this.#run(() => this.#rows(CompletionRow, sql, owner));
  }

  addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean> {
    return this.#transaction(() => {
      if (this.#db.prepare("SELECT 1 FROM objectives WHERE owner_id = ? LIMIT 1").get(owner) !== undefined) return false;
      for (const each of roadmap.milestones) {
        this.#write("INSERT INTO milestones (owner_id, id, title, note, position) VALUES (?, ?, ?, ?, ?)", [
          owner, each.id, each.title, each.note, each.position,
        ]);
      }
      for (const each of roadmap.objectives) {
        this.#write(
          `INSERT INTO objectives (owner_id, id, title, kind, size, accepted_proofs, counts_as_ableton, progress, optional,
             milestone_id, prerequisites, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            owner, each.id, each.title, each.kind, each.size, JSON.stringify(each.acceptedProofs),
            Number(each.countsAsAbleton), each.progress, Number(each.optional), each.milestoneId,
            JSON.stringify(each.prerequisites), each.position,
          ],
        );
      }
      return true;
    });
  }

  startWeek(week: OpenWeek, ended: readonly (MissedWeek | WonWeek)[]): Promise<void> {
    return this.#transaction(() => {
      for (const each of ended) {
        this.#write(
          `INSERT INTO weeks (owner_id, id, menu, status, won_by) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT DO UPDATE SET status = excluded.status, won_by = excluded.won_by WHERE status = 'open'`,
          [each.ownerId, each.id, JSON.stringify(each.menu), each.status, winner(each)],
        );
      }
      this.#write("INSERT INTO weeks (owner_id, id, menu, status) VALUES (?, ?, ?, 'open') ON CONFLICT DO NOTHING", [
        week.ownerId, week.id, JSON.stringify(week.menu),
      ]);
    });
  }

  replaceMenu(week: Week, menu: readonly ObjectiveId[]): Promise<"saved" | "changed_elsewhere"> {
    return this.#run(() => {
      const changes = this.#write("UPDATE weeks SET menu = ? WHERE owner_id = ? AND id = ? AND menu = ? AND status = ?", [
        JSON.stringify(menu), week.ownerId, week.id, JSON.stringify(week.menu), week.status,
      ]);
      return changes === 1 ? "saved" : "changed_elsewhere";
    });
  }

  renameObjective(owner: OwnerId, objective: ObjectiveId, title: string): Promise<boolean> {
    return this.#run(
      () => this.#write("UPDATE objectives SET title = ? WHERE owner_id = ? AND id = ?", [title, owner, objective]) === 1,
    );
  }

  recordCompletion(
    before: { readonly week: Week; readonly objective: Objective },
    { completion, week, objective }: Completed,
  ): Promise<"saved" | "changed_elsewhere"> {
    return this.#transaction(() => {
      const weekChanges = this.#write(
        "UPDATE weeks SET status = ?, won_by = ? WHERE owner_id = ? AND id = ? AND status = ? AND menu = ?",
        [week.status, winner(week), week.ownerId, week.id, before.week.status, JSON.stringify(before.week.menu)],
      );
      const objectiveChanges = this.#write(
        "UPDATE objectives SET progress = ? WHERE owner_id = ? AND id = ? AND progress = ?",
        [objective.progress, objective.ownerId, objective.id, before.objective.progress],
      );
      if (weekChanges !== 1 || objectiveChanges !== 1) throw new ChangedElsewhere();
      this.#write(
        `INSERT INTO completions (owner_id, id, week_id, objective_id, title, kind, counts_as_ableton, completed_at, note, proofs)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          completion.ownerId, completion.id, completion.weekId, completion.objectiveId, completion.title, completion.kind,
          Number(completion.countsAsAbleton), completion.completedAt.toISOString(), completion.note,
          JSON.stringify(completion.proofs),
        ],
      );
      return "saved" as const;
    }).catch((error: unknown) => {
      if (error instanceof ChangedElsewhere) return "changed_elsewhere";
      throw error;
    });
  }

  #migrate(): void {
    const { user_version: version } = z.object({ user_version: z.int() }).parse(this.#db.prepare("PRAGMA user_version").get());
    if (version > migrations.length) throw new Error("This database was made by a newer version of the app");
    for (const [index, sql] of migrations.entries()) {
      if (index >= version) this.#db.exec(`BEGIN; ${sql} PRAGMA user_version = ${index + 1}; COMMIT;`);
    }
  }

  #rows<T>(schema: z.ZodType<T>, sql: string, ...values: SQLInputValue[]): readonly T[] {
    return this.#db.prepare(sql).all(...values).map((row) => schema.parse(row));
  }

  #write(sql: string, values: readonly SQLInputValue[]): number {
    return Number(this.#db.prepare(sql).run(...values).changes);
  }

  /** SQLite answers at once. The port is asynchronous because D1 isn't. */
  #run<T>(work: () => T): Promise<T> {
    return new Promise((resolve) => {
      resolve(work());
    });
  }

  #transaction<T>(work: () => T): Promise<T> {
    return this.#run(() => {
      this.#db.exec("BEGIN IMMEDIATE");
      try {
        const result = work();
        this.#db.exec("COMMIT");
        return result;
      } catch (error) {
        if (this.#db.isTransaction) this.#db.exec("ROLLBACK");
        throw error;
      }
    });
  }
}

class ChangedElsewhere extends Error {}

function winner(week: Week): string | null {
  return week.status === "won" ? week.wonBy : null;
}
