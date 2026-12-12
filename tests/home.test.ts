import assert from "node:assert/strict";
import { test } from "node:test";
import { boardRows } from "../components/radar/board";
import { botsCalls, ItemChanged, type PluginCaller } from "../lib/bots/calls";
import { createFeed } from "../lib/bots/feed";
import { activityWords, homeTimeline, matches, normalize, reviewWords } from "../lib/bots/home";
import { together } from "../lib/bots/poller";
import { rosterOf } from "../lib/bots/roster";
import { item, overview, queue, type Item, type Queue } from "../lib/bots/shapes";
import { homeSource } from "../lib/bots/sources";
import { buildWaits } from "../lib/bots/waits";
import { appendBoard, workBoard, type WorkBoard } from "../lib/bots/work";
import { createWrites, HOLD_MS, type Hold } from "../lib/bots/writes";
import { overviewWire, PRIVATE_TEXT, queueWire, T, wire } from "./fixtures/botsWire";

function example(desks: Queue = queue.parse(queueWire()), board: WorkBoard | null = null, holds?: Map<string, Hold>, only?: string) {
  const data = overview.parse(overviewWire(3));
  const owner = data.bots.find(bot => bot.key === "work")!;
  owner.owes.push(item.parse({ ...wire.handoff("from-private", "work", "Test-only handoff"), bot: "personal" }));
  const roster = rosterOf(null, data, desks);
  const waits = buildWaits({ overview: data, queue: desks, now: T, holds, bot: only,
    threads: [{ id: "thr_fix", title: "Duplicate worker", at: T }, { id: "thr_other", title: "Pick a branch", at: T }] });
  const rows = boardRows({ roster, waits, now: T, threads: [], activeThreadId: null });
  return homeTimeline(waits, data, board, desks, rows, T, only);
}

test("a question, desk and waiting thread for the same decision take one place", () => {
  const desks = queue.parse(queueWire());
  const linked = { ...desks.desks[1]!, bot: "work", thread: "thr_fix", questionOnly: true };
  const make = (extra = {}) => example({ desks: [{ ...linked, ...extra }], proposed: 2 });
  const plan = make();
  assert.deepEqual(plan.now.map(row => row.kind), ["item", "item", "rules", "thread", "item", "item"]);
  assert.deepEqual(plan.saved.map(row => row.id), ["w3"]);
  const row = plan.now.find(entry => entry.id === "w1");
  assert.ok(row?.kind === "item");
  assert.equal(row.desk?.id, linked.id);
  assert.ok(reviewWords(row).includes("mona"));
  for (const extra of [{ questionOnly: false }, { thread: "another" }, { openItems: 2 }]) {
    const next = make(extra);
    assert.deepEqual(next.now.slice(2, 4).map(row => row.kind), ["desk", "rules"]);
  }
});

test("receipts keep their own place without inflating the next decision or duplicating history", () => {
  const current = item.parse(wire.question("w1", "work", "Sent?", { state: "answered" }));
  const holds = new Map<string, Hold>([[current.id, { item: current, action: "answer", until: T + HOLD_MS }]]);
  const board = workBoard.parse({ work: [], version: 3, results: [current] });
  const plan = example({ desks: [] }, board, holds);
  assert.deepEqual(plan.receipts.map(row => row.id), ["w1"]);
  assert.equal([...plan.now, ...plan.activity].some(row => row.id === "w1"), false);
});

test("private questions, handoffs, unknown desks and private notes are absent from search terms", () => {
  const desk = queue.parse(queueWire()).desks[0]!;
  const board = workBoard.parse({ version: 1, results: [wire.question("closed", "personal", "Private name", { answer: "Test-only number" })],
    work: [{ id: "job", bot: "personal", title: "Test-only assignment", note: "Test-only note", evidence: "Test-only source", source: "thr_secret:2",
      revision: 1, phase: "completed", due: null, at: T, thread: "thr_example", dependency: null }] });
  const plan = example({ desks: [{ ...desk, bot: "unknown", label: "done", title: "Test-only desk", summary: "Test-only description" }] }, board);
  const indexed = [...plan.now.map(reviewWords), ...plan.activity.map(activityWords)].join(" ");
  assert.ok(!indexed.includes(normalize(PRIVATE_TEXT)));
  assert.doesNotMatch(indexed, /test-only|private name/);
  assert.match(indexed, /payroll export/);
  assert.equal(plan.activity.find(row => row.id === "job")?.original, undefined);
});

