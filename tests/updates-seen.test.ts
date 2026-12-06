import assert from "node:assert/strict";
import { test } from "node:test";
import { botTasksSchema, type TaskUpdate } from "../lib/botTasks";
import { applyUpdatesSeen, connectUpdatesSeen, markAllUpdatesSeen, markUpdateSeen, readSeenMarks, settleSeen, unseenUpdates, type UpdatesSeenRpc } from "../lib/updatesSeen";
import { panelModel, panelTally } from "../components/radar/panel/panelModel";
import { needsCount, sidebarUpdates, updatesLabel } from "../components/radar/stage";
import type { WorkerSnapshot } from "../components/radar/useDispatchWorkers";

const globals = globalThis as { window?: EventTarget };
globals.window ??= new EventTarget();

const now = Date.parse("2026-12-06T12:00:00+02:00");

function update(key: string, updatedAt: number, extra: Partial<TaskUpdate> = {}): TaskUpdate {
  return { key, kind: "done", title: `Title ${key}`, summary: "", threadId: `thr_${key.replace(/\W/g, "_")}`, moveCount: 1, updatedAt, ...extra };
}

function bot(extra: Record<string, unknown> = {}) {
  return { key: "erbareeq", name: "ERBareeq Bot", order: 0, coordinatorThreadId: "thr_coord", tasksV2: true, tasks: [], ...extra };
}

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fakeRpc(answer: () => Promise<unknown>) {
  const calls: string[] = [];
  const rpc: UpdatesSeenRpc = {
    seen: key => { calls.push(`seen:${key}`); return answer(); },
    seenAll: bot => { calls.push(`all:${bot}`); return answer(); },
  };
  return { rpc, calls };
}

test("botTasksSchema reads a bot without updates from an older core as having none", () => {
  const parsed = botTasksSchema.parse({ bots: [bot()] });
  assert.deepEqual(parsed.bots[0]!.updates, []);
  const garbage = botTasksSchema.parse({ bots: [bot({ updates: "not a list" })] });
  assert.deepEqual(garbage.bots[0]!.updates, []);
});

test("botTasksSchema keeps good updates and drops malformed rows one by one", () => {
  const parsed = botTasksSchema.parse({ bots: [bot({ updates: [
    { key: "task:t1", kind: "done", title: "Ship invoice", summary: "Sent to Ahmed", threadId: "thr_t1", messageSeq: 42, moveCount: 3, updatedAt: now },
    { key: "desk:d1", kind: "desk", title: "WhatsApp · Mona", threadId: "thr_d1", updatedAt: now - 1000 },
    { key: "task:t2", kind: "exploded", title: "Unknown kind", summary: "", threadId: "thr_t2", moveCount: 1, updatedAt: now },
    { kind: "done", title: "No key", summary: "", threadId: "thr_t3", moveCount: 1, updatedAt: now },
    { key: "task:t4", kind: "blocked", title: "No thread", summary: "", moveCount: 1, updatedAt: now },
    "nonsense",
  ] })] });
  const updates = parsed.bots[0]!.updates;
  assert.deepEqual(updates.map(row => row.key), ["task:t1", "desk:d1"]);
  assert.equal(updates[0]!.messageSeq, 42);
  assert.equal(updates[0]!.moveCount, 3);
  assert.equal(updates[1]!.summary, "");
  assert.equal(updates[1]!.moveCount, 1);
  assert.equal(updates[1]!.messageSeq, undefined);
});

test("Seen hides an update at once, keeps it hidden once confirmed, and reopens it on a newer updatedAt", async () => {
  const answer = deferred();
  const { rpc, calls } = fakeRpc(() => answer.promise);
  connectUpdatesSeen(rpc);
  const first = update("task:seen-1", now - 5000);
  const pending = markUpdateSeen("erbareeq", first);
  assert.deepEqual(unseenUpdates([first], readSeenMarks()), []);
  assert.equal(readSeenMarks().get(first.key)?.confirmed, false);
  assert.deepEqual(calls, ["seen:task:seen-1"]);

  assert.equal(settleSeen(readSeenMarks(), "erbareeq", []), readSeenMarks(), "an unconfirmed mark survives a snapshot taken before the server knew");

  answer.resolve();
  assert.equal(await pending, true);
  assert.equal(readSeenMarks().get(first.key)?.confirmed, true);
  assert.deepEqual(unseenUpdates([first], readSeenMarks()), [], "a stale snapshot still listing it does not bring it back");
  assert.equal(settleSeen(readSeenMarks(), "erbareeq", [first]), readSeenMarks());

  const moved = { ...first, updatedAt: now };
  assert.deepEqual(unseenUpdates([moved], readSeenMarks()), [moved], "a newer move shows again");
  const settled = settleSeen(readSeenMarks(), "erbareeq", [moved]);
  assert.equal(settled.has(first.key), false, "the override is dropped once a newer updatedAt arrives");
  assert.equal(settleSeen(readSeenMarks(), "other-bot", []), readSeenMarks(), "another bot's snapshot leaves the mark alone");
  assert.equal(settleSeen(readSeenMarks(), "erbareeq", []).has(first.key), false, "the server caught up: the confirmed mark is dropped");
});

