import assert from "node:assert/strict";
import { test } from "node:test";
import { taskStatus } from "../components/radar/panel/status";
import { lastChange, resultLink } from "../components/radar/panel/taskResult";
import { taskSchema } from "../lib/botTasks";

const NOW = Date.UTC(2026, 11, 8, 15, 0);
const row = (extra: Record<string, unknown>) => taskSchema.parse({ id: "ptask_1", bot: "erbareeq", title: "BF prepaid two orders", displayState: "waiting", line: "Waiting on the bot", ageMs: 3_600_000, observedAt: NOW, ...extra });

test("a result the bot has not shown yet reads Result ready, with how long ago it came", () => {
  const status = taskStatus({ task: row({ result: { at: NOW - 4 * 60_000, ref: "https://bots.example/r?id=abc", delivered: null } }), running: [], now: NOW, botName: "ERBareeq Bot" });
  assert.equal(status.words, "Result ready");
  assert.equal(status.mark, "ready");
  assert.match(status.note, /from its worker 4m ago/);
});

test("a shown result leaves the row to its normal status", () => {
  const status = taskStatus({ task: row({ result: { at: NOW - 60_000, ref: "https://bots.example/r?id=abc", delivered: "bot" } }), running: [], now: NOW, botName: "ERBareeq Bot" });
  assert.notEqual(status.words, "Result ready");
});

test("the last change names who moved the task, and the result link opens a report or a worker", () => {
  assert.equal(lastChange(row({ movedBy: "worker", movedAgoMs: 10 * 60_000 }), NOW), "its worker, 10m ago");
  assert.equal(lastChange(row({ movedBy: "salem", movedAgoMs: 0 }), NOW), "you, just now");
  assert.equal(lastChange(row({}), NOW), null);
  assert.deepEqual(resultLink(row({ result: { at: NOW, ref: "https://bots.example/r?id=abc", delivered: "code" } })), { kind: "url", url: "https://bots.example/r?id=abc" });
  assert.deepEqual(resultLink(row({ result: { at: NOW, ref: "@thread:thr_worker1", delivered: null } })), { kind: "thread", threadId: "thr_worker1" });
  assert.equal(resultLink(row({ result: { at: NOW, ref: "javascript:alert(1)", delivered: null } })), null);
});

test("an unknown movedBy or a broken result from an older core is dropped, not fatal", () => {
  const parsed = row({ movedBy: "robot", result: { at: "soon" } });
  assert.equal(parsed.movedBy, undefined);
  assert.equal(parsed.result, undefined);
});
