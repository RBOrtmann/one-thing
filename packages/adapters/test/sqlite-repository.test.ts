import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, expect, test } from "vitest";
import { OwnerIdText, seedRoadmap, SqliteRepository } from "../src/index.ts";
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
