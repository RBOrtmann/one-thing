import {
  completeWithProof, getThisWeek, menuObjectives, sendReminder, uploadFile, type Nudge, type ObjectiveId, type ProofDependencies, type Week,
} from "@one-thing/domain";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, expect, test } from "vitest";
import { DeviceAddressText, FakeClock, listArchive, OwnerIdText, randomIds, seedRoadmap, TimeZoneText } from "../src/index.ts";
import { LocalProofStorage, SqliteRepository } from "../src/local.ts";
import { bytes } from "./proof-storage-contract.ts";
import { must } from "./repository-contract.ts";

const owner = OwnerIdText.parse("me");
const phone = DeviceAddressText.parse("https://web.push.apple.com/phone");
const mac = DeviceAddressText.parse("https://web.push.apple.com/mac");
const folder = mkdtempSync(join(tmpdir(), "one-thing-reminders-"));
let clock: FakeClock;
let deps: ProofDependencies;

const thursday = "2027-01-07T23:00:00Z"; // 6 PM in New York
const sunday = "2027-01-10T23:00:00Z";

beforeEach(async () => {
  const repository = new SqliteRepository(":memory:");
  await repository.addRoadmap(owner, seedRoadmap(owner));
  clock = new FakeClock("2027-01-05T15:00:00Z"); // a Tuesday
  deps = {
    repository, clock, listArchive, ids: randomIds, storage: new LocalProofStorage(folder),
    timeZone: TimeZoneText.parse("America/New_York"),
  };
});
afterAll(() => {
  rmSync(folder, { recursive: true });
});

const look = async () => must(await getThisWeek(deps, owner));
const read = () => deps.repository.read(owner);
const signUp = async (...addresses: (typeof phone)[]) => {
  for (const address of addresses) {
    await deps.repository.save(owner, (await read()).version, { device: { ownerId: owner, address, publicKey: "key", secret: "secret" } });
  }
};
/** Runs the hourly check, with devices that answer as told. */
const check = async (at: string, answer: (address: string) => "sent" | "gone" | "failed" = () => "sent") => {
  clock.set(at);
  const sent: { to: string; nudge: Nudge }[] = [];
  await sendReminder({ ...deps, notifier: {
    send: (device, nudge) => {
      sent.push({ to: device.address, nudge });
      return Promise.resolve(answer(device.address));
    },
  } }, owner);
  return sent;
};
const complete = async (objectiveId: ObjectiveId) => {
  const { file } = must(await uploadFile(deps, owner, { name: "a.mp3", size: 3, content: bytes("ID3") }));
  must(await completeWithProof(deps, owner, { objectiveId, note: "", proofs: [{ type: "upload", file, waveform: null }] }));
};
const changeWeek = async (change: (week: Week) => Week) => {
  const { version, weeks } = await read();
  await deps.repository.save(owner, version, { weeks: weeks.map(change) });
};

test("Thursday brings the menu at 6 PM, once, on every device", async () => {
  await signUp(phone, mac);
  const { menu } = await look();
  expect(await check("2027-01-06T23:00:00Z")).toEqual([]);
  expect(await check("2027-01-07T22:59:00Z")).toEqual([]);
  const sent = await check(thursday);
  expect(sent.map((each) => each.to).toSorted()).toEqual([mac, phone]);
  expect(sent[0]?.nudge).toEqual({
    rest: null, title: "What’s your one thing this week?", body: menu.map((each) => each.title).join("\n"), hours: 24,
  });
  expect(await check("2027-01-08T00:00:00Z")).toEqual([]);
  expect(await check("2027-01-08T23:00:00Z")).toEqual([]);
});

test("Sunday suggests the tiny objective, also after Thursday's reminder", async () => {
  await signUp(phone);
  const tiny = (await look()).menu.find((each) => each.objective.size === "tiny");
  await check(thursday);
  expect((await check(sunday)).map((each) => each.nudge)).toEqual([
    { rest: null, title: "There’s still time to win this week", body: `“${tiny?.title ?? ""}” takes 20 minutes or less.`, hours: 5 },
  ]);
  expect(await check("2027-01-11T00:00:00Z")).toEqual([]);
});