test("a failed Seen rolls the optimistic hide back", async () => {
  const { rpc } = fakeRpc(() => Promise.reject(new Error("core down")));
  connectUpdatesSeen(rpc);
  const row = update("task:fails", now);
  const pending = markUpdateSeen("erbareeq", row);
  assert.deepEqual(unseenUpdates([row], readSeenMarks()), []);
  assert.equal(await pending, false);
  assert.equal(readSeenMarks().has(row.key), false);
  assert.deepEqual(unseenUpdates([row], readSeenMarks()), [row]);

  connectUpdatesSeen(null);
  assert.equal(await markUpdateSeen("erbareeq", row), false);
  assert.equal(readSeenMarks().has(row.key), false);
});

test("Mark all seen hides every update of the bot through updates_seen_all", async () => {
  const { rpc, calls } = fakeRpc(() => Promise.resolve({ bot: "erbareeq", cleared: 2 }));
  connectUpdatesSeen(rpc);
  const rows = [update("task:all-1", now), update("desk:all-2", now - 1)];
  const pending = markAllUpdatesSeen("erbareeq", rows);
  const data = botTasksSchema.parse({ bots: [bot({ updates: rows }), bot({ key: "sabry", name: "Sabry", coordinatorThreadId: "thr_sabry", updates: [update("task:other", now)] })] });
  const shown = applyUpdatesSeen(data, readSeenMarks());
  assert.deepEqual(shown.bots[0]!.updates, []);
  assert.equal(shown.bots[1], data.bots[1], "other bots keep their object");
  assert.equal(await pending, true);
  assert.deepEqual(calls, ["all:erbareeq"]);

  const untouched = botTasksSchema.parse({ bots: [bot({ updates: [update("task:fresh", now)] })] });
  assert.equal(applyUpdatesSeen(untouched, readSeenMarks()), untouched, "nothing hidden returns the same data");
});

test("panelModel lists unseen updates newest first and the tally counts them after Needs you", () => {
  const parsed = botTasksSchema.parse({ bots: [bot({
    tasks: [{ id: "t_stuck", bot: "erbareeq", title: "Retry upload", displayState: "retrying", line: "Retrying", ageMs: 0, conversationThreadId: "thr_s", tags: [], origin: "verified" }],
    updates: [update("task:older", now - 60_000, { kind: "blocked" }), update("task:newer", now)],
  })] });
  const snapshot: WorkerSnapshot = { byTask: {}, byBot: {}, chat: new Set(), known: new Set(["erbareeq"]), failedChecks: new Set() };
  const model = panelModel({ bot: parsed.bots[0]!, snapshot, now, yours: [] });
  assert.deepEqual(model.updates.map(row => row.key), ["task:newer", "task:older"]);
  const tally = panelTally(model);
  assert.deepEqual(tally.map(part => part.group), ["updates", "stuck"]);
  assert.deepEqual(tally[0], { group: "updates", count: 2, label: "updates" });

  const one = panelModel({ bot: { ...parsed.bots[0]!, tasks: [], updates: [update("task:only", now)] }, snapshot, now, yours: [] });
  assert.deepEqual(panelTally(one), [{ group: "updates", count: 1, label: "update" }]);
  const none = panelModel({ bot: { ...parsed.bots[0]!, tasks: [], updates: [] }, snapshot, now, yours: [] });
  assert.deepEqual(panelTally(none), []);
});

test("the sidebar updates pill shows only when the bot has no open question", () => {
  const quiet = botTasksSchema.parse({ bots: [bot({ updates: [update("task:a", now), update("task:b", now), update("task:c", now)] })] }).bots[0]!;
  assert.equal(sidebarUpdates(quiet, needsCount(quiet)), 3);
  assert.equal(updatesLabel(3), "3 updates");
  assert.equal(updatesLabel(1), "1 update");

  const asking = botTasksSchema.parse({ bots: [bot({
    tasks: [{ id: "t_need", bot: "erbareeq", title: "Approve", displayState: "needs", line: "Ship?", ageMs: 0, conversationThreadId: "thr_n", needs: { threadId: "thr_n", interactionId: "i1", question: "Ship?" }, tags: [], origin: "verified" }],
    updates: [update("task:a", now)],
  })] }).bots[0]!;
  assert.equal(needsCount(asking), 1);
  assert.equal(sidebarUpdates(asking, needsCount(asking)), 0, "an open question keeps priority over the pill");
  assert.equal(sidebarUpdates({ updates: [] }, 0), 0);
});
