import {
  isFileProof, spinnerTypes, trackSteps, type Changes, type Completion, type Device, type FileProof, type Milestone, type Objective, type OwnerId, type Proof,
  type Records, type Rest, type Roadmap, type Share, type SharedCompletion, type ShareId, type Spinner, type Track, type Week,
} from "@one-thing/domain";
import { z } from "zod";
import {
  CompletionIdText, DeviceAddressText, FileRefText, LocalDateText, MilestoneIdText, ObjectiveIdText, OwnerIdText, RestIdText, ShareIdText, TrackIdText, WebLinkText, WeekIdText,
} from "./parsing.ts";

/** One SQL command with its values. SQLite and D1 run the same ones. */
export type Statement = { readonly sql: string; readonly values: readonly (string | number | null)[] };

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
    started_from: CompletionIdText.nullable(),
  })
  .transform(({ owner_id, started_from, ...row }): Track => ({ ...row, ownerId: owner_id, startedFrom: started_from }));

const restColumns = {
  owner_id: OwnerIdText, id: RestIdText, set_down_on: LocalDateText, back_on: LocalDateText, note: z.string().nullable(), nudged: flag,
};
const RestRow = z
  .union([
    z.object({ track_id: TrackIdText, completion_id: z.null(), title: z.null(), ...restColumns }),
    z.object({ track_id: z.null(), completion_id: CompletionIdText, title: z.string(), ...restColumns }),
  ])
  .transform((row): Rest => ({
    id: row.id,
    ownerId: row.owner_id,
    subject: row.track_id === null ? { type: "sketch", completion: row.completion_id, title: row.title } : { type: "track", track: row.track_id },
    setDownOn: row.set_down_on,
    backOn: row.back_on,
    note: row.note,
    nudged: row.nudged,
  }));

const DeviceRow = z
  .object({ owner_id: OwnerIdText, address: DeviceAddressText, public_key: z.string(), secret: z.string() })
  .transform(({ owner_id, public_key, ...row }): Device => ({ ...row, ownerId: owner_id, publicKey: public_key }));

const SpinnerRow = z
  .object({
    owner_id: OwnerIdText,
    type: z.enum(spinnerTypes),
    lists: json(z.object({
      ideas: nonEmpty(z.object({ name: z.string(), tempo: z.object({ slowest: z.int(), fastest: z.int() }).nullable() })),
      twists: nonEmpty(z.string()),
    })).nullable(),
    spin: json(z.object({
      day: LocalDateText, idea: z.string(), tempo: z.int().nullable(), twist: z.string(), isRespin: z.boolean(),
    })).nullable(),
  })
  .transform(({ owner_id, ...row }): Spinner => ({ ...row, ownerId: owner_id }));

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

const ShareRow = z
  .object({ owner_id: OwnerIdText, id: ShareIdText, completion_id: CompletionIdText })
  .transform(({ owner_id, completion_id, ...row }): Share => ({ ...row, ownerId: owner_id, completionId: completion_id }));

const SharedRow = z.object({ track_step: z.enum(trackSteps).nullable() });

export const readVersion = (owner: OwnerId): Statement => ({ sql: "SELECT version FROM owners WHERE id = ?", values: [owner] });

/** An owner nobody has saved anything for yet is at version 0. */
export function versionFrom(rows: readonly unknown[]): number {
  return rows[0] === undefined ? 0 : z.object({ version: z.int().positive() }).parse(rows[0]).version;
}

const OwnerRow = z.object({ reminded_on: LocalDateText.nullable() });

/** Everything stored for one owner. `recordsFrom` takes the answers in the same order. */
export function readRecords(owner: OwnerId): readonly Statement[] {
  return [
    { sql: "SELECT version, reminded_on FROM owners WHERE id = ?", values: [owner] },
    ...[
      "SELECT * FROM milestones WHERE owner_id = ? ORDER BY position",
      "SELECT * FROM objectives WHERE owner_id = ? AND removed = 0 ORDER BY position",
      "SELECT * FROM weeks WHERE owner_id = ? ORDER BY id",
      "SELECT * FROM completions WHERE owner_id = ? ORDER BY completed_at, rowid",
      "SELECT * FROM tracks WHERE owner_id = ? ORDER BY rowid",
      "SELECT proof FROM uploads WHERE owner_id = ? ORDER BY rowid",
      "SELECT * FROM objectives WHERE owner_id = ? AND removed = 1 ORDER BY position",
      "SELECT * FROM spinners WHERE owner_id = ? ORDER BY type",
      "SELECT * FROM shares WHERE owner_id = ? ORDER BY rowid",
      "SELECT * FROM rests WHERE owner_id = ? ORDER BY rowid",
      "SELECT * FROM devices WHERE owner_id = ? ORDER BY rowid",
    ].map((sql) => ({ sql, values: [owner] })),
  ];
}

