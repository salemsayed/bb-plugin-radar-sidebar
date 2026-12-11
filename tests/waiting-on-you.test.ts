import assert from "node:assert/strict";
import { test } from "node:test";
import { botTasksSchema, type BotTasksData } from "../lib/botTasks";
import { applyNotNow } from "../lib/notNow";
import { owed, owedCount } from "../lib/waitingOnYou";
import { needItems } from "../components/radar/needItems";
import { stageLook } from "../components/radar/stage";

const NOW = 1_800_000_000_000;

const desk = (id: string, status: string) => ({ id, desk: "chat", label: "Chat", key: id, threadId: `thr_${id}`, title: `Ola · ${id}`, status, updatedAt: NOW - 60_000, quietSince: null, deadline: null, deferredReason: null });
const question = (id: string, threadId: string, extra: Record<string, unknown> = {}) => ({ id, bot: "store", source: "worker", state: "open", threadId, askedAt: NOW - 120_000, question: `${id}?`, ...extra });

function fleet(waiting?: unknown[]): BotTasksData {
  return botTasksSchema.parse({ observedAt: NOW, bots: [{ key: "store", name: "Store Bot", order: 0, coordinatorThreadId: "thr_coord", tasksV2: true,
    tasks: [
      { id: "t_needs", bot: "store", title: "Ship the poster", displayState: "needs", line: "Ship it?", ageMs: 1, conversationThreadId: "thr_t", tags: [], origin: "verified",
        needs: { questionId: "q_task", threadId: "thr_t", interactionId: "", question: "Ship it?", askedAt: NOW - 300_000 } },
      { id: "t_busy", bot: "store", title: "Payroll", displayState: "working", line: "Working", ageMs: 1, conversationThreadId: null, tags: [], origin: "verified" },
    ],
    desks: [desk("d_open", "blocked"), desk("d_quiet", "working")],
    topicsEnabled: true,
    topics: [
      { threadId: "thr_topic", botKey: "store", kind: "task", title: "Parallax page", state: "needs_you", statusLine: "What next?", createdAt: 1, updatedAt: 2 },
      { threadId: "thr_stale", botKey: "store", kind: "task", title: "Old page", state: "needs_you", statusLine: "Old?", createdAt: 1, updatedAt: 2 },
    ],
    ...(waiting ? { waiting } : {}) }],
    questions: [
      question("q_task", "thr_t", { source: "ask", taskId: "t_needs" }),
      question("q_topic", "thr_topic", { askedAt: NOW - 200_000 }),
      question("q_desk", "thr_d_open", { source: "desk", deskId: "d_open", askedAt: NOW - 100_000 }),
    ] });
}

const CORE_LIST = [
  { id: "task:t_needs", kind: "task", questionId: "q_task", threadId: "thr_t", askedAt: NOW - 300_000 },
  { id: "question:q_topic", kind: "question", questionId: "q_topic", threadId: "thr_topic", askedAt: NOW - 200_000 },
  { id: "desk:d_open", kind: "desk", questionId: "q_desk", threadId: "thr_d_open", askedAt: NOW - 100_000 },
  { id: "question:q_gone", kind: "question", questionId: "q_gone", threadId: "thr_gone", askedAt: NOW - 50_000 },
  { id: "later:x", kind: "someday", questionId: "x", threadId: "thr_x", askedAt: NOW },
];

const shown = (data: BotTasksData) => needItems(data).map(item => item.id);
const counted = (data: BotTasksData) => data.bots.map(owedCount).reduce((a, b) => a + b, 0);
const rowLine = (data: BotTasksData) => stageLook(data.bots[0]!, { running: 0, chatting: false, unread: false, now: NOW }).line;

test("the row count is the number of things in the Needs lane, both read from core's one list, and a topic flag adds nothing", () => {
  const data = fleet(CORE_LIST);
  assert.deepEqual(owed(data.bots[0]!).map(item => item.id), ["task:t_needs", "question:q_topic", "desk:d_open"], "core's order, with anything Radar cannot show left out");
  assert.deepEqual(shown(data), ["ask:t_needs", "ask:q_topic", "desk:d_open"]);
  assert.equal(counted(data), shown(data).length);
  assert.equal(rowLine(data), "3 questions for you");
});

test("Not now takes a question off the count and the lane together, before core answers", () => {
  const parked = applyNotNow(fleet(CORE_LIST), { toast: null, pending: id => id === "q_topic" || id === "q_desk" ? { on: true, at: NOW } : null });
  assert.deepEqual(shown(parked), ["ask:t_needs"]);
  assert.equal(counted(parked), 1);
  assert.equal(rowLine(parked), "1 question for you");
});

test("against an older core with no list, the same rule holds: open questions and asking desks, never a topic flag", () => {
  const data = fleet();
  assert.deepEqual(owed(data.bots[0]!).map(item => item.id), ["task:q_topic", "task:t_needs", "desk:d_open"]);
  assert.equal(counted(data), shown(data).length);
  assert.equal(counted(data), 3);
});
