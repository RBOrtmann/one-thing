import type { CompletionId, FileRef, ObjectiveId, TrackId } from "@one-thing/domain";
import { CompletionIdText, FileRefText, ObjectiveIdText, TrackIdText } from "./parsing.ts";

export const randomIds = {
  completion: (): CompletionId => CompletionIdText.parse(crypto.randomUUID()),
  track: (): TrackId => TrackIdText.parse(crypto.randomUUID()),
  objective: (): ObjectiveId => ObjectiveIdText.parse(crypto.randomUUID()),
  file: (): FileRef => FileRefText.parse(crypto.randomUUID()),
};
