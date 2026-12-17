import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { boardRows } from "../components/radar/board";
import type { PluginCaller } from "../lib/bots/calls";
import { homeTimeline } from "../lib/bots/home";
import { confirmedRepairs, repairCandidates } from "../lib/bots/repairs";
import { rosterOf } from "../lib/bots/roster";
import { overview } from "../lib/bots/shapes";
import { buildWaits } from "../lib/bots/waits";
import { workBoard, type WorkBoard } from "../lib/bots/work";
import { createWarningActions } from "../lib/bots/warningWrites";
import { overviewWire, PRIVATE_TEXT, T, wire } from "./fixtures/botsWire";

const data = overview.parse(overviewWire(3));
const roster = rosterOf(null, data, null);
const waits = buildWaits({ overview: data, queue: null, now: T });
const rowsFor = (threads: PluginSidebarThread[]) => boardRows({ roster, waits, now: T, threads, activeThreadId: null });
const ids = (rows: { id: string }[]) => rows.map(row => row.id);
const job = {
  id: "job", bot: "work", thread: "thr_task", title: "Check stock", note: "Counted", phase: "completed", revision: 1,
  at: T - 60, due: null, dependency: null, evidence: null,
};
const receipt = { state: "finished", id: "item", thread: "thr_store", redirected: false, retries: 0 };
const answer = (id: string, closedAt: number, bot = "store") =>
  wire.question(id, bot, "Proceed?", { state: "answered", answer: "Yes", closedAt });
const timeline = (board: WorkBoard, only?: string) => homeTimeline(waits, data, board, null, [], T, only);
const thread = (id: string, extra: Partial<PluginSidebarThread> = {}) => ({
  id, displayTitle: id, parentThreadId: "thr_chat_store", indicator: "queued-failed", status: "idle",
  originPluginId: "saelmbot-automations", latestAttentionAt: T - 70, experimental_statusChangedAt: T - 50, updatedAt: T - 20,
  activity: { workflows: 0, backgroundAgents: 0, backgroundCommands: 0, planMode: 0 }, ...extra,
}) as PluginSidebarThread;

test("one descending timeline across owners, phases and deadlines, with stable ties and independent warnings", () => {
  const board = workBoard.parse({ version: 3, results: [answer("item", T - 30)], receipts: [receipt], work: [
    { ...job, id: "later", phase: "waiting", at: T - 90, due: T + 1 },
    { ...job, id: "private", bot: "personal", title: PRIVATE_TEXT, at: T - 45 },
    { ...job, id: "blocked", phase: "blocked", at: T - 80 },
    { ...job, id: "overdue", phase: "waiting", at: T - 20, due: T - 1 },
    { ...job, id: "second" }, job,
  ] });
  const plan = timeline(board);
  assert.deepEqual(ids(plan.updates.slice(0, 5)), ["item", "private", "job", "second", "later"]);
  assert.deepEqual(ids(plan.warnings), ["overdue", "blocked"]);
  assert.deepEqual(ids(plan.activity.slice(0, 7)), ["overdue", "item", "private", "job", "second", "blocked", "later"]);
  assert.deepEqual(ids(timeline({ ...board, work: [...board.work].reverse() }).updates), ids(plan.updates));
  assert.ok(!JSON.stringify([plan.activity, plan.updates, plan.warnings]).includes(PRIVATE_TEXT));
  assert.equal(plan.updates[1]?.title, "Private assignment");
  assert.deepEqual(ids(timeline(board, "store").updates), ["item"]);
  assert.deepEqual(timeline(board, "store").warnings, []);
});

test("acknowledged, cancelled and stopped deliveries leave warnings while pending failures and unconfirmed sends stay", () => {
  const receipts = [
    { ...receipt, id: "fail", state: "failed" }, { ...receipt, id: "maybe", state: "sent", unconfirmed: true },
    { ...receipt, id: "seen", state: "failed", acknowledged: true },
    { ...receipt, id: "stop", state: "stopped" }, { ...receipt, id: "cancel", state: "removed" },
  ];
  const plan = timeline(workBoard.parse({ version: 3, work: [], receipts, results: receipts.map(({ id }, index) => answer(id, T - index)) }), "store");
  assert.deepEqual(ids(plan.warnings), ["fail", "maybe"]);
  assert.equal(plan.warnings[1]?.state, "Delivery unconfirmed");
  assert.deepEqual(ids(plan.updates), ["seen", "stop", "cancel"]);
  assert.deepEqual(ids(plan.activity), ["fail", "maybe", "seen", "stop", "cancel"]);
});

test("a grouped answer advances the preview without moving its assignment in history", () => {
  const board = workBoard.parse({ version: 3, receipts: [receipt], results: [answer("item", T - 1, "work")],
    work: [{ ...job, dependency: "item" }, { ...job, id: "previous", at: T - 10 }] });
  const plan = timeline(board);
  assert.deepEqual(ids(plan.updates.slice(0, 2)), ["job", "previous"]);
  assert.equal(plan.updates[0]?.at, T - 1);
  assert.deepEqual(ids(plan.activity.slice(0, 3)), ["item", "previous", "job"]);
  assert.equal(plan.activity[2]?.at, job.at);
});

