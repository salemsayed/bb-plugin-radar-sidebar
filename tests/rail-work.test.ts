import assert from "node:assert/strict";
import { test } from "node:test";
import { botTasksSchema } from "../lib/botTasks";
import { railWork } from "../lib/railWork";

test("rail keeps a blocked task and a separate active task linked to their Work rows", () => {
  const now = Date.now();
  const { bots: [bot] } = botTasksSchema.parse({ bots: [{ key: "lab", name: "Lab", coordinatorThreadId: "coord", tasks: [
    { id: "repair", title: "Repair import", displayState: "retrying" },
    { id: "export", title: "Export orders", displayState: "working" },
    { id: "wait", title: "Supplier follow-up", displayState: "waiting" },
  ] }] });
  assert.ok(bot);
  const { work, blocker } = railWork(bot, now);
  assert.equal(work?.key, "task:export");
  assert.equal(blocker?.key, "task:repair");
  assert.equal(work?.group, "working");
  assert.equal(blocker?.group, "stuck");
  assert.deepEqual(railWork({ ...bot, tasks: [] }, now), { work: null, blocker: null });
});
