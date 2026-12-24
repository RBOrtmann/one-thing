import { expect, test } from "vitest";
import { collect, DropboxPickedFiles } from "../src/index.ts";

const link = "https://dl.dropboxusercontent.com/1/view/abc/Loop.wav";

/** `from` is where the answer came from, after any redirects. */
function start(answer: Response, from = link) {
  Object.defineProperty(answer, "url", { value: from });
  const asked: unknown[] = [];
  const files = new DropboxPickedFiles((input) => {
    asked.push(input);
    return Promise.resolve(answer);
  });
  return { files, asked };
}
const sound = (headers: Record<string, string> = { "Content-Length": "5" }, status = 200) => new Response("sound", { status, headers });

test("opens a link from the picker, with its size", async () => {
  const picked = await start(sound()).files.open(link);
  if (picked === null) throw new Error("Expected a file");
  expect([picked.size, Buffer.from(await collect(picked.content)).toString()]).toEqual([5, "sound"]);
});

test.each([
  "https://example.com/Loop.wav", "https://dropbox.com.example.com/a", "https://evildropbox.com/a", "http://www.dropbox.com/a",
  "https://www.dropbox.com@example.com/a", "http://169.254.169.254/", "not a link",
])("never asks for %s", async (other) => {
  const { files, asked } = start(sound());
  expect(await files.open(other)).toBeNull();
  expect(asked).toEqual([]);
});

test.each<[string, Response, string]>([
  ["the link has expired", sound({}, 410), link],
  ["Dropbox shows a web page instead", sound({ "Content-Type": "text/html; charset=utf-8" }), link],
  ["it leads somewhere else", sound(), "https://example.com/"],
])("offers nothing if %s", async (_, answer, from) => {
  expect(await start(answer, from).files.open(link)).toBeNull();
});

test("tells a busy Dropbox apart from an expired link, and needs to know the size", async () => {
  await expect(start(sound({}, 503)).files.open(link)).rejects.toThrow(/503/);
  await expect(start(sound({}, 429)).files.open(link)).rejects.toThrow(/429/);
  await expect(start(sound({})).files.open(link)).rejects.toThrow(/how large/);
});
