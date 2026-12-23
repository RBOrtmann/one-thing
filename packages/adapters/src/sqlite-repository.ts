import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import {
  isFileProof, trackSteps, type Changes, type Completion, type FileProof, type Milestone, type Objective, type OwnerId, type Proof,
  type Records, type Repository, type Roadmap, type Track, type Week,
} from "@one-thing/domain";
import { z } from "zod";
import {
  CompletionIdText, FileRefText, MilestoneIdText, ObjectiveIdText, OwnerIdText, TrackIdText, WebLinkText, WeekIdText,
} from "./parsing.ts";

/** Each entry upgrades the database by one version. Never edit one that has been released: add another. */
const migrations = [
  `
  CREATE TABLE owners (id TEXT NOT NULL PRIMARY KEY, version INTEGER NOT NULL) STRICT;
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
    owner_id TEXT NOT NULL, id TEXT NOT NULL, menu TEXT NOT NULL, offered TEXT NOT NULL,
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
  `
  CREATE TABLE uploads (
    owner_id TEXT NOT NULL, file TEXT NOT NULL, proof TEXT NOT NULL, PRIMARY KEY (owner_id, file)
  ) STRICT;
  `,
  // Tracks. Also moves the first SoundCloud release to the front of a roadmap that was loaded before it moved.
  // Titles, progress and history stay as they are.
  `
  CREATE TABLE tracks (
    owner_id TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('original', 'remix')),
    status TEXT NOT NULL CHECK (status IN ('current', 'set_aside', 'released')),
    PRIMARY KEY (owner_id, id)
  ) STRICT;
  CREATE UNIQUE INDEX one_current_track ON tracks (owner_id) WHERE status = 'current';
  ALTER TABLE objectives ADD COLUMN track_id TEXT;
  ALTER TABLE objectives ADD COLUMN track_step TEXT;
  UPDATE objectives SET track_step = CASE id
    WHEN 'short-original' THEN 'arrange'
    WHEN 'publish-short-original' THEN 'publish'
    WHEN 'complete-arrangement' THEN 'arrange'
    WHEN 'mix-original' THEN 'mix'
    WHEN 'export-master' THEN 'master'
  END;
  UPDATE milestones SET position = CASE id WHEN 'publish-on-soundcloud' THEN 1 ELSE 2 END
    WHERE id IN ('publish-on-soundcloud', 'become-releasable');
  UPDATE objectives SET milestone_id = 'become-releasable' WHERE id = 'refresh-soundcloud';
  UPDATE objectives SET position = CASE id
    WHEN 'short-original' THEN 1
    WHEN 'publish-short-original' THEN 2
    WHEN 'artist-name' THEN 3
    WHEN 'soundcloud-profile' THEN 4
    WHEN 'artist-email' THEN 5
    WHEN 'check-spotify-names' THEN 6
    WHEN 'search-name' THEN 7
    WHEN 'claim-handles' THEN 8
    WHEN 'compare-distributors' THEN 9
    WHEN 'create-distributor-account' THEN 10
    WHEN 'save-covers' THEN 11
    WHEN 'pick-colors' THEN 12
    WHEN 'text-logo' THEN 13
    WHEN 'texture-photos' THEN 14
    WHEN 'make-profile-images' THEN 15
    WHEN 'shortlist-designers' THEN 16
    WHEN 'refresh-soundcloud' THEN 17
  END
    WHERE id IN ('short-original', 'publish-short-original', 'artist-name', 'soundcloud-profile', 'artist-email', 'check-spotify-names', 'search-name', 'claim-handles', 'compare-distributors', 'create-distributor-account', 'save-covers', 'pick-colors', 'text-logo', 'texture-photos', 'make-profile-images', 'shortlist-designers', 'refresh-soundcloud');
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
    track_id: TrackIdText.nullable(),
    track_step: z.enum(trackSteps).nullable(),
  })
  .transform(
    ({ owner_id, accepted_proofs, counts_as_ableton, milestone_id, track_id, track_step, ...row }): Objective => ({
      ...row,
      ownerId: owner_id,
      acceptedProofs: accepted_proofs,
      countsAsAbleton: counts_as_ableton,
      milestoneId: milestone_id,
      trackId: track_id,
      trackStep: track_step,
    }),
  );

