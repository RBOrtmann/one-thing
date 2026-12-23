import type { CompletionId, FileRef } from "@one-thing/domain";
import { CompletionIdText, FileRefText } from "./parsing.ts";

export const randomIds = {
  completion: (): CompletionId => CompletionIdText.parse(crypto.randomUUID()),
  file: (): FileRef => FileRefText.parse(crypto.randomUUID()),
};
