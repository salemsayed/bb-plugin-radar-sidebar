import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WaitsList } from "../components/radar/needs/WaitsList";
import { focusOf, stackOf, STACK_ROWS } from "../lib/bots/folds";
import type { LiveWaits } from "../lib/bots/live";
import { item as itemShape, overview as overviewShape } from "../lib/bots/shapes";
import { buildWaits } from "../lib/bots/waits";
import type { Hold } from "../lib/bots/writes";
import { T, wire } from "./fixtures/botsWire";

const MIN = 60_000;

type Wire = ReturnType<typeof wire.alert>;

function waitsOf(open: Wire[], closedUnseen: Wire[] = [], held: Wire[] = [], isPrivate = false) {
  const parsed = overviewShape.parse({
    version: 1,
    bots: [
      { key: "personal", name: "Personal Bot", chat: "thr_chat_personal", private: isPrivate, order: 1, open: open.filter(row => row.bot === "personal"), later: [], closedUnseen: [], owes: [] },
      { key: "work", name: "Work Bot", chat: "thr_chat_work", private: false, order: 2, open: open.filter(row => row.bot === "work"), later: [], closedUnseen, owes: [] },
    ],
  });
  const holds = new Map<string, Hold>();
  for (const row of held) {
    const item = itemShape.parse(row);
    holds.set(item.id, { item, action: "seen", until: T + 1_000 });
  }
  return buildWaits({ overview: parsed, queue: null, holds, now: T });
}

const groupsOf = (...args: Parameters<typeof waitsOf>) => waitsOf(...args).groups;

const alerts = [wire.alert("a1", "work", "Nightly build failed on main"), wire.alert("a2", "work", "Disk is 91% full"), wire.alert("a3", "work", "Backup finished")];
const early = wire.question("q1", "work", "Merge the fix today?", { openedAt: T - 50 * MIN });
const late = wire.question("q2", "work", "Rename the release?", { openedAt: T - 5 * MIN });

test("nothing open, nothing to fold", () => {
  assert.deepEqual(focusOf(groupsOf([]), null), { open: null, folds: false });
});

test("a lone item is open and cannot be folded", () => {
  assert.deepEqual(focusOf(groupsOf([alerts[0]!]), null), { open: "a1", folds: false });
  assert.deepEqual(focusOf(groupsOf([alerts[0]!]), { id: null }), { open: "a1", folds: false });
});

test("several alerts stay rows until one is picked", () => {
  assert.deepEqual(focusOf(groupsOf(alerts), null), { open: null, folds: true });
  assert.deepEqual(focusOf(groupsOf(alerts), { id: "a2" }), { open: "a2", folds: true });
});

test("questions come before alerts within a bot, and the first one is open by default", () => {
  const groups = groupsOf([...alerts, late, early]);
  assert.deepEqual(groups[0]!.rows.map(row => row.id), ["q1", "q2", "a1", "a2", "a3"]);
  assert.deepEqual(focusOf(groups, null), { open: "q1", folds: true });
});

test("a private bot's question is not the one opened by default", () => {
  const secret = wire.question("p1", "personal", "A private question?");
  assert.equal(focusOf(groupsOf([secret, ...alerts, late], [], [], true), null).open, "q2");
  assert.equal(focusOf(groupsOf([secret, ...alerts], [], [], true), null).open, null);
  assert.equal(focusOf(groupsOf([secret, ...alerts, late], [], [], true), { id: "p1" }).open, "p1");
});

test("a pick wins over the default, and folding everything is a pick too", () => {
  const groups = groupsOf([...alerts, early, late]);
  assert.equal(focusOf(groups, { id: "q2" }).open, "q2");
  assert.equal(focusOf(groups, { id: null }).open, null);
});

test("a pick that left the list falls back to the default", () => {
  assert.equal(focusOf(groupsOf([...alerts, late]), { id: "q1" }).open, "q2");
});

test("rows a bot closed and rows showing their receipt do not count", () => {
  const closed = wire.question("c1", "work", "Old question", { state: "withdrawn", answer: "Dropped", closedAt: T - MIN });
  assert.deepEqual(focusOf(groupsOf([alerts[0]!], [closed]), null), { open: "a1", folds: false });
  assert.deepEqual(focusOf(groupsOf([alerts[0]!, early], [], [early]), null), { open: "a1", folds: false });
});

const six = ["r1", "r2", "r3", "r4", "r5", "r6"].map(id => ({ id }));

test("a bot with up to four rows shows them all", () => {
  assert.deepEqual(stackOf(six.slice(0, STACK_ROWS + 1), null, false), { rows: six.slice(0, 4), more: 0, folds: false });
});

test("a bot with more rows shows three and counts the rest", () => {
  const stack = stackOf(six, null, false);
  assert.deepEqual(stack.rows.map(row => row.id), ["r1", "r2", "r3"]);
  assert.equal(stack.more, 3);
  assert.equal(stack.folds, true);
});

test("the open row stays in view under the fold, and unfolding shows everything", () => {
  const stack = stackOf(six, "r5", false);
  assert.deepEqual(stack.rows.map(row => row.id), ["r1", "r2", "r3", "r5"]);
  assert.equal(stack.more, 2);
  assert.deepEqual(stackOf(six, "r5", true), { rows: six, more: 0, folds: true });
});

test("a busy bot's rows fold in the list while the heading still counts them all", () => {
  const many = ["b1", "b2", "b3", "b4", "b5", "b6"].map((id, index) => wire.alert(id, "work", `Alert number ${index + 1}`, { openedAt: T - (60 - index) * MIN }));
  const waits = waitsOf(many);
  const live: LiveWaits = { waits, ready: true, stale: null, writing: { busy: new Map(), holds: new Map(), errors: new Map() }, run: async () => null, place: async () => null };
  const markup = renderToStaticMarkup(createElement(WaitsList, { live, now: T, nav: { openThread: () => undefined } }));
  assert.match(markup, /data-count="6"/);
  assert.equal(markup.match(/class="rw-peek"/g)?.length, 3);
  assert.match(markup, /class="rw-more"[^>]*aria-expanded="false"[^>]*><span>3 more<\/span>/);
  assert.doesNotMatch(markup, /Alert number 4/);
});
