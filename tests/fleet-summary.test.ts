import assert from "node:assert/strict";
import { test } from "node:test";
import { botTasksSchema, type BotTaskRow } from "../lib/botTasks";
import { fleetSummary, fleetText, totalsLine } from "../components/radar/panel/fleetSummary";
import type { WorkerSnapshot } from "../components/radar/useDispatchWorkers";

const now = Date.parse("2026-12-08T19:40:00+02:00");
const snapshot = { byTask: {}, byBot: {}, known: new Set(), chat: new Set(), failedChecks: new Set() } as unknown as WorkerSnapshot;

function task(extra: Partial<BotTaskRow> & Pick<BotTaskRow, "id" | "title" | "displayState" | "line">): BotTaskRow {
  return { ageMs: 60_000, conversationThreadId: `thr_${extra.id}`, tags: [], origin: "verified", ...extra } as BotTaskRow;
}

const fleet = botTasksSchema.parse({
  observedAt: now,
  bots: [
    { key: "erbareeq", name: "ERBareeq Bot", order: 0, coordinatorThreadId: "thr_erb", tasksV2: true, tasks: [
      task({ id: "a", bot: "erbareeq", title: "November container split", displayState: "needs", line: "Needs you · pick the split", needs: { threadId: "thr_erb", interactionId: "i1", question: "Which split for November?" } }),
      task({ id: "b", bot: "erbareeq", title: "Rabie accounts cleanup", displayState: "working", line: "Working · renaming accounts" }),
      task({ id: "c", bot: "erbareeq", title: "Arabic customs column", displayState: "waiting", line: "Waiting", result: { at: now - 10 * 60_000, ref: "https://example.com/r", delivered: null } }),
      task({ id: "d", bot: "erbareeq", title: "R-109 insurance policy", displayState: "waiting", line: "Waiting on Hassan Zakaria for the policy", waitFor: "someone else", holder: "Hassan Zakaria", wakeAt: now + 3 * 3_600_000 }),
    ] },
    { key: "store", name: "Store Bot", order: 1, coordinatorThreadId: "thr_store", tasksV2: true, tasks: [
      task({ id: "e", bot: "store", title: "Backup check", displayState: "done", line: "Done", completedAt: now - 3_600_000 }),
    ] },
  ],
});

test("the fleet summary counts each bot's open work from the same model as its Work panel, with no model turn", () => {
  const s = fleetSummary(fleet, snapshot, now);
  assert.deepEqual(s.totals, { needs: 1, stuck: 0, ready: 1, working: 1, waiting: 1 });
  assert.equal(totalsLine(s.totals), "1 needs you · 1 result ready · 1 working · 1 waiting");
  assert.deepEqual(s.quiet, ["Store Bot"], "a bot with only closed work is listed once as quiet");
  const erb = s.bots[0]!;
  assert.equal(erb.name, "ERBareeq Bot");
  assert.deepEqual(erb.lines.map(l => [l.group, l.title]), [
    ["needs", "November container split"],
    ["ready", "Arabic customs column"],
    ["working", "Rabie accounts cleanup"],
    ["people", "R-109 insurance policy"],
  ]);
  assert.equal(erb.lines.find(l => l.group === "people")!.holder, "Hassan Zakaria");
  assert.equal(erb.hidden, 0);
});

test("the copied text reads as a status report Salem can paste", () => {
  const text = fleetText(fleetSummary(fleet, snapshot, now), now);
  const lines = text.split("\n");
  assert.match(lines[0]!, /^Fleet status at \d\d:\d\d: 1 needs you · 1 result ready · 1 working · 1 waiting$/);
  assert.match(text, /\nERBareeq Bot: 1 needs you · 1 result ready · 1 working · 1 waits on someone\n/);
  assert.match(text, /\n- Needs you: November container split/);
  assert.match(text, /\n- Result ready: Arabic customs column \(Result ready · from its worker 10m ago\)/);
  assert.match(text, /\n- Waits on Hassan Zakaria: R-109 insurance policy/);
  assert.match(text, /\nNothing open: Store Bot$/);
});

test("an empty fleet says nothing is open", () => {
  const empty = botTasksSchema.parse({ observedAt: now, bots: [] });
  const s = fleetSummary(empty, snapshot, now);
  assert.equal(totalsLine(s.totals), "Nothing open");
  assert.equal(fleetText(s, now).split("\n").length, 1);
});
