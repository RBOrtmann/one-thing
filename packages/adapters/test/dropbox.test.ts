import { describe, expect, test } from "vitest";
import { collect, DropboxProofStorage, FileRefText } from "../src/index.ts";
import { FakeDropbox } from "./fake-dropbox.ts";
import { bytes, proofStorageContract } from "./proof-storage-contract.ts";

const settings = { appKey: "app-key", refreshToken: "refresh" };
const file = FileRefText.parse("file-1");

function start() {
  const dropbox = new FakeDropbox();
  const clock = { now: 0 };
  return { dropbox, clock, storage: new DropboxProofStorage(settings, { fetch: dropbox.fetch, now: () => clock.now }) };
}

proofStorageContract("Dropbox", () => Promise.resolve(start().storage));

describe("sending a file to Dropbox", () => {
  test("keeps the first file if the same name is used again", async () => {
    const { storage, dropbox } = start();
    await storage.save(file, bytes("one"), 3);
    await expect(storage.save(file, bytes("two"), 3)).rejects.toThrow(/409.*conflict/);
    expect(dropbox.files.get("/proof/file-1")?.toString()).toBe("one");
  });

  test("fails, and keeps nothing, if Dropbox breaks off partway", async () => {
    const { storage, dropbox } = start();
    dropbox.failures.set("files/upload_session/start", new Response("busy", { status: 503 }));
    await expect(storage.save(file, bytes("abcdefghijkl"), 12)).rejects.toThrow(/503.*busy/);
    expect(dropbox.files.size).toBe(0);
  });
});

describe("when Dropbox is too busy", () => {
  function startBusy(answers: readonly Response[]) {
    const dropbox = new FakeDropbox();
    const waits: number[] = [];
    const left = [...answers];
    const storage = new DropboxProofStorage(settings, {
      fetch: async (...input) => {
        const isUpload = new Request(...input).url.endsWith("/finish");
        return (isUpload ? left.shift() : undefined) ?? dropbox.fetch(...input);
      },
      wait: (seconds) => {
        waits.push(seconds);
        return Promise.resolve();
      },
    });
    return { dropbox, storage, waits };
  }
  const busy = (after?: string) => new Response("busy", { status: 429, headers: after === undefined ? {} : { "Retry-After": after } });

  test("waits as long as it asks, then asks again without sending the file again", async () => {
    const { dropbox, storage, waits } = startBusy([busy("7"), busy()]);
    await storage.save(file, bytes("one"), 3);
    expect(waits).toEqual([7, 2]);
    expect(dropbox.calls.filter((each) => each.endsWith("/start"))).toHaveLength(1);
    expect(dropbox.files.get("/proof/file-1")?.toString()).toBe("one");
  });

  test("gives up after four tries", async () => {
    const { storage, waits } = startBusy([busy("1"), busy("1"), busy("1"), busy("1")]);
    await expect(storage.save(file, bytes("one"), 3)).rejects.toThrow(/429.*busy/);
    expect(waits).toEqual([1, 1, 1]);
  });

  test("doesn't keep anyone waiting for more than half a minute", async () => {
    const { storage, waits } = startBusy([busy("300")]);
    await expect(storage.save(file, bytes("one"), 3)).rejects.toThrow(/429/);
    expect(waits).toEqual([]);
  });
});

describe("signing in to Dropbox", () => {
  test("happens once, and again shortly before the token runs out", async () => {
    const { storage, dropbox, clock } = start();
    await storage.save(file, bytes("one"), 3);
    await storage.read(file);
    expect(dropbox.signIns).toBe(1);
    clock.now = 14_350 * 1000;
    await storage.read(file);
    expect(dropbox.signIns).toBe(2);
  });

  test("is repeated if Dropbox ends the token early", async () => {
    const { storage, dropbox } = start();
    await storage.save(file, bytes("one"), 3);
    dropbox.endToken();
    expect(await storage.read(file)).not.toBeNull();
    expect(dropbox.signIns).toBe(2);
  });

  test("works again on the next try if the token ends just before a file is sent, because the file can't be sent twice", async () => {
    const { storage, dropbox } = start();
    await storage.read(file);
    dropbox.endToken();
    await expect(storage.save(file, bytes("abcdef"), 6)).rejects.toThrow(/401/);
    await storage.save(file, bytes("abcdef"), 6);
    expect(dropbox.files.get("/proof/file-1")?.toString()).toBe("abcdef");
  });

  test("says so if Dropbox no longer accepts the app", async () => {
    const dropbox = new FakeDropbox();
    const storage = new DropboxProofStorage({ ...settings, refreshToken: "old" }, { fetch: dropbox.fetch });
    await expect(storage.read(file)).rejects.toThrow("Dropbox refused the app's sign-in (400)");
  });
});

test("tells a failure apart from a missing file", async () => {
  const { storage, dropbox } = start();
  await storage.save(file, bytes("one"), 3);
  dropbox.failures.set("files/download", Response.json({ error_summary: "path/restricted_content/." }, { status: 409 }));
  await expect(storage.read(file)).rejects.toThrow(/409/);
  dropbox.failures.set("files/delete_v2", new Response("busy", { status: 500 }));
  await expect(storage.remove(file)).rejects.toThrow(/500/);
});

test("refuses the whole file when a part was asked for, because the player would jump to the wrong place", async () => {
  const { storage, dropbox } = start();
  dropbox.failures.set("files/download", new Response("whole"));
  await expect(storage.read(file, { first: 1, last: 2 })).rejects.toThrow(/200/);
});

test("accepts the whole file for a range that covers all of it", async () => {
  const { storage, dropbox } = start();
  dropbox.failures.set("files/download", new Response("whole", { headers: { "Content-Length": "5" } }));
  const content = await storage.read(file, { first: 0, last: 4 });
  if (content === null) throw new Error("Expected a file");
  expect(Buffer.from(await collect(content)).toString()).toBe("whole");
});

test("stops the download when the player goes away", async () => {
  const { storage, dropbox } = start();
  let isStopped = false;
  const endless = new ReadableStream<Uint8Array>({
    pull: (controller) => {
      controller.enqueue(new Uint8Array(10));
    },
    cancel: () => {
      isStopped = true;
    },
  });
  dropbox.failures.set("files/download", new Response(endless));
  const content = await storage.read(file);
  if (content === null) throw new Error("Expected a file");
  for await (const chunk of content) {
    expect(chunk).toHaveLength(10);
    break;
  }
  expect(isStopped).toBe(true);
});
