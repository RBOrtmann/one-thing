export type NotePart = { readonly type: "text" | "link"; readonly text: string };

/** Splits a note into plain text and the web addresses in it. Put back together, the parts are the note. */
export function noteParts(note: string): readonly NotePart[] {
  const parts: NotePart[] = [];
  let end = 0;
  for (const { 0: found, index } of note.matchAll(/\bhttps?:\/\/[^\s<>"“”]+/gi)) {
    const address = withoutPunctuation(found);
    if (!URL.canParse(address)) continue;
    if (index > end) parts.push({ type: "text", text: note.slice(end, index) });
    parts.push({ type: "link", text: address });
    end = index + address.length;
  }
  if (end < note.length) parts.push({ type: "text", text: note.slice(end) });
  return parts;
}

/** Leaves out what ends the sentence and not the address. A closing bracket stays if it was opened in the address. */
function withoutPunctuation(found: string): string {
  let address = found;
  while (/[.,;:!?…'’*\]]$/.test(address) || (address.endsWith(")") && address.split(")").length > address.split("(").length)) {
    address = address.slice(0, -1);
  }
  return address;
}
