import { strict as assert } from "node:assert";
import { test } from "node:test";
import { IN_PANEL_TAG, questionRow, WORKER_ASK_TAG } from "../lib/questionRecords";
import { answerWorker, isWorkerAsk } from "../lib/workerAnswer";

const base = { id: "q_1", bot: "lab", state: "open" as const, threadId: "thr_lab", askedAt: 1_000, question: "Trim the crew section now?", options: ["Now", "Later"] };

test("a worker's question is a lane ask that opens the bot chat, not a panel-only question", () => {
  const row = questionRow({ ...base, source: "worker" }, 2_000);
  assert.ok(isWorkerAsk(row));
  assert.ok(!row.tags.includes(IN_PANEL_TAG));
  assert.deepEqual(row.needs.options, ["Now", "Later"]);
  assert.equal(row.needs.threadId, "thr_lab");
});

test("a bot's own question without a chat message stays a panel question", () => {
  const row = questionRow({ ...base, source: "need" }, 2_000);
  assert.ok(!isWorkerAsk(row));
  assert.ok(row.tags.includes(IN_PANEL_TAG));
  assert.ok(!row.tags.includes(WORKER_ASK_TAG));
});

test("answering a worker's question calls core's banner answer, not the bot chat", async () => {
  const calls: unknown[] = [];
  const sdk = { plugins: { callRpc: async (input: { input: unknown; outputSchema: { parse(v: unknown): unknown } }) => { calls.push(input); return input.outputSchema.parse({ id: "q_1", threadId: "thr_worker" }); } } };
  const out = await answerWorker(sdk as never, "q_1", "Now");
  assert.deepEqual(out, { id: "q_1", threadId: "thr_worker" });
  assert.deepEqual((calls[0] as { pluginId: string; method: string; input: unknown }), { ...(calls[0] as object), pluginId: "orchestrator-mode", method: "needs_answer", input: { id: "q_1", text: "Now" } });
});

test("the bot's why for its recommendation rides on the ask, and only with that recommendation", () => {
  const row = questionRow({ ...base, source: "card", recommend: "Later", why: "The plan changes the section" }, 2_000);
  assert.equal(row.needs.recommended, "Later");
  assert.equal(row.needs.why, "The plan changes the section");
  assert.equal(questionRow({ ...base, source: "card", why: "No recommendation to explain" }, 2_000).needs.why, undefined);
});
