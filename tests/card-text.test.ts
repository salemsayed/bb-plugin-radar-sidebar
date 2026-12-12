import assert from "node:assert/strict";
import { test } from "node:test";
import { Children, createElement, isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { plainText, textParts } from "../lib/bots/refs";
import { item as itemShape, type Item } from "../lib/bots/shapes";
import { headline, type ItemRow } from "../lib/bots/waits";
import { ItemCard, type CardActions } from "../components/radar/needs/ItemCard";
import { LinkedText } from "../components/radar/needs/LinkedText";
import { atMessage, useRadarThreadActions, type RadarThreadActions } from "../components/radar/threadActions";
import { T, wire } from "./fixtures/botsWire";

const BOT = { key: "store", name: "Store Bot", chat: "thr_chat_store", private: false };
const actions: CardActions = { busy: undefined, error: undefined, run: () => undefined, openThread: () => undefined, openAsked: () => undefined };

function card(item: Item): string {
  const row: ItemRow = { kind: "item", id: item.id, bot: BOT, item, hold: null };
  return renderToStaticMarkup(createElement(ItemCard, { row, now: T, hidden: false, fold: null, onReveal: () => undefined, actions }));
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

test("a thread link passes on its message number, and a link without one passes none", () => {
  const opened: unknown[][] = [];
  const tree = LinkedText({ text: "See @thread:thr_abc123 and @thread:thr_def456#msg=42.", onOpen: (...args) => { opened.push(args); } });
  const links = Children.toArray((tree as ReactElement<{ children: unknown }>).props.children as never)
    .filter((part): part is ReactElement<{ onClick: () => void }> => isValidElement(part));
  assert.equal(links.length, 2);
  for (const link of links) link.props.onClick();
  assert.deepEqual(opened, [["thr_abc123", undefined], ["thr_def456", 42]]);
});

test("opening a thread at a message hands the message number to bb's navigation, and opening without one does not", () => {
  const calls: unknown[][] = [];
  const runtime = globalThis as { __bbPluginRuntime?: unknown };
  const saved = runtime.__bbPluginRuntime;
  runtime.__bbPluginRuntime = { pluginSdkApp: { useSdk: () => ({}), useBbNavigate: () => ({ toThread: (...args: unknown[]) => { calls.push(args); } }) } };
  let actions: RadarThreadActions | undefined;
  function Probe() {
    actions = useRadarThreadActions();
    return null;
  }
  try {
    renderToStaticMarkup(createElement(Probe));
  } finally {
    runtime.__bbPluginRuntime = saved;
  }
  actions!.open("thr_def456", atMessage(42));
  actions!.open("thr_abc123", atMessage(undefined));
  actions!.open("thr_abc123");
  actions!.open("thr_abc123", { split: true });
  assert.deepEqual(calls, [["thr_def456", { messageSeq: 42 }], ["thr_abc123", undefined], ["thr_abc123", undefined], ["thr_abc123", { split: true }]]);
});

test("simple emphasis and inline code leave coordinates intact and unmatched punctuation alone", () => {
  const title = "Choose **Thursday** for `v4.2`, see **@thread:thr_example#msg=26**";
  assert.equal(plainText(title), "Choose Thursday for v4.2, see the thread");
  assert.deepEqual(textParts(title).at(-1), { kind: "thread", thread: "thr_example", seq: 26 });
  assert.equal(plainText("2 ** 3 + `unfinished"), "2 ** 3 + `unfinished");
});

test("self-clearing alerts never offer Done and inline markup stays text", () => {
  const auto = itemShape.parse({ ...wire.alert("a", "work", ""), body: { title: "**A** `<span>`", closesItself: true } });
  assert.doesNotMatch(card(auto), />Done</);
  assert.match(card(auto), /<strong>A<.strong> <code>&lt;span&gt;<.code>/);
  assert.match(card(itemShape.parse(wire.alert("a", "work", "A"))), />Done</);
});