export function recordsFrom(answers: readonly (readonly unknown[])[]): Records {
  const [owners = [], milestones = [], objectives = [], weeks = [], completions = [], tracks = [], uploads = [], removed = [], spinners = [], shares = [], rests = [], devices = []] = answers;
  return {
    version: versionFrom(owners),
    milestones: milestones.map((row) => MilestoneRow.parse(row)),
    objectives: objectives.map((row) => ObjectiveRow.parse(row)),
    weeks: weeks.map((row) => WeekRow.parse(row)),
    completions: completions.map((row) => CompletionRow.parse(row)),
    tracks: tracks.map((row) => TrackRow.parse(row)),
    uploads: uploads.map((row) => UploadRow.parse(row)),
    removed: removed.map((row) => ObjectiveRow.parse(row)),
    spinners: spinners.map((row) => SpinnerRow.parse(row)),
    shares: shares.map((row) => ShareRow.parse(row)),
    rests: rests.map((row) => RestRow.parse(row)),
    devices: devices.map((row) => DeviceRow.parse(row)),
    remindedOn: owners[0] === undefined ? null : OwnerRow.parse(owners[0]).reminded_on,
  };
}

export const readShare = (id: ShareId): Statement => ({
  sql: `SELECT completions.*, objectives.track_step FROM shares
          JOIN completions ON completions.owner_id = shares.owner_id AND completions.id = shares.completion_id
          JOIN objectives ON objectives.owner_id = completions.owner_id AND objectives.id = completions.objective_id
          WHERE shares.id = ?`,
  values: [id],
});

export function sharedFrom(rows: readonly unknown[]): SharedCompletion | null {
  return rows[0] === undefined ? null : { completion: CompletionRow.parse(rows[0]), step: SharedRow.parse(rows[0]).track_step };
}

/** Fails if the owner already has a roadmap, because an owner can be added only once. */
export function insertRoadmap(owner: OwnerId, roadmap: Roadmap): readonly Statement[] {
  return [
    { sql: "INSERT INTO owners (id, version) VALUES (?, 1)", values: [owner] },
    ...roadmap.milestones.map((each) => ({
      sql: "INSERT INTO milestones (owner_id, id, title, note, position) VALUES (?, ?, ?, ?, ?)",
      values: [owner, each.id, each.title, each.note, each.position],
    })),
    ...roadmap.objectives.map((each) => saveObjective(owner, each, false)),
  ];
}

