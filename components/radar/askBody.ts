export interface Span { text: string; strong?: true }
export type Marker = "bullet" | "number" | "letter";

export type AskBlock =
  | { kind: "text"; spans: Span[] }
  | { kind: "list"; marker: Marker; start: number; items: Span[][] }
  | { kind: "quote"; text: string };

export interface AskBody { title: string | null; blocks: AskBlock[]; asking: string | null; requirement: string | null }

const REQUIREMENT_LABEL = "Requirement";
const SHORT_ASK = 160;
const PROSE_SPLIT = 260;
const LABEL_WORDS = 7;
const QUOTE_MIN = 40;
const ITEM = /^(?:([-*•‣–])|\(?(\d{1,2})[.)]|\(([a-h])\))\s+(\S.*)$/u;
const ASKING = /[?؟]["'”»)]*$/u;
const SENTENCE_END = /(?<=[\p{L}\p{N})\]»”"'*])[.!?؟]["'”»)*]*\s+(?=[\p{Lu}\p{N}\p{Lo}«"*(])/gu;
const INLINE_BULLET = /(?<=[.!?؟:)»"”*])\s+[-–•]\s+(?=\*\*|[\p{Lu}\p{Lo}«"\d])/u;
const ENUM_MARK = /(?<=^|[\s:;,.])\(?(\d{1,2}|[a-h])\)\s+(?=\S)/gu;
const LABEL = /^((?:[^\s:«»"“”][^:«»"“”]*?)?[^\s:«»"“”]):\s+(?=\S)/u;
const BOLD = /\*\*(.+?)\*\*|__(.+?)__/gu;
const TRAILING_QUOTE = /^(.*?[?؟:])\s*(«[^«»]+»[.!]?)$/u;
const WHOLE_QUOTE = /^«[^«»]+»[.!]?$/u;
const REQUIREMENT = new RegExp(`^(?:\\*\\*)?${REQUIREMENT_LABEL}(?:\\*\\*)?:\\s*(.+)$`, "iu");

export const shortAsk = (text: string) => !text.trim().includes("\n") && text.trim().length <= SHORT_ASK;

const flat = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function repeats(title: string, line: string): boolean {
  const head = flat(title.replace(/[…\s]+$/u, ""));
  return head.length > 0 && flat(line).startsWith(head);
}

const words = (text: string) => text.trim().split(/\s+/u).filter(Boolean);

const OPENS: Record<string, string> = { "«": "»", "(": ")", "“": "”" };

function nested(text: string): boolean[] {
  const inside: boolean[] = [];
  const open: string[] = [];
  for (const char of text) {
    if (char === open.at(-1)) open.pop();
    else if (OPENS[char]) open.push(OPENS[char]!);
    for (let i = 0; i < char.length; i++) inside.push(open.length > 0);
  }
  return inside;
}

function sentences(text: string): string[] {
  const out: string[] = [];
  const inside = nested(text);
  let from = 0;
  for (const match of text.matchAll(SENTENCE_END)) {
    if (inside[match.index]) continue;
    const cut = match.index + match[0].length;
    out.push(text.slice(from, cut).trim());
    from = cut;
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}

function bolded(text: string): Span[] {
  const spans: Span[] = [];
  let from = 0;
  for (const match of text.matchAll(BOLD)) {
    if (match.index > from) spans.push({ text: text.slice(from, match.index) });
    spans.push({ text: match[1] ?? match[2]!, strong: true });
    from = match.index + match[0].length;
  }
  if (from < text.length) spans.push({ text: text.slice(from) });
  return spans;
}

export function inline(text: string): Span[] {
  const spans = bolded(text);
  if (spans.some(span => span.strong)) return spans;
  if (ASKING.test(text) && sentences(text).length === 1) return [{ text, strong: true }];
  const label = LABEL.exec(text);
  if (label && words(label[1]!).length <= LABEL_WORDS) return [{ text: `${label[1]}:`, strong: true }, { text: ` ${text.slice(label[0].length)}` }];
  if (text.endsWith(":") && words(text).length <= LABEL_WORDS + 3) return [{ text, strong: true }];
  return spans;
}

function enumeration(line: string): { lead: string; marker: Marker; start: number; items: string[] } | null {
  const marks = [...line.matchAll(ENUM_MARK)];
  const first = marks[0]?.[1];
  const letter = first === "a";
  const from = letter ? 1 : Number(first);
  if (!first || !(letter || (from >= 1 && from <= 9))) return null;
  const chain: RegExpMatchArray[] = [];
  for (const mark of marks) {
    const want = letter ? String.fromCharCode(97 + chain.length) : String(from + chain.length);
    if (mark[1] === want) chain.push(mark);
  }
  if (chain.length < 2) return null;
  const items = chain.map((mark, i) => line.slice(mark.index! + mark[0].length, chain[i + 1]?.index ?? line.length).trim().replace(/[,;]\s*(?:and|or)?$/u, ""));
  return { lead: line.slice(0, chain[0]!.index).trim(), marker: letter ? "letter" : "number", start: from, items };
}

function pushItem(blocks: AskBlock[], marker: Marker, start: number, text: string) {
  const last = blocks.at(-1);
  if (last?.kind === "list" && last.marker === marker) last.items.push(inline(text));
  else blocks.push({ kind: "list", marker, start, items: [inline(text)] });
}

function pushText(blocks: AskBlock[], text: string) {
  if (!text) return;
  if (WHOLE_QUOTE.test(text) && text.length >= QUOTE_MIN) { blocks.push({ kind: "quote", text }); return; }
  const listed = enumeration(text);
  if (listed) {
    pushText(blocks, listed.lead);
    blocks.push({ kind: "list", marker: listed.marker, start: listed.start, items: listed.items.map(inline) });
    return;
  }
  const parts = text.split(INLINE_BULLET);
  if (parts.length > 1) {
    pushText(blocks, parts[0]!);
    blocks.push({ kind: "list", marker: "bullet", start: 1, items: parts.slice(1).map(inline) });
    return;
  }
  const said = sentences(text);
  if (text.length > PROSE_SPLIT && said.length >= 3) {
    const intro = said.at(-1)!.endsWith(":") ? said.pop()! : null;
    blocks.push({ kind: "text", spans: inline(said[0]!) });
    blocks.push({ kind: "list", marker: "bullet", start: 1, items: said.slice(1).map(inline) });
    if (intro) blocks.push({ kind: "text", spans: inline(intro) });
    return;
  }
  blocks.push({ kind: "text", spans: inline(text) });
}

function blocksOf(lines: string[]): AskBlock[] {
  const blocks: AskBlock[] = [];
  for (const line of lines) {
    const item = ITEM.exec(line);
    if (!item) { pushText(blocks, line); continue; }
    if (item[1]) pushItem(blocks, "bullet", 1, item[4]!);
    else if (item[2]) pushItem(blocks, "number", Number(item[2]), item[4]!);
    else pushItem(blocks, "letter", item[3]!.charCodeAt(0) - 96, item[4]!);
  }
  return blocks;
}

function quotesApart(lines: string[]): string[] {
  return lines.flatMap(line => {
    const quoted = TRAILING_QUOTE.exec(line);
    return quoted && quoted[2]!.length >= QUOTE_MIN && !ITEM.test(line) ? [quoted[1]!, quoted[2]!] : [line];
  });
}

function takeAsking(lines: string[]): { lines: string[]; asking: string | null } {
  let at = lines.length - 1;
  while (at > 0 && WHOLE_QUOTE.test(lines[at]!)) at--;
  const line = lines[at];
  if (line === undefined || WHOLE_QUOTE.test(line)) return { lines, asking: null };
  const item = ITEM.exec(line);
  const said = sentences(item ? item[4]! : line);
  const quoted = at < lines.length - 1;
  let ask = said.length - 1;
  while (quoted && ask > 0 && said[ask]!.endsWith(":")) ask--;
  if (!ASKING.test(said[ask]!) || (item && said.length < 2)) return { lines, asking: null };
  const rest = said.filter((_, i) => i !== ask).join(" ");
  const kept = rest ? [item ? `${line.slice(0, line.length - item[4]!.length)}${rest}` : rest] : [];
  return { lines: [...lines.slice(0, at), ...kept, ...lines.slice(at + 1)], asking: said[ask]! };
}

export function askBody(question: string, title?: string | null): AskBody {
  const all = question.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
  const named = title?.trim() || null;
  const heading = named !== null && all.length > 0 && repeats(named, all[0]!) ? null : named;
  const required = all.length > 1 ? REQUIREMENT.exec(all.at(-1)!) : null;
  const { lines, asking } = takeAsking(quotesApart(required ? all.slice(0, -1) : all));
  return { title: heading, blocks: blocksOf(lines), asking, requirement: required ? required[1]!.trim() : null };
}
