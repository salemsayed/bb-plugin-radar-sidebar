import assert from "node:assert/strict";
import { test } from "node:test";
import { matchingThreads } from "../components/radar/DeskHistory";
import { deskLabel, deskParts } from "../components/radar/panel/deskPresentation";
import { panelModel } from "../components/radar/panel/panelModel";
import { deskStatus, GROUP_TITLE } from "../components/radar/panel/status";
import { matchesSearch, normalizeArabicSearch } from "../lib/arabicSearch";
import { deskSchema, type BotDesk, type BotTasksBot } from "../lib/botTasks";
import type { WorkerSnapshot } from "../components/radar/useDispatchWorkers";

const now = Date.parse("2026-12-06T12:00:00+02:00");

function desk(over: Partial<BotDesk>): BotDesk {
  return {
    id: "chat:d1", desk: "whatsapp", label: "WhatsApp", key: "k1", threadId: "thr_d1", title: "WhatsApp · Laila Hassan · Late delivery",
    status: "draft", updatedAt: now - 60_000, quietSince: null, deadline: null, deferredReason: null, ...over,
  } as BotDesk;
}

test("Radar shows the words, tone and title parts core presents for a desk", () => {
  const shown = desk({ presentation: { heading: "Laila Hassan", channel: "WhatsApp", person: "Laila Hassan", subject: "Late delivery", status: "3 to approve", tone: "warn", later: false } });
  assert.deepEqual(deskLabel(shown), { words: "3 to approve", tone: "warn" });
  assert.deepEqual(deskParts(shown), { channel: "WhatsApp", person: "Laila Hassan", subject: "Late delivery" });
  const status = deskStatus(shown, now);
  assert.deepEqual([status.group, status.mark, status.words, status.tone], ["waiting", "ready", "3 to approve", "warn"]);
});

test("without core's presentation Radar falls back to the same canonical words", () => {
  const cases: [Partial<BotDesk>, string, string][] = [
    [{ status: "draft" }, "Reply ready", "warn"],
    [{ status: "draft", pendingCount: 2 }, "2 to approve", "warn"],
    [{ status: "blocked", question: { id: "q", state: "open" } }, "Answer needed", "ask"],
    [{ status: "blocked", question: { id: "q", state: "later" } }, "Later", "neutral"],
    [{ status: "working" }, "Working", "info"],
    [{ status: "deferred" }, "Queued", "neutral"],
    [{ status: "waiting", waitingOn: "Mona" }, "Waiting on Mona", "neutral"],
    [{ status: "info" }, "For your info", "neutral"],
    [{ status: "done" }, "Done", "good"],
  ];
  for (const [over, words, tone] of cases) assert.deepEqual(deskLabel(desk(over)), { words, tone }, JSON.stringify(over));
});

test("Radar keeps its groups: only an open question is Needs you, drafts sit in Open desks, Later parks", () => {
  assert.equal(GROUP_TITLE.desks, "Open desks");
  assert.deepEqual(Object.values(GROUP_TITLE).includes("Active desks"), false);
  const asking = deskStatus(desk({ status: "blocked", question: { id: "q", state: "open" } }), now);
  assert.deepEqual([asking.group, asking.words, asking.tone], ["needs", "Answer needed", "ask"]);
  const parked = deskStatus(desk({ status: "blocked", question: { id: "q", state: "later" } }), now);
  assert.deepEqual([parked.group, parked.words], ["later", "Later"]);
  const queued = deskStatus(desk({ status: "deferred" }), now);
  assert.match(queued.words, /Queued/);
  const bot = {
    key: "erbareeq", name: "ERBareeq Bot", order: 0, coordinatorThreadId: "thr_coord", tasksV2: true,
    summary: { needs: 0, working: 0, queued: 0, offline: 0, waiting: 0, done: 0, notStarted: 0 }, unlinked: [], updates: [], tasks: [],
    desks: [desk({}), desk({ id: "chat:d2", threadId: "thr_d2", status: "blocked", title: "Chat · Hany Fawzy · Quote for 40 drums", label: "Chat", desk: "chat", question: { id: "q", state: "open" } })],
  } as unknown as BotTasksBot;
  const snapshot = { known: new Set(), byBot: {}, chat: new Set() } as unknown as WorkerSnapshot;
  const model = panelModel({ bot, snapshot, now, yours: [] });
  assert.deepEqual(model.desks.map(item => [item.desk.id, item.status.words]), [["chat:d1", "Reply ready"]]);
  assert.deepEqual(model.deskAsks.map(item => item.desk.id), ["chat:d2"]);
});

test("desk rows parse with or without core's presentation, and an unknown tone reads as neutral", () => {
  const row = { id: "chat:d1", desk: "chat", label: "Chat", key: "k", threadId: "thr", title: "Chat · Mona · Invoice", status: "waiting", updatedAt: 1, quietSince: null, deadline: null, deferredReason: null };
  assert.equal(deskSchema.parse(row).presentation, undefined);
  const shown = deskSchema.parse({ ...row, presentation: { heading: "Mona", channel: "Chat", person: "Mona", subject: "Invoice", status: "Waiting", tone: "sparkly", later: false } });
  assert.equal(shown.presentation?.tone, "neutral");
  assert.deepEqual(deskLabel(shown), { words: "Waiting", tone: "neutral" });
});

test("desk thread search finds Arabic names however they are spelled", () => {
  assert.equal(normalizeArabicSearch("أحمد"), normalizeArabicSearch("احمد"));
  assert.equal(matchesSearch(["فاطمة علي"], "فاطمه"), true);
  const rows = [{ threadId: "a", title: "WhatsApp · أحمد حسن · الفاتورة" }, { threadId: "b", title: "Chat · Mona · Invoice" }];
  assert.deepEqual(matchingThreads(rows, "احمد").map(row => row.threadId), ["a"]);
  assert.deepEqual(matchingThreads(rows, "الفاتوره").map(row => row.threadId), ["a"]);
  assert.deepEqual(matchingThreads(rows, "mona invoice").map(row => row.threadId), ["b"]);
  assert.deepEqual(matchingThreads(rows, "").length, 2);
});
