import type { WeekId } from "./calendar.ts";
import type { CompletionId, ObjectiveId, OwnerId } from "./ids.ts";
import { availableObjectives, type Objective, type ObjectiveKind } from "./objective.ts";
import type { Proof, ProofType } from "./proof.ts";
import type { MenuMode } from "./ableton-minimum.ts";
import { fail, ok, type NonEmpty, type Result } from "./result.ts";

type WeekDetails = {
  readonly id: WeekId;
  readonly ownerId: OwnerId;
  readonly menu: readonly ObjectiveId[];
  /** Everything that has been on the menu, including what was swapped out, so the next menus can rotate. */
  readonly offered: readonly ObjectiveId[];
};

export type OpenWeek = { readonly status: "open" } & WeekDetails;
export type WonWeek = { readonly status: "won"; readonly wonBy: CompletionId } & WeekDetails;
export type MissedWeek = { readonly status: "missed" } & WeekDetails;
export type Week = OpenWeek | WonWeek | MissedWeek;

export type Completion = {
  readonly id: CompletionId;
  readonly ownerId: OwnerId;
  readonly weekId: WeekId;
  readonly objectiveId: ObjectiveId;
  // Copied from the objective, so later edits don't rewrite history.
  readonly title: string;
  readonly kind: ObjectiveKind;
  readonly countsAsAbleton: boolean;
  readonly completedAt: Date;
  readonly note: string | null;
  readonly proofs: NonEmpty<Proof>;
};

/** A won week counts toward the Ableton minimum if any objective completed in it does, whichever won it. */
export function isAbletonWeek(week: Week, completions: readonly Completion[]): boolean {
  return week.status === "won" && completions.some((each) => each.weekId === week.id && each.countsAsAbleton);
}

/** Ends a week that is over. A won week stays won. */
export function closeWeek(week: Week): WonWeek | MissedWeek {
  switch (week.status) {
    case "open":
      return { ...week, status: "missed" };
    case "won":
    case "missed":
      return week;
  }
}

export type CompleteError =
  | { readonly code: "week_closed" }
  | { readonly code: "objective_unavailable"; readonly reason: "done" | "blocked" | "unknown" }
  | { readonly code: "not_on_menu" }
  | { readonly code: "proof_type_not_accepted"; readonly type: ProofType };

export type CompleteRequest = {
  readonly week: Week;
  /** The week it is now. A week can only be won while it lasts. */
  readonly currentWeek: WeekId;
  readonly mode: MenuMode;
  readonly objectiveId: ObjectiveId;
  readonly objectives: readonly Objective[];
  readonly completionId: CompletionId;
  readonly completedAt: Date;
  readonly note: string | null;
  readonly proofs: NonEmpty<Proof>;
};

export type Completed = {
  readonly completion: Completion;
  readonly week: OpenWeek | WonWeek;
  readonly objective: Objective;
};

export function completeObjective(request: CompleteRequest): Result<Completed, CompleteError> {
  const { week, mode, objectives, proofs } = request;
  if (week.status === "missed" || week.id !== request.currentWeek) return fail({ code: "week_closed" });

  const objective = objectives.find((each) => each.id === request.objectiveId);
  if (objective === undefined) return fail({ code: "objective_unavailable", reason: "unknown" });
  if (objective.progress === "done") return fail({ code: "objective_unavailable", reason: "done" });
  if (!availableObjectives(objectives).includes(objective)) {
    return fail({ code: "objective_unavailable", reason: "blocked" });
  }

  // Setup tasks leave the menu in an Ableton-only week, but can still be completed.
  const isSetupOnTheSide = mode === "ableton_only" && objective.kind === "release_setup";
  if (!week.menu.includes(objective.id) && !isSetupOnTheSide) return fail({ code: "not_on_menu" });

  const rejected = proofs.find((proof) => !objective.acceptedProofs.includes(proof.type));
  if (rejected !== undefined) return fail({ code: "proof_type_not_accepted", type: rejected.type });

  const completion: Completion = {
    id: request.completionId,
    ownerId: week.ownerId,
    weekId: week.id,
    objectiveId: objective.id,
    title: objective.title,
    kind: objective.kind,
    countsAsAbleton: objective.countsAsAbleton,
    completedAt: request.completedAt,
    note: request.note,
    proofs,
  };
  const wins = week.status === "open" && (mode !== "ableton_only" || objective.countsAsAbleton);
  return ok({
    completion,
    week: wins ? { ...week, status: "won", wonBy: completion.id } : week,
    objective: objective.progress === "to_do" ? { ...objective, progress: "done" } : objective,
  });
}
