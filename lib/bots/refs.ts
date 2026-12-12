type TextStyle = "bold" | "code";
export type TextPart = { kind: "text"; text: string; style?: TextStyle } | { kind: "thread"; thread: string; seq: number | null };

const THREAD_REF = /@thread:([a-z0-9_]+)(?:#msg=(\d+))?/g;
const INLINE = /\*\*([^*\n]+)\*\*|`([^`\n]+)`/g;
export const THREAD_LABEL = "the thread";

export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  function segment(value: string, style?: TextStyle) {
    const push = (part: string) => {
      if (part) parts.push(style ? { kind: "text", text: part, style } : { kind: "text", text: part });
    };
    let from = 0;
    for (const match of value.matchAll(THREAD_REF)) {
      push(value.slice(from, match.index));
      parts.push({ kind: "thread", thread: match[1]!, seq: match[2] === undefined ? null : Number(match[2]) });
      from = match.index + match[0].length;
    }
    push(value.slice(from));
  }
  let from = 0;
  for (const match of text.matchAll(INLINE)) {
    segment(text.slice(from, match.index));
    segment(match[1] ?? match[2]!, match[1] ? "bold" : "code");
    from = match.index + match[0].length;
  }
  segment(text.slice(from));
  return parts;
}

export const plainText = (text: string) => textParts(text).map(part => part.kind === "text" ? part.text : THREAD_LABEL).join("");