test("a chat keeps its actual start time across ticks, and only verified stale notices drop out of warnings", async () => {
  const rows = rowsFor([
    thread("thr_chat_store", { status: "active", indicator: "runtime", parentThreadId: null }),
    thread("thr_resolved"), thread("thr_unknown"), thread("thr_failed", { status: "error" }),
    thread("thr_active", { status: "active" }), thread("thr_other", { originPluginId: "other" }),
  ]);
  const board = workBoard.parse({ version: 3, work: [job], receipts: [receipt], results: [answer("item", T - 10)] });
  assert.deepEqual(repairCandidates(rows, "work"), []);
  const candidates = repairCandidates(rows).map(([id]) => id);
  assert.deepEqual(candidates, ["thr_resolved", "thr_unknown"]);
  const sdk: PluginCaller = { plugins: { async callRpc({ input, outputSchema }) {
    assert.deepEqual(input, { threadIds: candidates });
    return outputSchema.parse(["thr_resolved", "thr_other"]);
  } } };
  const verified = await confirmedRepairs(sdk, candidates);
  assert.deepEqual([...verified], ["thr_resolved"]);
  for (const now of [T, T + 5000]) {
    const plan = homeTimeline(waits, data, board, null, rows, now, undefined, verified);
    assert.deepEqual(ids(plan.running), ["thr_chat_store"]);
    assert.equal(plan.running[0]?.at, T - 50);
    assert.ok(!plan.updates.some(row => row.id === "thr_chat_store"));
    assert.deepEqual(ids(plan.updates.slice(0, 2)), ["item", "job"]);
    assert.deepEqual(ids(plan.warnings), ["thr_active", "thr_failed", "thr_other", "thr_unknown"]);
    assert.equal(plan.activity.find(row => row.id === "thr_resolved")?.state, "Resolved");
  }
  const dismissed = new Map<string, number>([["thr_failed", T - 70], ["thr_other", T - 71]]);
  const afterDismiss = homeTimeline(waits, data, board, null, rows, T, undefined, verified, dismissed);
  assert.deepEqual(ids(afterDismiss.warnings), ["thr_active", "thr_other", "thr_unknown"]);
  assert.equal(afterDismiss.activity.find(row => row.id === "thr_failed")?.state, "Dismissed");
  const offline = await confirmedRepairs({ plugins: { async callRpc() { throw new Error("offline"); } } }, candidates);
  assert.ok(homeTimeline(waits, data, board, null, rows, T, undefined, offline).warnings.some(row => row.id === "thr_resolved"));
});

test("warning actions dispatch each warning kind, report conflicts and handle older servers", async () => {
  const seen: unknown[] = [];
  let refreshed = 0;
  let conflict = false;
  let missing = false;
  const actions = createWarningActions({
    bots: {
      async cancelWork(bot, id, revision) {
        seen.push(["cancelWork", bot, id, revision]);
        if (missing) throw new Error("has no RPC method work.cancel");
        return conflict ? { changedElsewhere: true } : {};
      },
      async clearWorkDue(bot, id, revision) {
        seen.push(["clearWorkDue", bot, id, revision]);
        return {};
      },
      async cancelHandoff(id) {
        seen.push(["cancelHandoff", id]);
        return {};
      },
      async acknowledgeDelivery(id) {
        seen.push(["acknowledgeDelivery", id]);
        return { acknowledged: true };
      },
    },
    dismissWorker(threadId, at) {
      seen.push(["dismissWorker", threadId, at]);
    },
    written() {
      refreshed++;
    },
  });
  const base = { thread: "thr_1", owner: "Store", title: "Job", text: "", state: "Blocked", bot: "store", at: T, result: false, risk: true };
  assert.equal(await actions.run({ ...base, id: "w1", kind: "work", revision: 2, phase: "blocked" }, "cancel-work"), true);
  assert.equal(await actions.run({ ...base, id: "w2", kind: "work", revision: 3, phase: "waiting", due: T - 1 }, "clear-due"), true);
  assert.equal(await actions.run({ ...base, id: "h1", kind: "handoff" }, "cancel-handoff"), true);
  assert.equal(await actions.run({ ...base, id: "d1", kind: "decision" }, "ack-delivery"), true);
  assert.equal(await actions.run({ ...base, id: "thr_1", kind: "worker" }, "dismiss-worker"), true);
  assert.equal(refreshed, 4);

  conflict = true;
  assert.equal(await actions.run({ ...base, id: "w3", kind: "work", revision: 1, phase: "blocked" }, "cancel-work"), false);
  assert.match(actions.get().errors.get("w3") ?? "", /Changed elsewhere/);
  assert.equal(refreshed, 5);

  conflict = false;
  missing = true;
  assert.equal(await actions.run({ ...base, id: "w4", kind: "work", revision: 1, phase: "blocked" }, "cancel-work"), false);
  assert.match(actions.get().errors.get("w4") ?? "", /Update the Bots plugin/);
  assert.deepEqual(seen.slice(0, 5), [
    ["cancelWork", "store", "w1", 2],
    ["clearWorkDue", "store", "w2", 3],
    ["cancelHandoff", "h1"],
    ["acknowledgeDelivery", "d1"],
    ["dismissWorker", "thr_1", T],
  ]);
});

test("only active public bot chats request a title, never private chats, workers or background commands", () => {
  const active = { status: "active", indicator: "runtime", parentThreadId: null } as const;
  const rows = rowsFor([
    thread("thr_chat_store", active),
    thread("thr_chat_personal", { ...active, displayTitle: PRIVATE_TEXT }),
    thread("thr_helper", { ...active, parentThreadId: "thr_chat_store", displayTitle: "Check stock" }),
    thread("thr_chat_work", { ...active, status: "idle", activity: { ...thread("base").activity, backgroundCommands: 1 } }),
  ]);
  const { running } = homeTimeline({ ...waits, groups: [] }, data, null, null, rows, T);
  assert.deepEqual(ids(running.filter(row => row.activeChat)), ["thr_chat_store"]);
  assert.equal(running.find(row => row.id === "thr_chat_personal")?.title, "Private chat");
  assert.equal(running.find(row => row.id === "thr_chat_work")?.title, "Running a background command");
  assert.equal(running.find(row => row.id === "thr_helper")?.title, "Check stock");
});
