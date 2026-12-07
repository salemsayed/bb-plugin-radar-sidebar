import assert from "node:assert/strict";
import { test } from "node:test";
import { botTasksSchema, type BotTaskRow, type BotTasksBot } from "../lib/botTasks";
import { reminderText } from "../lib/needs";
import { questionRow } from "../lib/questionRecords";
import { reminderChoices } from "../lib/reminderTimes";
import { usesDesks } from "../components/radar/DeskHistory";
import { formAsk, formLine } from "../components/radar/formAsk";
import { panelModel } from "../components/radar/panel/panelModel";
import { taskDetail } from "../components/radar/panel/taskDetail";
import { updateLine, updateMeta, updateSummary } from "../components/radar/panel/updateWords";
import { laterLine, parkedLine, stageLook, taskAsk } from "../components/radar/stage";
import { askMeta, taskReason, waitDetail, waitMeta } from "../components/radar/tabWords";
import type { WorkerSnapshot } from "../components/radar/useDispatchWorkers";
import { plainWake } from "../components/radar/wakeText";
import { plainNote } from "../components/radar/workText";

const now = Date.parse("2026-12-07T13:40:00+02:00");
const HELD = "Morning review: the completion checker held this result twice (missing proof for 2 requirements). Look again with fresh eyes: add proof only if there is new proof, ask Salem only if he alone can settle it, otherwise record the real wait. Do not repost the result to Salem.";
const FORM = "Payroll phase 1: ready\nRelease Release, keep old tables / Release with the drop / Not yet\nFinance questions Send to Sherif / I'll handle them";
const snapshot: WorkerSnapshot = { byTask: {}, byBot: {}, known: new Set(), chat: new Set() } as unknown as WorkerSnapshot;

function task(extra: Partial<BotTaskRow> & Pick<BotTaskRow, "id" | "title" | "displayState" | "line">): BotTaskRow {
  return { bot: "lab", ageMs: 60_000, conversationThreadId: `thr_${extra.id}`, tags: [], origin: "verified", ...extra } as BotTaskRow;
}

function bot(tasks: BotTaskRow[], extra: Record<string, unknown> = {}): BotTasksBot {
  return botTasksSchema.parse({ bots: [{ key: "lab", name: "Lab Bot", order: 0, coordinatorThreadId: "thr_coord", tasksV2: true, tasks, ...extra }] }).bots[0]!;
}

function look(b: BotTasksBot) {
  return stageLook(b, { running: 0, chatting: false, unread: false, now });
}

test("reminderText skips ::task and other directive lines and keeps the message", () => {
  const text = 'Release 0.6.4 is live and checked.\n::task{id="ptask_bc00370c-0f48-4055-8e90-5bd6943d8715"}';
  assert.equal(reminderText(text), "Release 0.6.4 is live and checked.");
  assert.equal(reminderText('::task{id="ptask_bc00370c-0f48-4055-8e90-5bd6943d8715"}\nPayroll tables are ready to drop.'), "Payroll tables are ready to drop.");
  assert.equal(reminderText('::ask{id="bask_1"}\n::desk{key="wa-mona"}\n::inline-vis{src="x"}\nMona confirmed Thursday.'), "Mona confirmed Thursday.");
});

test("reminderText drops ask footers, bare thread lines and inline thread tokens", () => {
  assert.equal(reminderText("↩ your ask: ship it\n@thread:thr_abc123\nShipped on @thread:thr_abc123#msg=4 and checked."), "Shipped and checked.");
  assert.equal(reminderText('::task{id="ptask_1"}'), "");
});

test("reminderText still unwraps automation relays", () => {
  assert.equal(reminderText("Automation report from nightly\nYour next reply is the alert\nFinding:\nBackups are 3 days old."), "Backups are 3 days old.");
});

test("reminder choices carry the day and time apart for the picker", () => {
  const [first] = reminderChoices(Date.parse("2026-12-07T10:00:00+02:00"));
  assert.equal(first!.day, "Later today");
  assert.equal(first!.time, "18:00");
  assert.equal(first!.label, "Later today · 18:00");
});

test("a multi-question form reads as its headline and field names", () => {
  assert.deepEqual(formAsk(FORM), { headline: "Payroll phase 1: ready", summary: "2 questions: Release · Finance questions" });
  assert.equal(formLine(FORM), "Payroll phase 1: ready · 2 questions: Release · Finance questions");
  assert.equal(formLine("Ship it?\nRelease now? Yes / No"), "Ship it? · 1 question: Release now?");
  assert.equal(formAsk("Short ask"), null);
});

