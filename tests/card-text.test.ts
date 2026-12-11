import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { plainText, textParts } from "../lib/bots/refs";
import { item as itemShape, type Item } from "../lib/bots/shapes";
import { headline, type ItemRow } from "../lib/bots/waits";
import { ItemCard, type CardActions } from "../components/radar/needs/ItemCard";
import { T, wire } from "./fixtures/botsWire";

const BOT = { key: "store", name: "Store Bot", chat: "thr_chat_store", private: false };
const actions: CardActions = { busy: undefined, error: undefined, run: () => undefined, openThread: () => undefined };

function card(item: Item): string {
  const row: ItemRow = { kind: "item", id: item.id, bot: BOT, item, hold: null };
  return renderToStaticMarkup(createElement(ItemCard, { row, now: T, hidden: false, onReveal: () => undefined, actions }));
}

test("a thread reference becomes a thread part, with its message when it names one", () => {
  assert.deepEqual(textParts("See @thread:thr_abc123 and @thread:thr_def456#msg=42."), [
    { kind: "text", text: "See " },
    { kind: "thread", thread: "thr_abc123", seq: null },
    { kind: "text", text: " and " },
    { kind: "thread", thread: "thr_def456", seq: 42 },
    { kind: "text", text: "." },
  ]);
});

test("text with no reference is one text part, and line breaks stay in it", () => {
  assert.deepEqual(textParts("First line\nsecond line"), [{ kind: "text", text: "First line\nsecond line" }]);
  assert.deepEqual(textParts(""), []);
  assert.deepEqual(textParts("salem@thread.example or @threads:x"), [{ kind: "text", text: "salem@thread.example or @threads:x" }]);
});

test("as plain text a reference reads the thread, and the headline stays a plain string", () => {
  assert.equal(plainText("Asked in @thread:thr_abc123#msg=4 (a former chat of Home Bot)."), "Asked in the thread (a former chat of Home Bot).");
  const alert = itemShape.parse(wire.alert("a1", "store", "Look at @thread:thr_abc123 first"));
  assert.equal(headline(alert), "Look at the thread first");
});

test("a card shows a thread reference as a link and keeps the rest as text", () => {
  const question = itemShape.parse(
    wire.question("q1", "store", "Refund the mug?\nAsked before the switch in @thread:thr_oldchat (a former chat of Store Bot).", {}, { why: "See @thread:thr_why#msg=9" }),
  );
  const markup = card(question);
  assert.equal(markup.match(/<button type="button" class="rw-link">the thread<\/button>/g)?.length, 2);
  assert.match(markup, /Refund the mug\?\nAsked before the switch in <button/);
  assert.match(markup, /<\/button> \(a former chat of Store Bot\)\./);
  assert.doesNotMatch(markup, /@thread:/);
  const alert = itemShape.parse({ ...wire.alert("a2", "store", "Printer jam"), body: { title: "Printer jam", text: "Tray 2.\n\nFrom @thread:thr_oldchat.", link: null } });
  assert.match(card(alert), /Tray 2\.\n\nFrom <button type="button" class="rw-link">the thread<\/button>\./);
});
