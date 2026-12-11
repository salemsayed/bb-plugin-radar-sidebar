import { strict as assert } from "node:assert";
import { test } from "node:test";
import { focusPinned, pinnedHolds, PINNED_FOCUS_EVENT } from "../lib/pinnedBanner";

const banner = (threadId: string, ids: string) => ({ dataset: { needsPinned: threadId, questionIds: ids } });
const root = (...nodes: ReturnType<typeof banner>[]) => ({ querySelectorAll: () => nodes }) as unknown as ParentNode;

test("the ask strip hands a question to the bot's pinned banner only when that banner shows it", () => {
  const page = root(banner("thr_lab", "q_a q_b"), banner("thr_work", "q_c"));
  assert.equal(pinnedHolds("thr_lab", "q_b", page), true);
  assert.equal(pinnedHolds("thr_lab", "q_c", page), false);
  assert.equal(pinnedHolds("thr_home", "q_a", page), false);
  assert.equal(pinnedHolds("thr_lab", undefined, page), false);
  assert.equal(pinnedHolds("thr_lab", "q_a", root()), false);
});

test("focusing the pinned banner names the thread and the question", () => {
  const target = new EventTarget();
  let seen: unknown = null;
  target.addEventListener(PINNED_FOCUS_EVENT, event => { seen = (event as CustomEvent).detail; });
  focusPinned("thr_lab", "q_b", target);
  assert.deepEqual(seen, { threadId: "thr_lab", questionId: "q_b" });
});
