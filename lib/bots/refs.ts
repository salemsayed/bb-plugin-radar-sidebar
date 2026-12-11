export type TextPart = { kind: "text"; text: string } | { kind: "thread"; thread: string; seq: number | null };

const THREAD_REF = /@thread:([a-z0-9_]+)(?:#msg=(\d+))?/g;
export const THREAD_LABEL = "the thread";

export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(THREAD_REF)) {
    if (match.index > from) parts.push({ kind: "text", text: text.slice(from, match.index) });
    parts.push({ kind: "thread", thread: match[1]!, seq: match[2] === undefined ? null : Number(match[2]) });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ kind: "text", text: text.slice(from) });
  return parts;
}

export const plainText = (text: string) => textParts(text).map(part => part.kind === "text" ? part.text : THREAD_LABEL).join("");
