import { SALEM, type DeskRow, type Item, type Overview, type Queue } from "./shapes";
import { plainText } from "./refs";
import type { Hold } from "./writes";

export interface BotRef { key: string; name: string; chat: string; private: boolean }

export interface ItemRow { kind: "item"; id: string; bot: BotRef; item: Item; hold: Hold | null }
export interface DeskWaitRow { kind: "desk"; id: string; bot: BotRef; desk: DeskRow }
export interface ThreadWaitRow { kind: "thread"; id: string; threadId: string; title: string; at: number }
export type WaitRow = ItemRow | DeskWaitRow | ThreadWaitRow;

export interface WaitGroup { bot: BotRef; rows: (ItemRow | DeskWaitRow)[]; owes: number }
export interface LaterRow { id: string; bot: BotRef; item: Item }
export interface BotTally { asks: number; closed: number; later: number; owes: number }

export interface Waits {
  groups: WaitGroup[];
  threads: ThreadWaitRow[];
  later: LaterRow[];
  count: number;
  tally: ReadonlyMap<string, BotTally>;
}

export interface WaitThread { id: string; title: string; at: number }

export interface WaitsInput {
  overview: Overview | null;
  queue: Queue | null;
  threads?: readonly WaitThread[];
  holds?: ReadonlyMap<string, Hold>;
  now: number;
  bot?: string | null;
}

export function deskNeedsYou(desk: Pick<DeskRow, "label" | "ready" | "openItems">): boolean {
  return desk.label === "needs-you" && !(desk.openItems > 0 && desk.ready === 0);
}

const byOpened = (a: ItemRow | DeskWaitRow, b: ItemRow | DeskWaitRow) => {
  const at = (row: ItemRow | DeskWaitRow) => row.kind === "item" ? row.item.openedAt : row.desk.updatedAt;
  const rank = (row: ItemRow | DeskWaitRow) => row.kind === "desk" ? 2 : row.item.kind === "question" ? 0 : 1;
  return rank(a) - rank(b) || at(a) - at(b) || a.id.localeCompare(b.id);
};

export function buildWaits({ overview, queue, threads = [], holds = new Map(), now, bot = null }: WaitsInput): Waits {
  const live = new Map([...holds].filter(([, hold]) => hold.until > now));
  const ordered = (overview?.bots ?? []).map((row, index) => ({ row, index })).sort((a, b) => a.row.order - b.row.order || a.index - b.index).map(({ row }) => row);
  const groups = new Map<string, WaitGroup>();
  const later: LaterRow[] = [];
  const tally = new Map<string, BotTally>();
  const group = (ref: BotRef) => {
    let found = groups.get(ref.key);
    if (!found) { found = { bot: ref, rows: [], owes: 0 }; groups.set(ref.key, found); }
    return found;
  };
  const count = (key: string) => {
    let found = tally.get(key);
    if (!found) { found = { asks: 0, closed: 0, later: 0, owes: 0 }; tally.set(key, found); }
    return found;
  };
  const refs = new Map<string, BotRef>();
  for (const row of ordered) refs.set(row.key, { key: row.key, name: row.name, chat: row.chat, private: row.private });
  const refOf = (key: string) => refs.get(key) ?? { key, name: key, chat: "", private: false };

  for (const row of ordered) {
    const ref = refOf(row.key);
    const target = group(ref);
    const closed = row.closedUnseen.filter(item => item.waitsOn === SALEM);
    for (const item of [...row.open, ...closed]) {
      if (live.has(item.id)) continue;
      target.rows.push({ kind: "item", id: item.id, bot: ref, item, hold: null });
    }
    for (const item of row.later) if (!live.has(item.id)) later.push({ id: item.id, bot: ref, item });
    target.owes = row.owes.length;
    const tallied = count(row.key);
    tallied.asks += row.open.filter(item => !live.has(item.id)).length;
    tallied.closed += closed.filter(item => !live.has(item.id)).length;
    tallied.later += row.later.filter(item => !live.has(item.id)).length;
    tallied.owes = row.owes.length;
  }
  for (const [id, hold] of live) {
    const ref = refOf(hold.item.bot);
    group(ref).rows.push({ kind: "item", id, bot: ref, item: hold.item, hold });
  }
  for (const desk of queue?.desks ?? []) {
    if (!deskNeedsYou(desk)) continue;
    const ref = refOf(desk.bot);
    group(ref).rows.push({ kind: "desk", id: `desk:${desk.id}`, bot: ref, desk });
    count(desk.bot).asks += 1;
  }

  const shown = [...groups.values()]
    .filter(entry => (bot === null || entry.bot.key === bot) && (entry.rows.length > 0 || entry.owes > 0))
    .map(entry => ({ ...entry, rows: [...entry.rows].sort(byOpened) }));
  const asked = new Set(shown.flatMap(entry => entry.rows.flatMap(row => row.kind === "item" ? [row.item.asker] : row.desk.thread ? [row.desk.thread] : [])));
  const threadRows: ThreadWaitRow[] = bot === null
    ? threads.filter(thread => !asked.has(thread.id)).map(thread => ({ kind: "thread" as const, id: `thread:${thread.id}`, threadId: thread.id, title: thread.title, at: thread.at })).sort((a, b) => a.at - b.at)
    : [];
  const laterShown = later.filter(row => bot === null || row.bot.key === bot)
    .sort((a, b) => (a.item.laterUntil ?? Infinity) - (b.item.laterUntil ?? Infinity) || a.item.openedAt - b.item.openedAt);
  const rows = shown.reduce((sum, entry) => sum + entry.rows.length, 0) + threadRows.length;
  return { groups: shown, threads: threadRows, later: laterShown, count: rows, tally };
}

export function headline(item: Item, max = 140): string {
  const whole = item.kind === "question" ? item.body.question : item.kind === "alert" ? item.body.title : item.body.request;
  const line = plainText(whole.split("\n", 1)[0] ?? "").trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
