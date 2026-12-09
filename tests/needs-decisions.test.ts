import assert from "node:assert/strict";
import test from "node:test";
import { openNeeds, withDecisions, type NeedsItem } from "../lib/needs";
import { updateDecision } from "../lib/needsClient";
import { createNeedsServer } from "../lib/needsServer";
import type { Question } from "../lib/questionRecords";

const reminder: NeedsItem = { id: "need_r", bot: "chief", kind: "reminder", text: "Call the bank", due: null, state: "open", snoozeUntil: null, source: {}, key: null, createdAt: "2026-12-09T08:00:00.000Z", closedAt: null, reminders: 0 };
const decision = (extra: Partial<Question> = {}): Question => ({ id: "q_new", bot: "store", source: "need", state: "open", threadId: "coord", askedAt: Date.parse("2026-12-09T09:00:00.000Z"), question: "Raise the margin to 30%?", recommend: "Yes", ...extra });

test("open and later decision records join the lane as decision rows", () => {
  const wake = Date.parse("2026-12-10T07:00:00.000Z");
  const rows = withDecisions([reminder], [
    decision(),
    decision({ id: "q_old", needId: "need_old", state: "later", wakeAt: wake }),
    decision({ id: "q_ask", source: "ask" }),
    decision({ id: "q_outside", bot: null }),
  ]);
  assert.deepEqual(rows.map(row => [row.id, row.kind, row.state, row.questionId]), [
    ["need_r", "reminder", "open", undefined],
    ["q_new", "decision", "open", "q_new"],
    ["need_old", "decision", "snoozed", "q_old"],
  ]);
  assert.equal(rows[2]!.snoozeUntil, new Date(wake).toISOString());
  assert.equal(rows[1]!.recommend, "Yes");
  assert.equal(rows[1]!.source.threadId, "coord");
  assert.deepEqual(openNeeds(rows).map(row => row.id), ["need_r", "q_new", "need_old"]);
});

test("a decision still held as a Needs item shows once, as that item", () => {
  const held: NeedsItem = { ...reminder, id: "need_old", kind: "decision" };
  const rows = withDecisions([held], [decision({ id: "q_old", needId: "need_old" })]);
  assert.deepEqual(rows.map(row => [row.id, row.questionId]), [["need_old", undefined]]);
});

test("the lane list reads Needs items and decision records together", async () => {
  const methods: string[] = [];
  const callRpc = async ({ method }: { method: string }) => {
    methods.push(method);
    if (method === "needs_list") return { items: [reminder] };
    return { questions: [decision()] };
  };
  const server = createNeedsServer({ sdk: { plugins: { callRpc } } } as never);
  const out = await server.handlers.crew_needs_list();
  assert.deepEqual(out.items?.map(row => row.id), ["need_r", "q_new"]);
  assert.deepEqual(methods.sort(), ["bot_questions", "needs_list"]);
  const failing = createNeedsServer({ sdk: { plugins: { callRpc: async ({ method }: { method: string }) => { if (method === "bot_questions") throw new Error("offline"); return { items: [reminder] }; } } } } as never);
  assert.deepEqual(await failing.handlers.crew_needs_list(), { items: null });
});

function core(states: Record<string, "open" | "later" | "closed">) {
  const calls: unknown[] = [];
  let state: "open" | "later" | "closed" = states.start!;
  const call = async (method: "needs_done" | "needs_not_now", input: { id: string; on: boolean; until?: number }) => {
    calls.push([method, input]);
    if (method === "needs_done") state = input.on ? "closed" : state === "closed" ? "open" : state;
    else state = input.on ? "later" : "open";
    return { state, at: state === "closed" ? 5 : null };
  };
  return { calls, call };
}

test("Done, Snooze and Undo on a decision row go to the question record", async () => {
  const row = withDecisions([], [decision()])[0]!;
  const asked = { ...row, questionId: row.questionId! };
  const done = core({ start: "open" });
  assert.equal((await updateDecision(done.call, asked, "done")).state, "done");
  assert.equal((await updateDecision(done.call, asked, "reopen")).state, "open");
  assert.deepEqual(done.calls, [["needs_done", { id: "q_new", on: true }], ["needs_done", { id: "q_new", on: false }]]);

  const until = "2026-12-10T07:00:00.000Z";
  const later = core({ start: "open" });
  const snoozed = await updateDecision(later.call, asked, "snooze", until);
  assert.deepEqual([snoozed.state, snoozed.snoozeUntil], ["snoozed", until]);
  assert.equal((await updateDecision(later.call, asked, "reopen")).state, "open");
  assert.deepEqual(later.calls, [
    ["needs_not_now", { id: "q_new", on: true, until: Date.parse(until) }],
    ["needs_done", { id: "q_new", on: false }],
    ["needs_not_now", { id: "q_new", on: false }],
  ]);
});
