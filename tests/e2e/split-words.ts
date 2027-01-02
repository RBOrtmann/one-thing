import type { Locator } from "@playwright/test";

/** The words of a title that are cut in two at the end of a line. */
export function splitWords(title: Locator): Promise<string[]> {
  return title.evaluate((node) => {
    const text = node.firstChild;
    if (text === null) throw new Error("No title");
    return [...(text.textContent ?? "").matchAll(/\S+/g)].flatMap((word) => {
      const range = document.createRange();
      range.setStart(text, word.index);
      range.setEnd(text, word.index + word[0].length);
      return range.getClientRects().length === 1 ? [] : [word[0]];
    });
  });
}