test("a form whose field names cannot be told from its answers falls back to a count", () => {
  assert.equal(formAsk("Pick dates\nfrom today / tomorrow\nuntil friday / monday")?.summary, "2 questions");
});

test("multi-line prose is not mistaken for a form", () => {
  assert.equal(formAsk("Hello there.\nThis is a long prose message. It goes on about nothing in particular at all."), null);
});

test("task asks and panel titles show the form preview, not the option soup", () => {
  const asking = task({ id: "pay", title: "Payroll phase 1", displayState: "needs", line: FORM, waitFor: "you", needs: { threadId: "thr_coord", interactionId: "", question: FORM, askedAt: now - 25 * 60_000, messageSeq: 9 } });
  assert.equal(taskAsk(asking), "Payroll phase 1: ready · 2 questions: Release · Finance questions");
  const b = bot([asking]);
  const model = panelModel({ bot: b, snapshot, now, yours: [] });
  assert.equal(model.asks[0]!.title, "Payroll phase 1");
  assert.equal(model.asks[0]!.status.words, "Payroll phase 1: ready · 2 questions: Release · Finance questions");
  assert.equal(askMeta(asking, now), "Asked 25m ago");
});

test("a bot's own form question takes its headline as the title", () => {
  const row = questionRow({ id: "q1", bot: "lab", source: "ask", state: "open", threadId: "thr_coord", askedAt: now, question: FORM }, now);
  assert.equal(row.title, "Payroll phase 1: ready");
  assert.equal(row.needs.question, FORM);
});

test("update summaries drop the internal audience lead", () => {
  assert.equal(updateSummary("On the bot: Worker is building the Hark plugin"), "Worker is building the Hark plugin");
  assert.equal(updateSummary("On you: release is live and checked"), "Release is live and checked");
  assert.equal(updateSummary("on someone else: Sherif reviews the tables"), "Sherif reviews the tables");
});

test("update lines keep status, age and summary and never count moves", () => {
  const update = { kind: "done" as const, summary: "On the bot: Worker is building the Hark plugin", updatedAt: now - 14 * 60_000 };
  assert.deepEqual(updateLine(update, now), { words: "Done", summary: "Worker is building the Hark plugin", age: "14m ago" });
  assert.equal(updateMeta({ ...update }, now), "Done · 14m ago · Worker is building the Hark plugin");
  assert.doesNotMatch(updateMeta(update, now), /moves?/);
});

test("completion checker wake prompts read as plain words", () => {
  assert.equal(plainWake(HELD), "Needs proof for 2 requirements");
  assert.equal(plainNote("Morning review: the completion checker held this result twice on the same proof (missing proof for one requirement). Look again with fresh eyes: add..."), "Needs proof for one requirement");
  assert.equal(plainWake("Morning review: the completion checker held this result twice (the result itself was not accepted). Look again with fresh eyes: x"), "Completion check did not accept the result");
  assert.equal(plainWake(`Waiting for the bot: ${HELD} · wakes 08:30`), "Waiting for the bot: Needs proof for 2 requirements · wakes 08:30");
  assert.equal(plainWake("Waiting for Sherif"), "Waiting for Sherif");
});

test("Bot tab waiting rows say why and when", () => {
  const wake = now + 2 * 3_600_000;
  const held = task({ id: "held", title: "Hark notification sounds", displayState: "waiting", line: `Waiting for the bot: ${HELD} · wakes 15:40`, waitFor: "the bot", wakeAt: wake });
  assert.equal(taskReason(held), "Needs proof for 2 requirements");
  assert.match(waitMeta(held, now, "Lab Bot"), /^Needs proof for 2 requirements · next check \d{2}:\d{2}$/);
  assert.equal(waitDetail(held, now, "Lab Bot"), "");
  const person = task({ id: "sherif", title: "Payroll tables cleanup", displayState: "waiting", line: "Waiting for someone else: Sherif confirms the old tables can go · wakes 15:40", waitFor: "someone else", wakeAt: wake, outcome: "Sherif signs off" });
  assert.match(waitMeta(person, now, "Lab Bot"), /· next check \d{2}:\d{2}$/);
  assert.doesNotMatch(waitMeta(person, now, "Lab Bot"), /^Next check/);
  const run = task({ id: "run", title: "Nightly backup size", displayState: "waiting", line: "Waiting for the bot: Compares the size after the 13:00 report run · wakes 15:40", waitFor: "the bot", wakeAt: wake });
  assert.match(waitMeta(run, now, "Lab Bot"), /^Compares the size after the 13:00 report run · next check \d{2}:\d{2}$/);
});

