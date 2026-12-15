import assert from "node:assert/strict";
import { test } from "node:test";
import { GAP_MAX, GAP_MIN, TILE_MIN, botGrid, cellStyle, gridColumns, tileMinWidth } from "../components/radar/botGrid";

const TILE = 60;
const widthFor = (fit: number) => fit * TILE + (fit - 1) * GAP_MIN;

const EXPECTED: Record<number, number[]> = {
  1: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  2: [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
  3: [1, 2, 3, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  4: [1, 2, 3, 4, 3, 3, 4, 4, 3, 4, 4, 4, 4, 4, 4, 4],
  5: [1, 2, 3, 4, 5, 3, 4, 4, 5, 5, 4, 4, 5, 5, 5, 4],
  6: [1, 2, 3, 4, 5, 6, 4, 4, 5, 5, 6, 6, 5, 5, 5, 6],
  7: [1, 2, 3, 4, 5, 6, 7, 4, 5, 5, 6, 6, 7, 7, 5, 6],
};

for (const [fit, columns] of Object.entries(EXPECTED)) {
  test(`columns for 1 to 16 bots when ${fit} tiles fit`, () => {
    const width = widthFor(Number(fit));
    assert.deepEqual(columns.map((_, index) => gridColumns(index + 1, width, TILE)), columns);
    assert.deepEqual(columns.map((_, index) => gridColumns(index + 1, width + TILE - 1, TILE)), columns);
  });
}

test("rows stay balanced: never more rows than needed and the last row is the only short one", () => {
  for (let fit = 1; fit <= 8; fit++) for (let count = 1; count <= 16; count++) {
    const columns = gridColumns(count, widthFor(fit), TILE);
    const rows = Math.ceil(count / columns);
    assert.ok(columns <= fit, `${count} bots, ${fit} fit: ${columns} columns`);
    assert.equal(rows, Math.ceil(count / fit));
    assert.ok(columns - (count - (rows - 1) * columns) < rows, `${count} bots, ${fit} fit: last row too short`);
  }
});

test("the reported examples", () => {
  const five = widthFor(5);
  assert.deepEqual([11, 10, 12, 7, 6].map(count => gridColumns(count, five, TILE)), [4, 5, 4, 4, 3]);
});

test("a short last row starts so that it is centred", () => {
  const grid = botGrid(11, widthFor(5), TILE);
  assert.equal(grid.columns, 4);
  assert.equal(grid.lastStart, 2);
  assert.equal(cellStyle(grid, 7, 11), undefined);
  assert.deepEqual(cellStyle(grid, 8, 11), { gridColumnStart: 2 });
  assert.equal(cellStyle(grid, 9, 11), undefined);
  assert.equal(botGrid(10, widthFor(5), TILE).lastStart, 0);
  assert.equal(botGrid(7, widthFor(5), TILE).lastStart, 2);
  assert.equal(botGrid(13, widthFor(5), TILE).lastStart, 3);
});

test("tiles fit the width, gaps stay within bounds and tiles never shrink below the label", () => {
  for (const width of [180, 214, 244, 262, 300, 342, 374, 444, 600, 900]) for (let count = 1; count <= 16; count++) {
    const grid = botGrid(count, width, TILE);
    assert.ok(grid.columns * grid.tile + (grid.columns - 1) * grid.gap <= width + 0.01, `${count} at ${width} overflows`);
    if (grid.columns > 1) assert.ok(grid.gap >= GAP_MIN && grid.gap <= GAP_MAX, `${count} at ${width}: gap ${grid.gap}`);
    if (width >= TILE) assert.ok(grid.tile >= TILE, `${count} at ${width}: tile ${grid.tile}`);
  }
});

test("spare width widens gaps a little", () => {
  assert.equal(botGrid(4, widthFor(4), TILE).gap, GAP_MIN);
  const roomy = botGrid(4, widthFor(4) + 40, TILE);
  assert.ok(roomy.gap > GAP_MIN && roomy.gap <= GAP_MAX);
  assert.equal(botGrid(6, 900, TILE).gap, GAP_MAX);
});

test("minimum tile fits the widest label and keeps a touch target", () => {
  assert.equal(tileMinWidth(10), TILE_MIN);
  assert.equal(tileMinWidth(51.2), 56);
});
