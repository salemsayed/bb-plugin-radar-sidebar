export type AskBlock =
  | { kind: "text"; text: string }
  | { kind: "list"; start: number | null; items: string[] };

export interface AskBody { title: string | null; blocks: AskBlock[]; asking: string | null }

const ITEM = /^(?:[-*•‣]|(\d{1,3})[.)])\s+(\S.*)$/u;
const ASKING = /[?؟]["'”»)]*$/u;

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

export function askBody(question: string, title?: string | null): AskBody {
  const lines = question.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const named = title?.trim() || null;
  const repeated = named !== null && lines.length > 0 && repeats(named, lines[0]!);
  const blocks = blocksOf(lines);
  const last = blocks.at(-1);
  const asking = last?.kind === "text" && ASKING.test(last.text) ? last.text : null;
  return { title: repeated ? null : named, blocks: asking === null ? blocks : blocks.slice(0, -1), asking };
}
