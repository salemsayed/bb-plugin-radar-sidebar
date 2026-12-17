import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { botsCalls, type PluginCaller } from "../lib/bots/calls";
import { item as itemShape, overview } from "../lib/bots/shapes";
import { buildWaits } from "../lib/bots/waits";
import { createWrites } from "../lib/bots/writes";
import { WaitsList } from "../components/radar/needs/WaitsList";
import { draftSignature } from "../components/radar/needs/Drafts";
import { T, wire } from "./fixtures/botsWire";

const talk = { name: "ERBareeq Bot", waiting: false, entries: [
  { by: "salem", text: "how is that related to the erp?", at: T - 60_000 },
  { by: "owner", text: "The log feeds the ERP batch.", at: T - 30_000, revised: true },
] };
const card = wire.question("e1", "erbareeq", "How should I handle the move to 14 Dec?", { contentRevision: "rev2", clarify: talk },
  { options: ["Leave it on 15 Dec", "Move only the log date"], recommend: "Move only the log date", why: "The ERP stays right." });

test("Ask about this sends a question to item.clarify with the card's revision and leaves no receipt", async () => {
  const calls: { method: string; input: unknown }[] = [];
  const caller: PluginCaller = { plugins: { callRpc: async ({ method, input, outputSchema }) => {
    calls.push({ method, input });
    return outputSchema.parse({ item: { ...card, clarify: { ...talk, waiting: true, entries: [...talk.entries, { by: "salem", text: "and accounting?", at: T }] } } });
  } } };
  const before = itemShape.parse(card);
  const writes = createWrites({ write: botsCalls(caller).write, written: () => undefined, now: () => T, later: () => undefined });
  const result = await writes.run("e1", "clarify", "  and accounting?  ", undefined, before);
  assert.equal(result?.state, "open");
  assert.equal(result?.kind === "question" && result.clarify?.waiting, true);
  assert.deepEqual(calls, [{ method: "item.clarify", input: { id: "e1", text: "and accounting?", expected: { contentRevision: "rev2", state: "open", openedAt: before.openedAt, laterUntil: null } } }]);
  assert.equal(writes.get().holds.size, 0);
  assert.equal(await writes.run("e1", "clarify", "   ", undefined, before), null);
  assert.equal(calls.length, 1);
});

test("the card shows the exchange under its options and offers a question beside the answer", () => {
  const data = overview.parse({ version: 1, bots: [{ key: "erbareeq", name: "ERBareeq Bot", chat: "thr_chat_erbareeq", order: 1, open: [card], later: [], closedUnseen: [], owes: [] }] });
  const live = { waits: buildWaits({ overview: data, queue: null, threads: [], holds: new Map(), now: T }), ready: true, stale: null,
    writing: { busy: new Map(), holds: new Map(), errors: new Map() }, run: async () => null, place: async () => null };
  const markup = renderToStaticMarkup(createElement(WaitsList, { live, now: T, nav: { openThread: () => undefined } }));
  assert.ok(markup.indexOf("Move only the log date") < markup.indexOf("You asked"));
  assert.match(markup, /ERBareeq replied and updated the choices/);
  assert.match(markup, /Or type an answer or a question/);
  assert.doesNotMatch(markup, /Waiting for ERBareeq/);
});

test("a form card offers a question too, and its typed values survive the bot rewording the card", () => {
  const fields = [{ key: "qty", label: "Quantity", options: [] }, { key: "unit", label: "Unit", options: ["Box", "Piece"] }];
  const form = wire.question("e2", "erbareeq", "How many to reorder?", { contentRevision: "rev1", clarify: { name: "ERBareeq Bot", waiting: false, entries: [] } },
    { options: [], recommend: null, why: "Stock is low.", fields });
  const data = overview.parse({ version: 1, bots: [{ key: "erbareeq", name: "ERBareeq Bot", chat: "thr_chat_erbareeq", order: 1, open: [form], later: [], closedUnseen: [], owes: [] }] });
  const live = { waits: buildWaits({ overview: data, queue: null, threads: [], holds: new Map(), now: T }), ready: true, stale: null,
    writing: { busy: new Map(), holds: new Map(), errors: new Map() }, run: async () => null, place: async () => null };
  const markup = renderToStaticMarkup(createElement(WaitsList, { live, now: T, nav: { openThread: () => undefined } }));
  assert.match(markup, /Or type an answer or a question/);
  const before = itemShape.parse(form);
  const reworded = itemShape.parse({ ...form, contentRevision: "rev2", body: { ...(form.body as object), question: "How many boxes to reorder this week?" } });
  const regrouped = itemShape.parse({ ...form, contentRevision: "rev3", body: { ...(form.body as object), fields: [fields[0]] } });
  assert.ok(before.kind === "question" && reworded.kind === "question" && regrouped.kind === "question");
  assert.equal(draftSignature(reworded), draftSignature(before));
  assert.notEqual(draftSignature(regrouped), draftSignature(before));
  const plain = itemShape.parse(card);
  const replaced = itemShape.parse({ ...card, body: { ...(card.body as object), options: ["Leave it", "Move it"], recommend: "Move it" } });
  assert.ok(plain.kind === "question" && replaced.kind === "question");
  assert.notEqual(draftSignature(replaced), draftSignature(plain));
});