test("a wait with no check says why without repeating who waits", () => {
  const open = task({ id: "rounding", title: "Price list rounding", displayState: "waiting", line: "Waiting for the bot: Waiting for the next price update to compare both lists · no wake set", waitFor: "the bot" });
  assert.equal(taskReason(open), "Waiting for the next price update to compare both lists");
  assert.equal(waitMeta(open, now, "Lab Bot"), "Waiting for the next price update to compare both lists · no check scheduled");
});

test("a wait reason is cut at a clause end before a word", () => {
  const orange = task({ id: "orange", title: "Orange bulk SMS sender name", displayState: "waiting", line: "Waiting for someone else: Orange is reviewing the sender-name request; they answer within 5 working days. · wakes 12:00", waitFor: "someone else", wakeAt: now + 3_600_000 });
  assert.match(waitMeta(orange, now, "Lab Bot"), /^Orange is reviewing the sender-name request… · next check/);
});

test("a long wait reason is cut in the row and kept whole in the details", () => {
  const reason = "Waiting for the courier to send the corrected rate card for every governorate before the price list changes";
  const long = task({ id: "long", title: "Shipping rates", displayState: "waiting", line: `Waiting for the bot: ${reason} · wakes 15:40`, waitFor: "the bot", wakeAt: now + 3_600_000 });
  assert.match(waitMeta(long, now, "Lab Bot"), /… · next check/);
  assert.equal(waitDetail(long, now, "Lab Bot"), reason);
});

test("a parked question reads as parked, in the sidebar and in the Bot tab", () => {
  const parked = task({ id: "later", title: "Move the vendor review to January?", displayState: "waiting", line: "Later (you chose Not now): Move the vendor review to January?", waitFor: "you", later: { reason: "not-now", at: now - 3_600_000 } });
  assert.equal(look(bot([parked])).line, "1 question parked for later");
  assert.equal(parkedLine(2), "2 questions parked for later");
  assert.equal(laterLine({ reason: "not-now" }), "Parked for later");
  assert.equal(waitMeta(parked, now, "Chief of Staff Bot"), "Parked for later");
});

test("the sidebar offers the plain next check when the run tail does not fit", () => {
  const run = task({ id: "run", title: "Water heater timer", displayState: "waiting", line: "Waiting for the bot: Checks the tank after the 13:00 heating run · wakes 15:30", waitFor: "the bot", wakeAt: now + 110 * 60_000 });
  const shown = look(bot([run]));
  assert.match(shown.line, /^Next check \d{2}:\d{2}, after the 13:00 run$/);
  assert.equal(shown.alts?.length, 1);
  assert.match(shown.alts![0]!, /^Next check \d{2}:\d{2}$/);
});

test("desk history only shows for bots that use desks", () => {
  const plain = bot([]);
  assert.equal(usesDesks(plain), false);
  assert.equal(usesDesks(plain, [{ deskId: "d1", deskThreadId: null, taskId: "t1" } as never]), true);
  assert.equal(usesDesks({ ...plain, updates: [{ key: "desk:wa-mona", kind: "desk", title: "", summary: "", threadId: "thr_d", moveCount: 1, updatedAt: now }] }), true);
  const withDesk = bot([], { desks: [{ id: "d1", desk: "chat", label: "Chat", key: "d1", threadId: "thr_d1", title: "Chat · Mona · Delivery", status: "working", updatedAt: now, quietSince: null, deadline: null, deferredReason: null, waitingOn: null }] });
  assert.equal(usesDesks(withDesk), true);
});

test("the panel's latest note shows the plain wake reason whole", () => {
  const held = task({ id: "held", title: "Hark notification sounds", displayState: "waiting", line: `Waiting for the bot: ${HELD} · wakes 08:30`, waitFor: "the bot", wakeAt: now + 3_600_000 });
  const model = panelModel({ bot: bot([held]), snapshot, now, yours: [] });
  const detail = taskDetail(model.waiting[0] as never, { now, botName: "Lab Bot" });
  assert.equal(detail.latest, "Needs proof for 2 requirements");
});
