import { expect, test } from "vitest";
import { parseCompletionId, parseObjectiveId, type ObjectiveId } from "../src/index.ts";

test("accepts a plain ID", () => {
  expect(parseObjectiveId("start-8-bar-idea")).toEqual({ ok: true, value: "start-8-bar-idea" });
});

test.each(["", " ", "../secret", "a/b", "a b", "-a", "a".repeat(101)])("rejects %j", (input) => {
  expect(parseObjectiveId(input)).toEqual({ ok: false, error: { code: "invalid_id" } });
});

test("one kind of ID can't be used as another", () => {
  const completion = parseCompletionId("c1");
  if (!completion.ok) throw new Error("expected a valid ID");
  // @ts-expect-error -- proves a CompletionId is not accepted as an ObjectiveId
  const wrong: ObjectiveId = completion.value;
  expect(wrong).toBe("c1");
});
