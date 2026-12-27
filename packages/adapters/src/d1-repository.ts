import type { Changes, OwnerId, Records, Repository, Roadmap, SharedCompletion, ShareId } from "@one-thing/domain";
import { z } from "zod";
import { migrations } from "./migrations.ts";
import { insertRoadmap, readRecords, readShare, readVersion, recordsFrom, saveChanges, sharedFrom, versionFrom, type Statement } from "./rows.ts";

type D1Statement = { bind(...values: unknown[]): D1Statement };
/** The part of Cloudflare's D1 database that this adapter uses. */
export type D1 = {
  prepare(sql: string): D1Statement;
  /** Runs everything together or, if one statement fails, nothing. */
  batch(statements: D1Statement[]): Promise<{ readonly results: unknown[] }[]>;
};

/** Stops a batch unless the owner is still at this version. A version can't be null, so the insert fails. */
const requireVersion = (owner: OwnerId, version: number): Statement => ({
  sql: "INSERT INTO owners (id, version) SELECT ?, NULL WHERE NOT EXISTS (SELECT 1 FROM owners WHERE id = ? AND version = ?)",
  values: [owner, owner, version],
});

/** Remembers who saved last, so a save whose answer got lost can still be recognized. */
const signSave = (owner: OwnerId, id: string): Statement => ({
  sql: "INSERT INTO last_saves (owner_id, id) VALUES (?, ?) ON CONFLICT (owner_id) DO UPDATE SET id = excluded.id",
  values: [owner, id],
});

/** Keeps the data in Cloudflare D1. */
export class D1Repository implements Repository {
  readonly #db: D1;

  private constructor(db: D1) {
    this.#db = db;
  }

  /** Brings the database up to date first. */
  static async open(db: D1): Promise<D1Repository> {
    const repository = new D1Repository(db);
    await repository.#migrate();
    return repository;
  }

  async read(owner: OwnerId): Promise<Records> {
    return recordsFrom(await this.#run(readRecords(owner)));
  }

  async addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean> {
    if ((await this.#version(owner)) !== 0) return false;
    try {
      await this.#run(insertRoadmap(owner, roadmap));
      return true;
    } catch (error) {
      if ((await this.#version(owner)) !== 0) return false;
      throw error;
    }
  }

  async save(owner: OwnerId, version: number, changes: Changes): Promise<"saved" | "changed_elsewhere"> {
    const id = crypto.randomUUID();
    try {
      await this.#run([requireVersion(owner, version), signSave(owner, id), ...saveChanges(owner, changes)]);
      return "saved";
    } catch (error) {
      if (await this.#isLastSave(owner, id)) return "saved";
      if ((await this.#version(owner)) !== version) return "changed_elsewhere";
      throw error;
    }
  }

  async readShared(id: ShareId): Promise<SharedCompletion | null> {
    const [rows = []] = await this.#run([readShare(id)]);
    return sharedFrom(rows);
  }

  async #isLastSave(owner: OwnerId, id: string): Promise<boolean> {
    const [rows = []] = await this.#run([{ sql: "SELECT id FROM last_saves WHERE owner_id = ? AND id = ?", values: [owner, id] }]);
    return rows.length > 0;
  }

  async #version(owner: OwnerId): Promise<number> {
    const [rows = []] = await this.#run([readVersion(owner)]);
    return versionFrom(rows);
  }

  /** D1 has no `user_version` to set, so a table remembers which upgrades have run. Only D1 needs these two tables. */
  async #migrate(): Promise<void> {
    await this.#run([
      { sql: "CREATE TABLE IF NOT EXISTS upgrades (version INTEGER NOT NULL PRIMARY KEY) STRICT", values: [] },
      { sql: "CREATE TABLE IF NOT EXISTS last_saves (owner_id TEXT NOT NULL PRIMARY KEY, id TEXT NOT NULL) STRICT", values: [] },
    ]);
    const version = await this.#schemaVersion();
    if (version > migrations.length) throw new Error("This database was made by a newer version of the app");
    for (const [index, sql] of migrations.entries()) {
      if (index < version) continue;
      const statements = sql.split(";").filter((each) => each.trim() !== "").map((each) => ({ sql: each, values: [] }));
      try {
        // The upgrade and its record succeed or fail together, so two starts at once can't both apply it.
        await this.#run([{ sql: "INSERT INTO upgrades (version) VALUES (?)", values: [index + 1] }, ...statements]);
      } catch (error) {
        if ((await this.#schemaVersion()) <= index) throw error;
      }
    }
  }

  async #schemaVersion(): Promise<number> {
    const [rows = []] = await this.#run([{ sql: "SELECT coalesce(max(version), 0) AS version FROM upgrades", values: [] }]);
    return z.object({ version: z.int() }).parse(rows[0]).version;
  }

  async #run(statements: readonly Statement[]): Promise<readonly (readonly unknown[])[]> {
    const answers = await this.#db.batch(statements.map(({ sql, values }) => this.#db.prepare(sql).bind(...values)));
    return answers.map((each) => each.results);
  }
}