const TrackRow = z
  .object({
    owner_id: OwnerIdText,
    id: TrackIdText,
    title: z.string(),
    kind: z.enum(["original", "remix"]),
    status: z.enum(["current", "set_aside", "released"]),
  })
  .transform(({ owner_id, ...row }): Track => ({ ...row, ownerId: owner_id }));

const weekColumns = { owner_id: OwnerIdText, id: WeekIdText, menu: idList, offered: idList };
const WeekRow = z
  .discriminatedUnion("status", [
    z.object({ status: z.literal("open"), won_by: z.null(), ...weekColumns }),
    z.object({ status: z.literal("won"), won_by: CompletionIdText, ...weekColumns }),
    z.object({ status: z.literal("missed"), won_by: z.null(), ...weekColumns }),
  ])
  .transform((row): Week => {
    const details = { id: row.id, ownerId: row.owner_id, menu: row.menu, offered: row.offered };
    return row.status === "won"
      ? { status: "won", wonBy: row.won_by, ...details }
      : { status: row.status, ...details };
  });

const storedFile = { file: FileRefText, originalName: z.string(), size: z.int().nonnegative() };
const StoredFileProof = z.discriminatedUnion("type", [
  z.object({ type: z.literal("audio"), waveform: z.array(z.int().min(0).max(100)).readonly().nullable(), ...storedFile }),
  z.object({ type: z.literal("archive"), entries: z.array(z.string()).readonly(), ...storedFile }),
  z.object({ type: z.literal("document"), ...storedFile }),
]);
const StoredProof: z.ZodType<Proof> = z.discriminatedUnion("type", [
  StoredFileProof,
  z.object({ type: z.literal("link"), url: WebLinkText }),
  z.object({ type: z.literal("note"), text: z.string() }),
]);

