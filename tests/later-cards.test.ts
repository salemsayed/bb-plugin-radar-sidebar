import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItemCard, type CardActions } from "../components/radar/needs/ItemCard";
import { botsCalls } from "../lib/bots/calls";
import { opensAtPlace, opensWhereAsked, placeWithin, PLACE_WAIT_MS, type FindPlace, type Place } from "../lib/bots/place";
import { item as itemShape, overview as overviewShape, type Item } from "../lib/bots/shapes";
import { buildWaits, type ItemRow } from "../lib/bots/waits";
import { T, wire } from "./fixtures/botsWire";

const BOT = { key: "work", name: "Work Bot", chat: "thr_chat_work", private: false };
const actions: CardActions = { busy: undefined, error: undefined, run: () => undefined, openThread: () => undefined, openAsked: () => undefined };
const LONG = `${"Line 3 ran on only 5 days in the last 90. ".repeat(6)}Switch it off?\n\nOptions: Switch off line 3 / Keep it on\nRecommended: Switch off line 3\nAsked before the switch in @thread:thr_former (a former chat of Work Bot).`;

function later(extra: Record<string, unknown> = {}, body: Record<string, unknown> = {}, question = LONG): Item {
  return itemShape.parse(wire.question("l1", "work", question, { state: "later", ...extra }, body));
}

function card(item: Item, open: boolean): string {
  const row: ItemRow = { kind: "item", id: item.id, bot: BOT, item, hold: null };
  return renderToStaticMarkup(createElement(ItemCard, { row, now: T, hidden: false, fold: { open, toggle: () => undefined }, onReveal: () => undefined, actions }));
}

test("Later items are item rows, so they draw as any other row", () => {
  const overview = overviewShape.parse({
    version: 1,
    bots: [{ key: "work", name: "Work Bot", chat: "thr_chat_work", private: false, order: 1, open: [], later: [wire.question("l1", "work", "Approve the banner?", { state: "later" })], closedUnseen: [], owes: [] }],
  });
  const waits = buildWaits({ overview, queue: null, now: T });
  assert.deepEqual(waits.later.map(row => [row.kind, row.id, row.hold]), [["item", "l1", null]]);
  assert.equal(waits.count, 0);
});

test("a folded Later item is a short row that says it is for later and opens on a tap", () => {
  const forever = card(later(), false);
  assert.match(forever, /class="rw-peek" data-state="later"/);
  assert.match(forever, /class="rw-peek-open" aria-expanded="false"/);
  assert.match(forever, /<span class="rw-row-state">Work · Later<\/span>/);
  assert.doesNotMatch(forever, /Answer now/);
  const dated = card(later({ laterUntil: T + 24 * 3_600_000 }), false);
  assert.match(dated, /<span class="rw-row-state">Work · back [^<]+<\/span>/);
});

test("an open Later item shows every line of its text, and can be answered but not put off again", () => {
  const typed = card(later(), true);
  assert.match(typed, /class="rw-card" data-state="later"/);
  assert.match(typed, /Recommended: Switch off line 3\nAsked before the switch in <button type="button" class="rw-link">the thread<\/button> \(a former chat of Work Bot\)\./);
  assert.match(typed, /aria-label="Your answer"/);
  assert.match(typed, />Open chat<\/button>/);
  assert.doesNotMatch(typed, />Later<\/button>/);
  const withButtons = card(later({}, { options: ["Switch off", "Keep it on"], recommend: "Switch off", why: "It is hardly used." }, "Switch off line 3?"), true);
  assert.equal(withButtons.match(/class="rw-option"/g)?.length, 2);
  assert.match(withButtons, /It is hardly used\./);
});

test("an item that still waits keeps its Later button", () => {
  const open = itemShape.parse(wire.question("q1", "work", "Merge the fix today?"));
  const row: ItemRow = { kind: "item", id: open.id, bot: BOT, item: open, hold: null };
  const markup = renderToStaticMarkup(createElement(ItemCard, { row, now: T, hidden: false, fold: null, onReveal: () => undefined, actions }));
  assert.match(markup, />Later<\/button>/);
});

test("a place is the found thread and message, and nothing when the lookup fails or takes too long", async () => {
  const never = () => new Promise<void>(() => undefined);
  const found: Place = { thread: "thr_a", seq: 42 };
  assert.deepEqual(await placeWithin(async () => found, never)("i1", "thr_a"), found);
  assert.equal(await placeWithin(async () => null, never)("i1"), null);
  assert.equal(await placeWithin(async () => { throw new Error("has no rpc method item.place"); }, never)("i1", "thr_a"), null);
  const waits: number[] = [];
  const slow = placeWithin(() => new Promise<Place | null>(() => undefined), async ms => { waits.push(ms); });
  assert.equal(await slow("i1", "thr_a"), null);
  assert.deepEqual(waits, [PLACE_WAIT_MS]);
});

test("a card link opens the thread at the place of its item, and a link that names a message is left alone", async () => {
  const asked: string[][] = [];
  const opened: unknown[][] = [];
  const open = (threadId: string, messageSeq?: number) => { opened.push([threadId, messageSeq]); };
  const places = new Map<string, number | null>([["thr_asker", 77], ["thr_gone", null]]);
  const find: FindPlace = async (itemId, threadId = "") => { asked.push([itemId, threadId]); return { thread: threadId, seq: places.get(threadId) ?? null }; };
  const link = opensAtPlace(find, open, "i1");
  link("thr_other", 9);
  assert.deepEqual(opened, [["thr_other", 9]]);
  assert.deepEqual(asked, []);
  link("thr_asker");
  link("thr_gone");
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(asked, [["i1", "thr_asker"], ["i1", "thr_gone"]]);
  assert.deepEqual(opened, [["thr_other", 9], ["thr_asker", 77], ["thr_gone", undefined]]);
});

test("Open chat opens the thread where the item was raised, at that message, and the asking chat when no place is known", async () => {
  const asked: unknown[][] = [];
  const opened: unknown[][] = [];
  const open = (threadId: string, messageSeq?: number) => { opened.push([threadId, messageSeq]); };
  const places = new Map<string, Place | null>([["i1", { thread: "thr_former", seq: 77 }], ["i2", { thread: "thr_chat", seq: null }], ["i3", null]]);
  const find: FindPlace = async (itemId, threadId) => { asked.push([itemId, threadId]); return places.get(itemId) ?? null; };
  for (const id of ["i1", "i2", "i3"]) opensWhereAsked(find, open, id, "thr_chat")();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(asked, [["i1", undefined], ["i2", undefined], ["i3", undefined]]);
  assert.deepEqual(opened, [["thr_former", 77], ["thr_chat", undefined], ["thr_chat", undefined]]);
});

test("the place call names a thread only when the caller does", async () => {
  const sent: unknown[] = [];
  const calls = botsCalls({ plugins: { callRpc: async ({ method, input, outputSchema }) => { sent.push([method, input]); return outputSchema.parse({ thread: "thr_former", seq: 9 }); } } });
  assert.deepEqual(await calls.place("i1"), { thread: "thr_former", seq: 9 });
  await calls.place("i1", "thr_chat");
  assert.deepEqual(sent, [["item.place", { id: "i1" }], ["item.place", { id: "i1", thread: "thr_chat" }]]);
});
