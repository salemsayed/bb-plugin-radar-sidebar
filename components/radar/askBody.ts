export type AskBlock =
  | { kind: "text"; text: string }
  | { kind: "list"; start: number | null; items: string[] };

export interface AskBody { title: string | null; blocks: AskBlock[]; asking: string | null }

const SHORT_ASK = 160;
const ITEM = /^(?:[-*•‣]|(\d{1,3})[.)])\s+(\S.*)$/u;
const ASKING = /[?؟]["'”»)]*$/u;
const SENTENCE_END = /(?<=[\p{L}\p{N})\]»”"'])[.!?؟]["'”»)]*\s+(?=[\p{Lu}\p{N}\p{Lo}])/gu;

export const shortAsk = (text: string) => !text.trim().includes("\n") && text.trim().length <= SHORT_ASK;

const flat = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function repeats(title: string, line: string): boolean {
  const head = flat(title.replace(/[…\s]+$/u, ""));
  return head.length > 0 && flat(line).startsWith(head);
}

function blocksOf(lines: string[]): AskBlock[] {
  const blocks: AskBlock[] = [];
  for (const line of lines) {
    const item = ITEM.exec(line);
    const last = blocks.at(-1);
    if (!item) { blocks.push({ kind: "text", text: line }); continue; }
    const start = item[1] === undefined ? null : Number(item[1]);
    if (last?.kind === "list" && (last.start === null) === (start === null)) last.items.push(item[2]!);
    else blocks.push({ kind: "list", start, items: [item[2]!] });
  }
  return blocks;
}

function closingSentence(text: string): number {
  let cut = -1;
  for (const match of text.matchAll(SENTENCE_END)) cut = match.index + match[0].length;
  return cut;
}

export function askBody(question: string, title?: string | null): AskBody {
  const lines = question.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const named = title?.trim() || null;
  const repeated = named !== null && lines.length > 0 && repeats(named, lines[0]!);
  const blocks = blocksOf(lines);
  const heading = repeated ? null : named;
  const last = blocks.at(-1);
  if (last?.kind !== "text" || !ASKING.test(last.text)) return { title: heading, blocks, asking: null };
  const cut = closingSentence(last.text);
  if (cut <= 0) return { title: heading, blocks: blocks.slice(0, -1), asking: last.text };
  return { title: heading, blocks: [...blocks.slice(0, -1), { kind: "text", text: last.text.slice(0, cut).trim() }], asking: last.text.slice(cut).trim() };
}