/** Doesn't check the version. The repository does, because SQLite and D1 have different ways to stop. */
export function saveChanges(owner: OwnerId, changes: Changes): readonly Statement[] {
  return [
    { sql: "UPDATE owners SET version = version + 1 WHERE id = ?", values: [owner] },
    ...(changes.tracks ?? []).map((each) => ({
      sql: `INSERT INTO tracks (owner_id, id, title, kind, status, started_from) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT (owner_id, id) DO UPDATE SET title = excluded.title, kind = excluded.kind, status = excluded.status`,
      values: [owner, each.id, each.title, each.kind, each.status, each.startedFrom],
    })),
    ...(changes.objectives ?? []).map((each) => saveObjective(owner, each, false)),
    ...(changes.removed ?? []).map((each) => saveObjective(owner, each, true)),
    ...(changes.weeks ?? []).map((each) => ({
      sql: `INSERT INTO weeks (owner_id, id, menu, offered, status, won_by) VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT DO UPDATE SET menu = excluded.menu, offered = excluded.offered, status = excluded.status,
                won_by = excluded.won_by`,
      values: [
        owner, each.id, JSON.stringify(each.menu), JSON.stringify(each.offered), each.status,
        each.status === "won" ? each.wonBy : null,
      ],
    })),
    ...(changes.upload === undefined
      ? []
      : [{
          sql: "INSERT INTO uploads (owner_id, file, proof) VALUES (?, ?, ?)",
          values: [owner, changes.upload.file, JSON.stringify(changes.upload)],
        }]),
    ...(changes.spinners ?? []).map((each) => ({
      sql: `INSERT INTO spinners (owner_id, type, lists, spin) VALUES (?, ?, ?, ?)
              ON CONFLICT DO UPDATE SET lists = excluded.lists, spin = excluded.spin`,
      values: [
        owner, each.type, each.lists === null ? null : JSON.stringify(each.lists), each.spin === null ? null : JSON.stringify(each.spin),
      ],
    })),
    ...(changes.completion === undefined ? [] : addCompletion(owner, changes.completion)),
    ...(changes.noted === undefined
      ? []
      : [{
          sql: "UPDATE completions SET note = ?, proofs = ? WHERE owner_id = ? AND id = ?",
          values: [changes.noted.note, JSON.stringify(changes.noted.proofs), owner, changes.noted.id],
        }]),
    ...(changes.unshared === undefined
      ? []
      : [{ sql: "DELETE FROM shares WHERE owner_id = ? AND completion_id = ?", values: [owner, changes.unshared] }]),
    ...(changes.share === undefined
      ? []
      : [{ sql: "INSERT INTO shares (id, owner_id, completion_id) VALUES (?, ?, ?)", values: [changes.share.id, owner, changes.share.completionId] }]),
    ...(changes.ended ?? []).map((id) => ({ sql: "DELETE FROM rests WHERE owner_id = ? AND id = ?", values: [owner, id] })),
    ...(changes.rests ?? []).map((each) => saveRest(owner, each)),
    ...(changes.goneDevices ?? []).map((address) => ({ sql: "DELETE FROM devices WHERE owner_id = ? AND address = ?", values: [owner, address] })),
    ...(changes.remindedOn === undefined
      ? []
      : [{ sql: "UPDATE owners SET reminded_on = ? WHERE id = ?", values: [changes.remindedOn, owner] }]),
    ...(changes.device === undefined
      ? []
      : [{
          sql: `INSERT INTO devices (owner_id, address, public_key, secret) VALUES (?, ?, ?, ?)
                  ON CONFLICT DO UPDATE SET public_key = excluded.public_key, secret = excluded.secret`,
          values: [owner, changes.device.address, changes.device.publicKey, changes.device.secret],
        }]),
  ];
}

/** Only the dates, the note and the nudge can change. Anything else that clashes is a mistake, and stops the save. */
function saveRest(owner: OwnerId, { id, subject, setDownOn, backOn, note, nudged }: Rest): Statement {
  const [track, completion, title] = subject.type === "track" ? [subject.track, null, null] : [null, subject.completion, subject.title];
  return {
    sql: `INSERT INTO rests (owner_id, id, track_id, completion_id, title, set_down_on, back_on, note, nudged) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (owner_id, id) DO UPDATE SET set_down_on = excluded.set_down_on, back_on = excluded.back_on,
              note = excluded.note, nudged = excluded.nudged`,
    values: [owner, id, track, completion, title, setDownOn, backOn, note, Number(nudged)],
  };
}

function saveObjective(owner: OwnerId, each: Objective, isRemoved: boolean): Statement {
  return {
    sql: `INSERT INTO objectives (owner_id, id, title, kind, size, accepted_proofs, counts_as_ableton, progress, optional,
            milestone_id, prerequisites, position, track_id, track_step, removed)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT DO UPDATE SET title = excluded.title, kind = excluded.kind, size = excluded.size,
              accepted_proofs = excluded.accepted_proofs, counts_as_ableton = excluded.counts_as_ableton,
              progress = excluded.progress, optional = excluded.optional, milestone_id = excluded.milestone_id,
              prerequisites = excluded.prerequisites, position = excluded.position, track_id = excluded.track_id,
              track_step = excluded.track_step, removed = excluded.removed`,
    values: [
      owner, each.id, each.title, each.kind, each.size, JSON.stringify(each.acceptedProofs), Number(each.countsAsAbleton),
      each.progress, Number(each.optional), each.milestoneId, JSON.stringify(each.prerequisites), each.position,
      each.trackId, each.trackStep, Number(isRemoved),
    ],
  };
}

function addCompletion(owner: OwnerId, each: Completion): readonly Statement[] {
  return [
    {
      sql: `INSERT INTO completions (owner_id, id, week_id, objective_id, title, kind, counts_as_ableton, completed_at, note, proofs)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      values: [
        owner, each.id, each.weekId, each.objectiveId, each.title, each.kind, Number(each.countsAsAbleton),
        each.completedAt.toISOString(), each.note, JSON.stringify(each.proofs),
      ],
    },
    ...each.proofs.filter(isFileProof).map((proof) => ({
      sql: "DELETE FROM uploads WHERE owner_id = ? AND file = ?",
      values: [owner, proof.file],
    })),
  ];
}
