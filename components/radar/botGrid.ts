import type { CSSProperties } from "react";

export const GAP_MIN = 4;
export const GAP_MAX = 12;
export const TILE_MIN = 44;
export const TILE_MAX = 88;
export const LABEL_PAD = 2;
const GAP_SHARE = 0.3;

export interface BotGrid {
  columns: number;
  tile: number;
  gap: number;
  lastStart: number;
}

export function tileMinWidth(labelWidth: number): number {
  return Math.max(TILE_MIN, Math.ceil(labelWidth) + 2 * LABEL_PAD);
}

export function gridColumns(count: number, width: number, minTile: number): number {
  if (count <= 1) return 1;
  const fit = Math.max(1, Math.floor((width + GAP_MIN) / (minTile + GAP_MIN)));
  const rows = Math.ceil(count / fit);
  return Math.ceil(count / rows);
}

export function botGrid(count: number, width: number, minTile: number): BotGrid {
  const columns = gridColumns(count, width, minTile);
  const spare = Math.max(0, width - columns * minTile - (columns - 1) * GAP_MIN);
  const gap = columns > 1 ? Math.min(GAP_MAX, GAP_MIN + spare * GAP_SHARE / (columns - 1)) : 0;
  const room = (width - (columns - 1) * gap) / columns;
  const tile = Math.max(0, Math.min(room, Math.max(TILE_MAX, minTile)));
  const last = count % columns;
  return { columns, tile: Math.floor(tile * 100) / 100, gap: Math.round(gap * 100) / 100, lastStart: last ? columns - last + 1 : 0 };
}

export function sameGrid(a: BotGrid | null, b: BotGrid | null): boolean {
  return !!a && !!b && a.columns === b.columns && a.tile === b.tile && a.gap === b.gap && a.lastStart === b.lastStart;
}

export function gridStyle(grid: BotGrid): CSSProperties {
  return { gridTemplateColumns: `repeat(${grid.columns * 2}, ${(grid.tile - grid.gap) / 2}px)`, columnGap: grid.gap };
}

export function cellStyle(grid: BotGrid, index: number, count: number): CSSProperties | undefined {
  return grid.lastStart && index === count - count % grid.columns ? { gridColumnStart: grid.lastStart } : undefined;
}
