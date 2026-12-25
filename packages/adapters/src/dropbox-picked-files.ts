import type { PickedFiles } from "@one-thing/domain";

/** Opens the short-lived links that Dropbox's file picker gives the browser. */
export class DropboxPickedFiles implements PickedFiles {
  readonly #fetch: typeof fetch;

  constructor(send: typeof fetch = (...input) => fetch(...input)) {
    this.#fetch = send;
  }

  async open(link: string): ReturnType<PickedFiles["open"]> {
    if (!isDropbox(link)) return null;
    const answer = await this.#fetch(link);
    if (answer.status >= 500 || answer.status === 429) throw new Error(`Dropbox answered ${answer.status} for a picked file`);
    // An expired link leads to a web page that says so.
    const isPage = answer.headers.get("Content-Type")?.startsWith("text/html") === true;
    if (!answer.ok || isPage || !isDropbox(answer.url) || answer.body === null) return null;
    const size = answer.headers.get("Content-Length");
    if (size === null) throw new Error("Dropbox didn't say how large a picked file is");
    return { size: Number(size), content: answer.body };
  }
}

/** The link comes from the browser, so without this the server could be sent to any address. */
function isDropbox(link: string): boolean {
  if (!URL.canParse(link)) return false;
  const { protocol, hostname } = new URL(link);
  return protocol === "https:" && /(?:^|\.)(?:dropbox|dropboxusercontent)\.com$/.test(hostname);
}
