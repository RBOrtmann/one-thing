import { describe, expect, test } from "vitest";
import { contentTypeOf, identifyFile, type FileProof } from "../src/index.ts";
import { audio } from "./build.ts";

const bytes = (...parts: (string | number)[]): Uint8Array =>
  Uint8Array.from(parts.flatMap((part) => (typeof part === "number" ? [part] : Array.from(part, (each) => each.charCodeAt(0)))));

const png = bytes(0x89, "PNG\r\n", 0x1a, "\n");
const jpeg = bytes(0xff, 0xd8, 0xff, 0xe0);

describe("identifying a file", () => {
  test.each<[string, Uint8Array, FileProof["type"]]>([
    ["tagged.mp3", bytes("ID3", 4, 0), "audio"],
    ["plain.mp3", bytes(0xff, 0xfb, 0x90), "audio"],
    ["SHOUTING.MP3", bytes("ID3"), "audio"],
    ["sketch.m4a", bytes(0, 0, 0, 0x20, "ftypM4A "), "audio"],
    ["take 1.2.wav", bytes("RIFF", 1, 2, 3, 4, "WAVE"), "audio"],
    ["racks.zip", bytes("PK", 3, 4), "archive"],
    ["cover.png", png, "document"],
    ["cover.jpg", jpeg, "document"],
    ["cover.jpeg", jpeg, "document"],
    ["receipt.pdf", bytes("%PDF-1.7"), "document"],
  ])("accepts %s", (name, head, type) => {
    expect(identifyFile(name, head)).toEqual({ ok: true, value: type });
  });

  test.each<[string, string, Uint8Array]>([
    ["an Ableton project", "song.als", bytes(0x1f, 0x8b)],
    ["a web page", "page.html", bytes("<html>")],
    ["a drawing that can hold scripts", "logo.svg", bytes("<svg>")],
    ["a page named as audio", "page.mp3", bytes("<html>")],
    ["a photo named as audio", "photo.mp3", jpeg],
    ["raw AAC named as MP3", "voice.mp3", bytes(0xff, 0xf1)],
    ["a WebP image named as WAV", "a.wav", bytes("RIFF", 1, 2, 3, 4, "WEBP")],
    ["a name without an ending", "mp3", bytes("ID3")],
    ["an ending that isn't last", "a.mp3.exe", bytes("ID3")],
    ["a file that is too short", "a.png", bytes(0x89)],
  ])("refuses %s", (_name, name, head) => {
    expect(identifyFile(name, head)).toEqual({ ok: false, error: { code: "file_type_not_accepted" } });
  });
});

test("the content type comes from the checked name", () => {
  const proof = audio;
  if (proof.type !== "audio") throw new Error("expected audio");
  const named = (originalName: string): string => contentTypeOf({ ...proof, originalName });
  expect(["a.mp3", "a.m4a", "a.wav", "a.pdf", "a.PNG"].map(named)).toEqual([
    "audio/mpeg", "audio/mp4", "audio/wav", "application/pdf", "image/png",
  ]);
});
