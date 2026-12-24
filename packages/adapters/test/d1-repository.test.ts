import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { afterAll, beforeAll, expect, test } from "vitest";
import { D1Repository, OwnerIdText, seedRoadmap, type D1 } from "../src/index.ts";
import { repositoryContract } from "./repository-contract.ts";

// Cloudflare's own local runtime, so these run against the real D1 and not a copy of its behavior.
const names = Array.from({ length: 40 }, (_, index) => `DB${index}`);
const runtime = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: "export default { fetch: () => new Response(null) }",
  compatibilityDate: "2026-12-01",
  d1Databases: names,
}));
beforeAll(async () => {
  await runtime.ready;
});
afterAll(async () => {
  await runtime.dispose();
});

let used = 0;
async function emptyDatabase(): Promise<D1> {
  const name = names[used];
  if (name === undefined) throw new Error("Add more databases to the list");
  used += 1;
  return runtime.getD1Database(name);
}

repositoryContract("D1", async () => D1Repository.open(await emptyDatabase()));

const owner = OwnerIdText.parse("me");
const roadmap = seedRoadmap(owner);

test("keeps the data when the app starts again", async () => {
  const db = await emptyDatabase();
  await (await D1Repository.open(db)).addRoadmap(owner, roadmap);
  expect(await (await D1Repository.open(db)).read(owner)).toMatchObject(roadmap);
});

test("can start twice at the same moment on an empty database", async () => {
  const db = await emptyDatabase();
  const [first, second] = await Promise.all([D1Repository.open(db), D1Repository.open(db)]);
  const added = await Promise.all([first.addRoadmap(owner, roadmap), second.addRoadmap(owner, roadmap)]);
  expect(added.toSorted()).toEqual([false, true]);
  expect(await second.read(owner)).toMatchObject(roadmap);
});

test("refuses a row that breaks the rules instead of passing it on", async () => {
  const db = await emptyDatabase();
  const repository = await D1Repository.open(db);
  await repository.addRoadmap(owner, roadmap);
  await db.batch([db.prepare("UPDATE objectives SET kind = 'nap' WHERE id = 'new-idea'")]);
  await expect(repository.read(owner)).rejects.toThrow(/kind/);
});

test("refuses a database from a newer version of the app", async () => {
  const db = await emptyDatabase();
  await D1Repository.open(db);
  await db.batch([db.prepare("INSERT INTO upgrades (version) VALUES (999)")]);
  await expect(D1Repository.open(db)).rejects.toThrow(/newer version/);
});
