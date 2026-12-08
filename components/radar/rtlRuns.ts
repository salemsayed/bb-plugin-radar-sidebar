const RTL = "\\u0590-\\u08FF\\uFB1D-\\uFDFF\\uFE70-\\uFEFF";
const RTL_GROUP = `\\([^()\\n]*[${RTL}][^()\\n]*\\)`;
const UNIT = `(?:[${RTL}]+|${RTL_GROUP})`;
const GAP = `(?:[\\s\\u200c\\u200f.'\\d-]|\\([^()\\n]*\\))+`;
const RTL_RUN = new RegExp(`${UNIT}(?:${GAP}${UNIT})*`, "g");
const LATIN = /[A-Za-z]/;

export type TextPart = string | { rtl: string };

export function rtlParts(text: string): TextPart[] | null {
  if (!LATIN.test(text.replace(RTL_RUN, ""))) return null;
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(RTL_RUN)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ rtl: match[0] });
    last = match.index + match[0].length;
  }
  if (!parts.length) return null;
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