test("work with a deadline, failed delivery, and evidence are searchable in a bot’s own panel", () => {
  const board = workBoard.parse({ version: 1, results: [wire.question("receipt", "work", "Confirm?", { state: "answered", answer: "Thursday morning" })],
    receipts: [{ id: "receipt", thread: "thr_last", state: "failed", redirected: true, retries: 1 }],
    work: [{ id: "job", bot: "work", title: "Supplier", note: "Pick a date", evidence: "Carrier slip", source: "thr_home:42",
      revision: 2, phase: "waiting", due: T - 1, at: T, thread: "thr_job", dependency: "w3" }] });
  const plan = example({ ...queue.parse(queueWire()), proposed: 3 }, board, undefined, "work");
  assert.ok(plan.now.every(row => "bot" in row && row.bot.key === "work"));
  assert.ok(plan.activity.every(row => row.bot === "work"));
  assert.deepEqual(plan.activity.slice(0, 2).map(row => row.id), ["job", "receipt"]);
  assert.deepEqual(plan.activity[0]?.original, { thread: "thr_home", seq: 42 });
  assert.equal(plan.activity[0]?.link, "w3");
  assert.ok(matches(activityWords(plan.activity[0]!), ["overdue", "carrier", "date"]));
  assert.ok(matches(activityWords(plan.activity[1]!), ["failed", "redirected", "thursday"]));
});

test("the same query works with Arabic spelling, numerals, pasted line breaks and combining accents", () => {
  assert.ok(matches(normalize("رِسـالة رقم ۱۲٣\nفي المستشفى"), normalize("مستشفي 123 رساله").split(" ")));
  assert.ok(matches(normalize("Café \n  CONTRACT"), ["cafe", "contract"]));
  assert.ok(!matches(normalize("Offer 13"), ["offer", "14"]));
});

test("newer decisions cannot silently mix with older pages of a different version", () => {
  const first = workBoard.parse({ version: 4, results: [wire.alert("a", "work", "New")], work: [], next: { id: "a", at: T } });
  const next = workBoard.parse({ version: 4, results: [wire.alert("b", "work", "Old")], work: [], next: null });
  const combined = appendBoard(first, next);
  assert.deepEqual(combined.results.map(row => row.id), ["a", "b"]);
  assert.equal(combined.next, null);
  assert.throws(() => appendBoard(first, { ...next, version: 5 }));
});

function reminder(initial: Item) {
  let now = T;
  let conflict = false;
  const calls: unknown[] = [];
  const writes = createWrites({
    async write(action, _id, _answer, until, before) {
      calls.push([action, until, before?.state, before?.laterUntil]);
      if (conflict) throw new ItemChanged(initial);
      return { ...initial, state: action === "reopen" ? "open" : "later", laterUntil: until ?? null };
    },
    later() {}, written() {}, now: () => now,
  });
  return { writes, calls, advance: (delta: number) => { now += delta; }, change: () => { conflict = true; } };
}

test("undo restores the previous schedule, respects a competing edit and expires", async () => {
  for (const until of [null, T + 600000]) {
    const first = item.parse(wire.question("id", "work", "Time?", { state: "later", laterUntil: until }));
    const { writes, calls } = reminder(first);
    await writes.run("id", "later", undefined, T + 900000, first);
    assert.equal((await writes.undo("id"))?.laterUntil, until);
    assert.deepEqual(calls[1], ["later", until, "later", T + 900000]);
    assert.equal(writes.get().holds.size, 0);
  }
  const first = item.parse(wire.alert("a", "work", "Date"));
  const stale = reminder(first);
  await stale.writes.run("a", "later", undefined, null, first);
  stale.change();
  assert.equal(await stale.writes.undo("a"), null);
  assert.ok(stale.writes.get().holds.get("a")?.conflict);
  assert.equal(await stale.writes.undo("a"), null);
  assert.equal(stale.calls.length, 2);
  const late = reminder(first);
  await late.writes.run("a", "later", undefined, null, first);
  late.advance(HOLD_MS);
  assert.equal(await late.writes.undo("a"), null);
  assert.equal(late.calls.length, 1);
});

test("a strict remount in the same tick shares one check without losing a later signal", async () => {
  let calls = 0;
  const check = together(() => { calls++; });
  check(); check(); check();
  await Promise.resolve();
  assert.equal(calls, 1);
  check();
  await Promise.resolve();
  assert.equal(calls, 2);
});

test("an older installation falls back, a temporary snapshot failure stays visible", async () => {
  const methods: string[] = [];
  let reason = "temporary error";
  const caller: PluginCaller = { plugins: { async callRpc({ method, outputSchema }) {
    methods.push(method);
    if (method.startsWith("sidebar")) throw new Error(reason);
    return outputSchema.parse(method === "overview" ? overviewWire(2) : { version: 2 });
  } } };
  const feed = createFeed(homeSource(caller, botsCalls(caller), () => T));
  await feed.check();
  assert.equal(feed.get().status, "failing");
  assert.deepEqual(methods, ["sidebar"]);
  reason = "Plugin has no RPC method sidebar";
  await feed.check();
  assert.equal(feed.get().data?.version, 2);
  assert.deepEqual(methods, ["sidebar", "sidebar", "overview.version", "overview"]);
});
