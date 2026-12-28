import {
  parseCompletionId, parseDeviceAddress, parseFileRef, parseLocalDate, parseMilestoneId, parseObjectiveId, parseOwnerId, parseRestId, parseShareId, parseTimeZone, parseTrackId, parseWebLink,
  parseWeekId, type Result,
} from "@one-thing/domain";
import { z } from "zod";

/** Turns a domain parser into a Zod schema, so outside text becomes a checked domain value. */
function checked<T>(parse: (input: string) => Result<T, { readonly code: string }>) {
  return z.string().transform((input, context): T => {
    const result = parse(input);
    if (result.ok) return result.value;
    context.addIssue({ code: "custom", message: result.error.code });
    return z.NEVER;
  });
}

export const OwnerIdText = checked(parseOwnerId);
export const MilestoneIdText = checked(parseMilestoneId);
export const ObjectiveIdText = checked(parseObjectiveId);
export const TrackIdText = checked(parseTrackId);
export const CompletionIdText = checked(parseCompletionId);
export const ShareIdText = checked(parseShareId);
export const RestIdText = checked(parseRestId);
export const DeviceAddressText = checked(parseDeviceAddress);
export const FileRefText = checked(parseFileRef);
export const WeekIdText = checked(parseWeekId);
export const LocalDateText = checked(parseLocalDate);
export const TimeZoneText = checked(parseTimeZone);
export const WebLinkText = checked(parseWebLink);
