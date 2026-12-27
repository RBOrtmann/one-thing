import { DatabaseSync } from "node:sqlite";
import type { Changes, OwnerId, Records, Repository, Roadmap, SharedCompletion, ShareId } from "@one-thing/domain";
import { z } from "zod";
import { migrations } from "./migrations.ts";
import { insertRoadmap, readRecords, readShare, readVersion, recordsFrom, saveChanges, sharedFrom, versionFrom, type Statement } from "./rows.ts";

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
    return this.#transaction(() => recordsFrom(readRecords(owner).map((each) => this.#rows(each))));
  }

  addRoadmap(owner: OwnerId, roadmap: Roadmap): Promise<boolean> {
    return this.#transaction(() => {
      if (this.#version(owner) !== 0) return false;
      this.#write(insertRoadmap(owner, roadmap));
      return true;
    });
  }

  save(owner: OwnerId, version: number, changes: Changes): Promise<"saved" | "changed_elsewhere"> {
    return this.#transaction(() => {
      if (this.#version(owner) !== version) return "changed_elsewhere";
      this.#write(saveChanges(owner, changes));
      return "saved";
    });
  }

  readShared(id: ShareId): Promise<SharedCompletion | null> {
    return this.#transaction(() => sharedFrom(this.#rows(readShare(id))));
  }

  #version(owner: OwnerId): number {
    return versionFrom(this.#rows(readVersion(owner)));
  }

  #migrate(): void {
    const { user_version: version } = z.object({ user_version: z.int() }).parse(this.#db.prepare("PRAGMA user_version").get());
    if (version > migrations.length) throw new Error("This database was made by a newer version of the app");
    for (const [index, sql] of migrations.entries()) {
      if (index >= version) this.#db.exec(`BEGIN; ${sql} PRAGMA user_version = ${index + 1}; COMMIT;`);
    }
  }

  #rows({ sql, values }: Statement): readonly unknown[] {
    return this.#db.prepare(sql).all(...values);
  }

  #write(statements: readonly Statement[]): void {
    for (const { sql, values } of statements) this.#db.prepare(sql).run(...values);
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
