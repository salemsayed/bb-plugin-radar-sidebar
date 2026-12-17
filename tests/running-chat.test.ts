import assert from "node:assert/strict";
import { test } from "node:test";
import { digestTimeline, type TimelineLike } from "../lib/workingDigest";

const request = {
  kind: "conversation", role: "user", initiator: "user", turnId: "current", startedAt: 50,
  turnRequest: { status: "accepted" }, text: "Check the shipment\nMore details",
};
const progress = { kind: "conversation", role: "assistant", turnId: "current", text: "Checking **delivery** times" };
const chat = (timeline: TimelineLike) => digestTimeline("thr_chat_store", timeline, 100).chat;

test("the current step takes precedence over progress and the request, without stale todos or queued messages", () => {
  const rows = [request, progress, { ...request, text: "Tomorrow", turnRequest: { status: "pending" } }];
  const items = [{ status: "in_progress", text: "Confirming the pickup" }];
  assert.deepEqual(chat({ rows, pendingTodos: { items, updatedAt: 60 } }), { title: "Confirming the pickup", readAt: 100 });
  assert.equal(chat({ rows, pendingTodos: { items, updatedAt: 40 } })?.title, "Checking delivery times");
  assert.equal(chat({ rows: [progress, request, { ...progress, turnId: "old" }] })?.title, "“Check the shipment”");
});

test("worker results and desk reports use their titles without the message body", () => {
  const system = { ...request, initiator: "system", text: "Internal instructions" };
  assert.equal(chat({ rows: [{ ...system, systemMessageKind: "child-completed",
    systemMessageSubject: { kind: "thread", threadName: "Carrier pickup" } }] })?.title, "Reviewing Carrier pickup");
  assert.equal(chat({ rows: [{ ...system, text: "Report from desks: Assignment from desk Chat · هندسة\n\nInternal instructions" }] })?.title,
    "Reviewing Chat · هندسة");
  assert.equal(chat({ rows: [system, { ...progress, text: '::ask{id="itm_1"}' }, { kind: "work", command: "secret" }],
    activeThinking: { text: "hidden" } }), undefined);
  assert.equal(chat({ rows: [progress] }), undefined);
});

test("code, chat directives and unlabelled system messages are not activity titles", () => {
  for (const text of ['::ask{id="itm_1"}', '```ui\nCard("Test", [])\n```', '[bb system]\nInternal']) {
    assert.equal(chat({ rows: [{ ...request, text }] }), undefined);
  }
  assert.equal(chat({ rows: [request, { ...progress, text: 'Checking orders\n```ui\nCard("Test", [])' }] })?.title, "Checking orders");
});
