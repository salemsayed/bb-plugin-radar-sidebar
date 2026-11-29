import assert from "node:assert/strict";
import { test } from "node:test";
import type { Question } from "../lib/questionRecords";
import { railAsks } from "../components/radar/railAsks";

test("each open occurrence keeps its answer target and links to its owner's Work item", () => {
  const base: Question = { id: "q_1", source: "ask", bot: "lab", state: "open", threadId: "worker", askedAt: 10, question: "Which?", taskId: "ptask_1", messageSeq: 8 };
  const items = railAsks([base, { ...base, id: "q_2", messageSeq: 11 }, { ...base, id: "q_3", state: "later" },
    { ...base, id: "q_d", taskId: undefined, deskId: "desk1", question: "Review draft\nprivate draft" }], [], new Map());
  assert.deepEqual(items.map(i => [i.id, i.panelKey, i.threadId, i.messageSeq, i.what]), [
    ["ask:q_1", "task:ptask_1", "worker", 8, "Which?"], ["ask:q_2", "task:ptask_1", "worker", 11, "Which?"],
    ["desk:q_d", "desk:desk1", "worker", 8, "Review draft"],
  ]);
});
