import type { CompletionId, FileRef, ObjectiveId, RestId, ShareId, TrackId } from "@one-thing/domain";
import { CompletionIdText, FileRefText, ObjectiveIdText, RestIdText, ShareIdText, TrackIdText } from "./parsing.ts";

export const randomIds = {
  completion: (): CompletionId => CompletionIdText.parse(crypto.randomUUID()),
  track: (): TrackId => TrackIdText.parse(crypto.randomUUID()),
  objective: (): ObjectiveId => ObjectiveIdText.parse(crypto.randomUUID()),
  rest: (): RestId => RestIdText.parse(crypto.randomUUID()),
  /** Whoever knows it can open the link, so it has to be impossible to guess. This has 122 random bits. */
  share: (): ShareId => ShareIdText.parse(crypto.randomUUID()),
  file: (): FileRef => FileRefText.parse(crypto.randomUUID()),
};
