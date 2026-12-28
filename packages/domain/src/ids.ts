import { fail, ok, type Result } from "./result.ts";

declare const brand: unique symbol;
export type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type OwnerId = Brand<string, "OwnerId">;
export type MilestoneId = Brand<string, "MilestoneId">;
export type ObjectiveId = Brand<string, "ObjectiveId">;
export type TrackId = Brand<string, "TrackId">;
export type CompletionId = Brand<string, "CompletionId">;
export type ShareId = Brand<string, "ShareId">;
export type RestId = Brand<string, "RestId">;
export type FileRef = Brand<string, "FileRef">;

export type InvalidId = { readonly code: "invalid_id" };

const plainId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;

function idParser<Id extends Brand<string, string>>(): (input: string) => Result<Id, InvalidId> {
  return (input) => {
    if (!plainId.test(input)) return fail({ code: "invalid_id" });
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the only place these IDs are made, after the check above
    return ok(input as Id);
  };
}

export const parseOwnerId = idParser<OwnerId>();
export const parseMilestoneId = idParser<MilestoneId>();
export const parseObjectiveId = idParser<ObjectiveId>();
export const parseTrackId = idParser<TrackId>();
export const parseCompletionId = idParser<CompletionId>();
export const parseShareId = idParser<ShareId>();
export const parseRestId = idParser<RestId>();
export const parseFileRef = idParser<FileRef>();