const UploadRow = z.object({ proof: json(StoredFileProof) }).transform((row): FileProof => row.proof);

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
    this.#db = new DatabaseSync(path, { timeout: 5000 });
    this.#db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.#migrate();
  }

  close(): void {
    this.#db.close();
  }

  read(owner: OwnerId): Promise<Records> {
    return this.#transaction(() => ({
      version: this.#version(owner),
      milestones: this.#rows(MilestoneRow, "SELECT * FROM milestones WHERE owner_id = ? ORDER BY position", owner),
      objectives: this.#rows(ObjectiveRow, "SELECT * FROM objectives WHERE owner_id = ? ORDER BY position", owner),
      weeks: this.#rows(WeekRow, "SELECT * FROM weeks WHERE owner_id = ? ORDER BY id", owner),
      completions: this.#rows(CompletionRow, "SELECT * FROM completions WHERE owner_id = ? ORDER BY completed_at, rowid", owner),
      tracks: this.#rows(TrackRow, "SELECT * FROM tracks WHERE owner_id = ? ORDER BY rowid", owner),
      uploads: this.#rows(UploadRow, "SELECT proof FROM uploads WHERE owner_id = ? ORDER BY rowid", owner),
    }));
  }

  addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean> {
    return this.#transaction(() => {
      if (this.#version(owner) !== 0) return false;
      this.#write("INSERT INTO owners (id, version) VALUES (?, 1)", [owner]);
      for (const each of roadmap.milestones) {
        this.#write("INSERT INTO milestones (owner_id, id, title, note, position) VALUES (?, ?, ?, ?, ?)", [
          owner, each.id, each.title, each.note, each.position,
        ]);
      }
      for (const each of roadmap.objectives) this.#saveObjective(owner, each);
      return true;
    });
  }

  save(owner: OwnerId, version: number, changes: Changes): Promise<"saved" | "changed_elsewhere"> {
    return this.#transaction(() => {
      if (this.#version(owner) !== version) return "changed_elsewhere";
      this.#write("UPDATE owners SET version = version + 1 WHERE id = ?", [owner]);
      for (const each of changes.tracks ?? []) {
        this.#write(
          `INSERT INTO tracks (owner_id, id, title, kind, status) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (owner_id, id) DO UPDATE SET title = excluded.title, kind = excluded.kind, status = excluded.status`,
          [owner, each.id, each.title, each.kind, each.status],
        );
      }
      for (const each of changes.objectives ?? []) this.#saveObjective(owner, each);
      for (const each of changes.weeks ?? []) {
        this.#write(
          `INSERT INTO weeks (owner_id, id, menu, offered, status, won_by) VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT DO UPDATE SET menu = excluded.menu, offered = excluded.offered, status = excluded.status,
               won_by = excluded.won_by`,
          [
            owner, each.id, JSON.stringify(each.menu), JSON.stringify(each.offered), each.status,
            each.status === "won" ? each.wonBy : null,
          ],
        );
      }
      if (changes.upload !== undefined) {
        this.#write("INSERT INTO uploads (owner_id, file, proof) VALUES (?, ?, ?)", [
          owner, changes.upload.file, JSON.stringify(changes.upload),
        ]);
      }
      if (changes.completion !== undefined) this.#addCompletion(owner, changes.completion);
      return "saved";
    });
  }

  #version(owner: OwnerId): number {
    const row = this.#db.prepare("SELECT version FROM owners WHERE id = ?").get(owner);
    return row === undefined ? 0 : z.object({ version: z.int().positive() }).parse(row).version;
  }

  #saveObjective(owner: OwnerId, each: Objective): void {
    this.#write(
      `INSERT INTO objectives (owner_id, id, title, kind, size, accepted_proofs, counts_as_ableton, progress, optional,
         milestone_id, prerequisites, position, track_id, track_step) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT DO UPDATE SET title = excluded.title, kind = excluded.kind, size = excluded.size,
           accepted_proofs = excluded.accepted_proofs, counts_as_ableton = excluded.counts_as_ableton,
           progress = excluded.progress, optional = excluded.optional, milestone_id = excluded.milestone_id,
           prerequisites = excluded.prerequisites, position = excluded.position, track_id = excluded.track_id,
           track_step = excluded.track_step`,
      [
        owner, each.id, each.title, each.kind, each.size, JSON.stringify(each.acceptedProofs), Number(each.countsAsAbleton),
        each.progress, Number(each.optional), each.milestoneId, JSON.stringify(each.prerequisites), each.position,
        each.trackId, each.trackStep,
      ],
    );
  }

  #addCompletion(owner: OwnerId, each: Completion): void {
    this.#write(
      `INSERT INTO completions (owner_id, id, week_id, objective_id, title, kind, counts_as_ableton, completed_at, note, proofs)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        owner, each.id, each.weekId, each.objectiveId, each.title, each.kind, Number(each.countsAsAbleton),
        each.completedAt.toISOString(), each.note, JSON.stringify(each.proofs),
      ],
    );
    for (const proof of each.proofs) {
      if (isFileProof(proof)) this.#write("DELETE FROM uploads WHERE owner_id = ? AND file = ?", [owner, proof.file]);
    }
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

  #write(sql: string, values: readonly SQLInputValue[]): void {
    this.#db.prepare(sql).run(...values);
  }

  /** SQLite answers at once. The port is asynchronous because D1 isn't. */
  #transaction<T>(work: () => T): Promise<T> {
    return new Promise((resolve) => {
      this.#db.exec("BEGIN IMMEDIATE");
      try {
        const result = work();
        this.#db.exec("COMMIT");
        resolve(result);
      } catch (error) {
        if (this.#db.isTransaction) this.#db.exec("ROLLBACK");
        throw error;
      }
    });
  }
}