test("a Sunday reminder can't reach a device after midnight, however late it was sent", async () => {
  await signUp(phone);
  expect((await check("2027-01-11T02:59:00Z")).map((each) => each.nudge.hours)).toEqual([2]); // 9:59 PM
});

test("nothing comes once the week is won", async () => {
  await signUp(phone);
  const ableton = (await look()).menu.find((each) => each.objective.kind === "ableton");
  if (ableton === undefined) throw new Error("expected an Ableton objective");
  await complete(ableton.objective.id);
  expect((await look()).week.status).toBe("won");
  expect(await check(thursday)).toEqual([]);
  expect(await check(sunday)).toEqual([]);
});

test("a week I haven't looked at yet is started, so there is a menu to send", async () => {
  await signUp(phone);
  expect((await read()).weeks).toEqual([]);
  const [sent] = await check(thursday);
  expect((await read()).weeks.map((each) => each.id)).toEqual(["2027-W01"]);
  expect(sent?.nudge.body).toBe((await look()).menu.map((each) => each.title).join("\n"));
});

test("only what can still win is suggested", async () => {
  await signUp(phone);
  clock.set("2027-01-19T15:00:00Z"); // January needs an Ableton win from every week it has left
  const { standing, onTheSide, menu } = await look();
  const [side] = onTheSide;
  const last = menu.at(-1);
  if (side === undefined || last === undefined) throw new Error("expected a setup task and a menu");
  expect(standing.mode).toBe("ableton_only");
  // As if the setup task had been on the menu since before that was so.
  await changeWeek((week) => week.id === "2027-W03" ? { ...week, menu: [side.id, ...week.menu] } : week);
  expect((await check("2027-01-21T23:00:00Z"))[0]?.nudge.body).toBe(menu.map((each) => each.title).join("\n"));
});

test("without a tiny objective, Sunday suggests another one", async () => {
  await signUp(phone);
  await look();
  const records = await read();
  const [week] = records.weeks;
  const normal = week === undefined ? [] : menuObjectives(week, records).filter((each) => each.size === "normal");
  await changeWeek((each) => ({ ...each, menu: normal.map(({ id }) => id) }));
  expect((await check(sunday))[0]?.nudge.body).toBe(`“${normal[0]?.title ?? ""}” would win it.`);
});

test("a long title is cut short, so the message stays small enough to send", async () => {
  await signUp(phone);
  await look();
  const { version, objectives } = await read();
  await deps.repository.save(owner, version, { objectives: objectives.map((each) => ({ ...each, title: "é".repeat(200) })) });
  const line = `${"é".repeat(119)}…`;
  expect((await check(thursday))[0]?.nudge.body.split("\n")).toEqual((await look()).menu.map(() => line));
});

test("a reminder is tried again until a device takes it, but not at night", async () => {
  await signUp(phone);
  expect(await check(thursday, () => "failed")).toHaveLength(1);
  expect(await check("2027-01-08T02:00:00Z", () => "failed")).toHaveLength(1);
  expect(await check("2027-01-08T03:00:00Z")).toEqual([]);
  // Friday is too late for it. Sunday has its own.
  expect(await check("2027-01-08T23:00:00Z")).toEqual([]);
  expect(await check(sunday)).toHaveLength(1);
});

test("a device that is gone is forgotten, and doesn't count as reminded", async () => {
  await signUp(phone);
  expect(await check(thursday, () => "gone")).toHaveLength(1);
  expect((await read()).devices).toEqual([]);
  await signUp(mac);
  expect(await check("2027-01-08T00:00:00Z")).toHaveLength(1);
  expect(await check("2027-01-08T01:00:00Z")).toEqual([]);
});

test("without a device, nothing is sent or changed", async () => {
  const { version } = await read();
  expect(await check(thursday)).toEqual([]);
  expect((await read()).version).toBe(version);
});

test("it keeps to 6 PM after the clocks change", async () => {
  await signUp(phone);
  expect(await check("2027-03-18T21:00:00Z")).toEqual([]);
  expect(await check("2027-03-18T22:00:00Z")).toHaveLength(1);
});
