import { expect, test } from "vitest";
import { isNonEmpty, type NonEmpty } from "../src/index.ts";

test("tells an empty list from a list with something in it", () => {
  expect(isNonEmpty([])).toBe(false);
  expect(isNonEmpty(["a"])).toBe(true);
});

test("an empty list is not a NonEmpty", () => {
  // @ts-expect-error -- proves the compiler rejects an empty list
  const empty: NonEmpty<string> = [];
  expect(empty).toHaveLength(0);
});
