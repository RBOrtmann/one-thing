import { expect, test } from "vitest";
import { parseRange, type RequestedRange } from "../src/range.ts";

const part = (first: number, last: number): RequestedRange => ({ type: "part", first, last });

test.each<[string | undefined, RequestedRange]>([
  [undefined, { type: "whole" }],
  ["bytes=0-1", part(0, 1)], // what Safari asks first
  ["bytes=0-", part(0, 99)],
  ["bytes=40-59", part(40, 59)],
  ["bytes=90-500", part(90, 99)],
  ["bytes=99-99", part(99, 99)],
  ["bytes=-10", part(90, 99)],
  ["bytes=-500", part(0, 99)],
  ["bytes=100-", { type: "unsatisfiable" }],
  ["bytes=-0", { type: "unsatisfiable" }],
  ["bytes=5-2", { type: "whole" }],
  ["bytes=0-1,5-6", { type: "whole" }],
  ["bytes=-", { type: "whole" }],
  ["seconds=0-1", { type: "whole" }],
])("reads %s of 100 bytes", (header, expected) => {
  expect(parseRange(header, 100)).toEqual(expected);
});
