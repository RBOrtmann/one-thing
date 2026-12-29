import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, expect, test } from "vitest";
import { OwnerIdText, seedRoadmap } from "../src/index.ts";
import { SqliteRepository } from "../src/local.ts";
import { repositoryContract } from "./repository-contract.ts";

const folder = mkdtempSync(join(tmpdir(), "one-thing-"));
afterAll(() => {
  rmSync(folder, { recursive: true });
});

repositoryContract("SQLite", () => Promise.resolve(new SqliteRepository(":memory:")));

const owner = OwnerIdText.parse("me");

test("keeps the data after closing and opening the file again", async () => {
  const path = join(folder, "kept.sqlite");
  const first = new SqliteRepository(path);
  await first.addRoadmap(owner, seedRoadmap(owner));
  first.close();
  const second = new SqliteRepository(path);
  expect(await second.read(owner)).toMatchObject(seedRoadmap(owner));
  second.close();
});

/** Takes a database back to version 2, with the roadmap in the order it had then. */
function makeOld(path: string): void {
  const db = new DatabaseSync(path);
  const setup = `'artist-name', 'soundcloud-profile', 'artist-email', 'check-spotify-names', 'search-name', 'claim-handles',
    'compare-distributors', 'create-distributor-account', 'save-covers', 'pick-colors', 'text-logo', 'texture-photos',
    'make-profile-images', 'shortlist-designers'`;
  db.exec(`
    DROP TABLE rests;
    DROP TABLE devices;
    DROP TABLE shares;
    DROP TABLE tracks;
    DROP TABLE spinners;
    ALTER TABLE objectives DROP COLUMN track_id;
    ALTER TABLE objectives DROP COLUMN track_step;
    ALTER TABLE objectives DROP COLUMN removed;
    ALTER TABLE owners DROP COLUMN reminded_on;
    UPDATE milestones SET position = 1 WHERE id = 'become-releasable';
    UPDATE milestones SET position = 2 WHERE id = 'publish-on-soundcloud';
    UPDATE objectives SET position = position - 2 WHERE id IN (${setup});
    UPDATE objectives SET position = 15, milestone_id = 'publish-on-soundcloud' WHERE id = 'refresh-soundcloud';
    UPDATE objectives SET position = 16 WHERE id = 'short-original';
    UPDATE objectives SET position = 17 WHERE id = 'publish-short-original';
    UPDATE objectives SET title = 'Mine', progress = 'done' WHERE id = 'check-spotify-names';
    PRAGMA user_version = 2;
  `);
  db.close();
}

test("moves the SoundCloud release to the front of a roadmap from before, and keeps what I changed", async () => {
  const path = join(folder, "old.sqlite");
  const fresh = new SqliteRepository(path);
  await fresh.addRoadmap(owner, seedRoadmap(owner));
  fresh.close();
  makeOld(path);
  const upgraded = new SqliteRepository(path);
  const { milestones, objectives } = await upgraded.read(owner);
  upgraded.close();
  const seed = seedRoadmap(owner);
  expect(milestones).toEqual(seed.milestones);
  expect(objectives).toEqual(
    seed.objectives.map((each) => (each.id === "check-spotify-names" ? { ...each, title: "Mine", progress: "done" } : each)),
  );
});

test("refuses a row that breaks the rules instead of passing it on", async () => {
  const path = join(folder, "damaged.sqlite");
  const repository = new SqliteRepository(path);
  await repository.addRoadmap(owner, seedRoadmap(owner));
  const db = new DatabaseSync(path);
  db.exec("UPDATE objectives SET kind = 'nap' WHERE id = 'new-idea'");
  db.close();
  await expect(repository.read(owner)).rejects.toThrow(/kind/);
  repository.close();
});

test("refuses a database from a newer version of the app", () => {
  const path = join(folder, "newer.sqlite");
  const db = new DatabaseSync(path);
  db.exec("PRAGMA user_version = 999");
  db.close();
  expect(() => new SqliteRepository(path)).toThrow(/newer version/);
});
