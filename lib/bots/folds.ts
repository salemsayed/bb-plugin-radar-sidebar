import type { WaitGroup } from "./waits";

export type Picked = { id: string | null } | null;

export interface Focus { open: string | null; folds: boolean }

export function focusOf(groups: readonly WaitGroup[], picked: Picked): Focus {
  const rows = groups.flatMap(group => group.rows.flatMap(row => row.kind === "item" && row.hold === null && row.item.state !== "withdrawn" ? [row] : []));
  if (rows.length <= 1) return { open: rows[0]?.id ?? null, folds: false };
  if (picked !== null && (picked.id === null || rows.some(row => row.id === picked.id))) return { open: picked.id, folds: true };
  return { open: rows.find(row => row.item.kind === "question" && !row.bot.private)?.id ?? null, folds: true };
}

export function inboxGroups(groups: readonly WaitGroup[]): WaitGroup[] {
  const score = (group: WaitGroup) => {
    let tier = 4;
    let oldest = Infinity;
    for (const row of group.rows) {
      const rank = row.kind === "desk" ? 1 : row.hold || row.item.state === "withdrawn" ? 3 : row.item.kind === "question" ? 0 : 2;
      if (rank > tier) continue;
      const at = row.kind === "desk" ? row.desk.updatedAt : row.item.openedAt;
      oldest = rank < tier ? at : Math.min(oldest, at);
      tier = rank;
    }
    return { tier, oldest };
  };
  return groups.map(group => ({ group, ...score(group) }))
    .sort((a, b) => a.tier - b.tier || a.oldest - b.oldest)
    .map(entry => entry.group);
}

export const STACK_ROWS = 3;

export interface Stack<Row> { rows: readonly Row[]; more: number; folds: boolean }

export function stackOf<Row extends { id: string }>(rows: readonly Row[], open: string | null, unfolded: boolean): Stack<Row> {
  const folds = rows.length > STACK_ROWS + 1;
  if (!folds || unfolded) return { rows, more: 0, folds };
  const shown = rows.filter((row, index) => index < STACK_ROWS || row.id === open);
  return { rows: shown, more: rows.length - shown.length, folds };
}
