import { expect, test } from "vitest";
import { noteParts } from "../src/note-parts.ts";

const links = (note: string) => noteParts(note).filter((each) => each.type === "link").map((each) => each.text);

test("finds the addresses in a note and keeps everything else as it was", () => {
  const note = "Based on this:\nhttps://example.com/live/Z2_9?si=aa_&t=3723 and http://example.org.";
  expect(noteParts(note)).toEqual([
    { type: "text", text: "Based on this:\n" },
    { type: "link", text: "https://example.com/live/Z2_9?si=aa_&t=3723" },
    { type: "text", text: " and " },
    { type: "link", text: "http://example.org" },
    { type: "text", text: "." },
  ]);
});

test("leaves out punctuation around an address, but not a bracket that belongs to it", () => {
  expect(links("(see https://example.com/a), “https://example.com/b”, https://example.com/c?! https://example.com/d…")).toEqual([
    "https://example.com/a", "https://example.com/b", "https://example.com/c", "https://example.com/d",
  ]);
  expect(links("https://example.com/Bass_(sound)")).toEqual(["https://example.com/Bass_(sound)"]);
});

test("links only to web addresses", () => {
  for (const note of ["Mostly bass.", "javascript:alert(1)", "https://", "https://...", "example.com", ""]) expect(links(note)).toEqual([]);
});
