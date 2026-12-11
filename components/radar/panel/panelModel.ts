import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { deskShown, isClosed, isSameLocalDay, needsYou, sortDesks, type Attempt, type BotDesk, type BotTaskRow, type BotTasksBot, type CanonicalDeskLink } from "@/lib/botTasks";
import { elapsed } from "../elapsed";
import { formAsk } from "../formAsk";
import { isQuestionRow, isStepAsk, needsTopic, questionTopic } from "../questions";
import { stageText, stageTitle } from "../stage";
import { shortAgo } from "../time";
import type { WorkerSnapshot } from "../useDispatchWorkers";
import { cardOrder, holderName, plainNote, plainWorkerTitle, taskHeadline } from "../workText";
import { deskParts, deskStatus, taskStatus, type Group, type Status } from "./status";
import { detailReason, waitsOnPeople, type IdleWait } from "./taskWords";

export { detailReason } from "./taskWords";

export interface SourceDeskRef { threadId: string; label: string }
export interface TaskItem { kind: "task"; key: string; title: string; status: Status; at: number; task: BotTaskRow; attempts: Attempt[]; running: Attempt[]; waitsOn: IdleWait | null; reason: string; ownsReason: boolean; holder: string; sourceDesk?: SourceDeskRef }
export interface DeskItem { kind: "desk"; key: string; title: string; status: Status; at: number; desk: BotDesk }
export interface ThreadItem { kind: "thread"; key: string; title: string; status: Status; at: number; threadId: string }
export type WorkItem = TaskItem | DeskItem | ThreadItem;

export interface PanelModel {
  asks: TaskItem[];
  deskAsks: DeskItem[];
  stuck: WorkItem[];
  working: WorkItem[];
  people: TaskItem[];
  followUps: TaskItem[];
  desks: DeskItem[];
  yours: ThreadItem[];
  later: WorkItem[];
  doneToday: WorkItem[];
  doneEarlier: WorkItem[];
  workers: number | null;
  chatting: boolean;
  stepsOnly: boolean;
}

const TEST_TASK = /^TEST\b/;
const TEST_OUTCOME = /^TEST fixture\b/i;


function idleWait(task: BotTaskRow, bot: BotTasksBot, snapshot: WorkerSnapshot, now: number): IdleWait | null {
  if (!/\bwakes on thread-idle\b/i.test(task.line)) return null;
  const named = /\bthr_[a-z0-9]+/.exec(task.line)?.[0];
  if (named) {
    for (const other of bot.tasks) {
      const attempt = (snapshot.byTask[other.id] ?? []).find(a => a.threadId === named);
      if (!attempt) continue;
      if (attempt.state === "running") return { title: other.id === task.id ? "" : stageTitle(other.title, other.outcome), running: other.id !== task.id };
      return { title: "", running: false, idleFor: attempt.endedAt != null ? elapsed(attempt.endedAt, now) : undefined };
    }
  }
  const own = (snapshot.byTask[task.id] ?? []).filter(a => a.state !== "running").sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
  return own ? { title: "", running: false, idleFor: own.endedAt != null ? elapsed(own.endedAt, now) : undefined } : null;
}

function taskTitle(task: BotTaskRow): string {
  const form = formAsk(task.needs?.question);
  if (form) return isQuestionRow(task) ? questionTopic(form.headline) : stageTitle(task.title, task.outcome);
  if (task.displayState === "needs" && task.needs?.question && /\?/.test(task.needs.question)) return needsTopic(task.needs.question, stageTitle(task.title, task.outcome));
  if (isQuestionRow(task)) return questionTopic(task.needs?.question ?? task.title);
  return stageTitle(task.title, task.outcome);
}

function distinctTitles(items: TaskItem[]): void {
  const look = (item: TaskItem) => `${item.title}\n${item.status.words}\n${item.status.note}`;
  const totals = new Map<string, number>();
  for (const item of items) totals.set(look(item), (totals.get(look(item)) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const item of items) {
    const key = look(item);
    const total = totals.get(key) ?? 1;
    if (total < 2) continue;
    const goal = item.task.outcome ? stageTitle(item.task.outcome) : "";
    if (goal && goal !== item.title && goal.toLowerCase().startsWith(item.title.toLowerCase()) && goal.length <= 70) { item.title = goal; continue; }
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    item.title = `${item.title} (${n} of ${total})`;
  }
}

function deskItem(desk: BotDesk, now: number): DeskItem {
  const { person, subject } = deskParts(desk);
  return { kind: "desk", key: `desk:${desk.id}`, title: person && !needsYou(desk) ? `${person} · ${subject}` : subject, status: deskStatus(desk, now), at: desk.updatedAt, desk };
}

function byHolder(a: TaskItem, b: TaskItem): number {
  const rank = (item: TaskItem) => item.holder === "You" ? 0 : item.holder ? 1 : 2;
  return rank(a) - rank(b) || a.holder.localeCompare(b.holder) || bySoonest(a, b);
}

function bySoonest(a: WorkItem, b: WorkItem): number {
  const wake = (item: WorkItem) => item.kind === "task" ? item.task.wakeAt ?? Infinity : Infinity;
  return wake(a) - wake(b);
}

export interface PanelInput {
  bot: BotTasksBot;
  snapshot: WorkerSnapshot;
  now: number;
  yours: readonly PluginSidebarThread[];
  canonicalLinks?: readonly CanonicalDeskLink[];
}

const REF_CODE_RE = /\b(?:R|MR|WO|EX|SO|INV|PO|BQ)-\d{2,}\b|\b(?:Feedback|Bricks|Redemption|Support)\s*#\d+\b|(?<!\w)#\d{4,}\b/gi;

function extractRefCodes(...texts: (string | null | undefined)[]): Set<string> {
  const out = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    for (const match of text.matchAll(REF_CODE_RE)) {
      out.add(match[0]!.toLowerCase().replace(/\s+/g, " ").trim());
    }
  }
  return out;
}

function normalizePhrase(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholeWord(haystack: string, needle: string): boolean {
  if (needle.length < 3) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, "iu").test(haystack);
}

function deskOriginLabel(desk: BotDesk): string {
  const { channel, person } = deskParts(desk);
  return person ? `${channel} · ${person}` : channel;
}

function matchDeskToTask(desk: DeskItem, tasks: readonly TaskItem[], allowWaitingHeuristic = false, canonicalLinks?: readonly CanonicalDeskLink[]): TaskItem | null {
  if (canonicalLinks?.length) {
    const serverLink = canonicalLinks.find(link => link.deskId === desk.desk.id);
    if (serverLink) {
      const byServer = tasks.find(item => item.task.id === serverLink.taskId);
      if (byServer) return byServer;
    }
  }
  const deskThread = desk.desk.threadId;
  if (deskThread) {
    const deskTag = `desk:${deskThread}`;
    const byTag = tasks.find(item => item.task.tags.includes(deskTag));
    if (byTag) return byTag;
  }
  const linkedWorkers = desk.desk.linkedWorkerIds;
  if (linkedWorkers?.length) {
    const workerSet = new Set(linkedWorkers);
    const byWorker = tasks.find(
      item =>
        item.running.some(a => workerSet.has(a.threadId)) ||
        item.attempts.some(a => workerSet.has(a.threadId)) ||
        (item.task.conversationThreadId !== null && workerSet.has(item.task.conversationThreadId)),
    );
    if (byWorker) return byWorker;
  }
  if (deskThread) {
    const direct = tasks.find(
      item =>
        item.task.conversationThreadId === deskThread ||
        item.task.ask?.ref.threadId === deskThread ||
        item.attempts.some(a => a.threadId === deskThread),
    );
    if (direct) return direct;
  }
  const deskRefs = extractRefCodes(desk.title, desk.desk.title, desk.desk.key);
  if (deskRefs.size) {
    for (const task of tasks) {
      const taskRefs = extractRefCodes(task.title, task.task.title, task.task.outcome, task.task.line);
      for (const ref of deskRefs) {
        if (taskRefs.has(ref)) return task;
      }
    }
  }
  if (!allowWaitingHeuristic) return null;
  const { person, subject } = deskParts(desk.desk);
  const personCandidates = [desk.desk.waitingOn, person]
    .map(p => (p ?? "").replace(/\s*\([^)]*\)\s*/g, " ").trim())
    .filter(p => p.length >= 3);
  if (!personCandidates.length) return null;
  const deskText = normalizePhrase(`${desk.title} ${desk.desk.title} ${subject}`);
  const deskWake = desk.desk.wake?.state === "pending" ? desk.desk.wake.at : null;
  for (const task of tasks) {
    const taskBlob = `${task.title} ${task.task.title} ${task.task.holder ?? ""} ${task.task.outcome ?? ""} ${task.task.line}`;
    if (!personCandidates.some(p => containsWholeWord(taskBlob, p))) continue;
    const wakeMatches =
      deskWake !== null &&
      task.task.wakeAt !== undefined &&
      Math.abs(deskWake - task.task.wakeAt) <= 60_000;
    const taskPhrase = normalizePhrase(task.task.title || task.title);
    const titleWords = taskPhrase.split(" ").filter(w => w.length >= 3);
    const topicMatches = titleWords.length >= 2 && deskText.includes(taskPhrase);
    if (wakeMatches || topicMatches) return task;
  }
  return null;
}

export function panelModel({ bot, snapshot, now, yours, canonicalLinks }: PanelInput): PanelModel {
  const open = cardOrder(bot.tasks.filter(task => !isClosed(task.displayState)));
  const closed = bot.tasks.filter(task => isClosed(task.displayState) && !TEST_TASK.test(task.title) && !TEST_OUTCOME.test(task.outcome ?? "")).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const reasonOwner = new Map<string, string>();
  const reasonOf = (task: BotTaskRow) => detailReason(stageText(task.needs?.question ?? task.line, task.displayState === "needs"));
  const runs = (id: string) => (snapshot.byTask[id] ?? []).some(a => a.state === "running");
  for (const task of [...open, ...closed]) {
    const reason = reasonOf(task);
    const owner = reasonOwner.get(reason);
    if (!owner || runs(task.id) && !runs(owner)) reasonOwner.set(reason, task.id);
  }
  const items = [...open, ...closed].map((task): TaskItem => {
    const attempts = snapshot.byTask[task.id] ?? [];
    const running = attempts.filter(a => a.state === "running" && a.threadId !== bot.coordinatorThreadId);
    const waitsOn = running.length ? null : idleWait(task, bot, snapshot, now);
    const reason = reasonOf(task);
    const holder = !waitsOnPeople(task) ? "" : task.waitFor === "you" ? "You" : holderName(task.holder);
    return { kind: "task", key: `task:${task.id}`, title: taskTitle(task), status: taskStatus({ task, running, now, waitsOn, botName: bot.name }), at: task.completedAt ?? now - task.ageMs, task, attempts, running, waitsOn, reason, ownsReason: reasonOwner.get(reason) === task.id, holder };
  });
  distinctTitles(items);
  const asks = items.filter(item => item.status.group === "needs");
  const askTitles = new Set(asks.map(item => stageTitle(item.task.title).toLowerCase()));
  const shadowed = (item: TaskItem) => item.task.displayState === "waiting" && item.status.group !== "later" && askTitles.has(stageTitle(item.task.title).toLowerCase());
  const visibleDesks = bot.desks.filter(desk => deskShown(desk, now));
  const desks = sortDesks(visibleDesks).map(desk => deskItem(desk, now));
  const unlinked = bot.unlinked.map((worker): ThreadItem => ({ kind: "thread", key: `worker:${worker.threadId}`, title: taskHeadline(plainWorkerTitle(worker.title || "Worker")), status: { group: "working", mark: "working", words: "Working", note: "on its own, not filed as a task" }, at: now, threadId: worker.threadId }));
  const taskGroup = (name: Group): TaskItem[] => items.filter(item => item.status.group === name && !shadowed(item));
  const activeTaskPool = [...taskGroup("working"), ...taskGroup("stuck")];
  const waitingTasks = taskGroup("waiting");
  const workingDesks: DeskItem[] = [];
  const activeDesks: DeskItem[] = [];
  for (const desk of desks) {
    if (desk.status.group !== "working" && desk.status.group !== "waiting") continue;
    const linked =
      matchDeskToTask(desk, activeTaskPool, false, canonicalLinks) ??
      (desk.status.group === "waiting" ? matchDeskToTask(desk, waitingTasks, true, canonicalLinks) : null);
    if (linked && desk.desk.threadId) {
      if (!linked.sourceDesk) {
        linked.sourceDesk = { threadId: desk.desk.threadId, label: deskOriginLabel(desk.desk) };
      }
      continue;
    }
    if (desk.status.group === "working" && desk.desk.active !== false) {
      workingDesks.push(desk);
    } else {
      activeDesks.push(desk);
    }
  }
  const done: WorkItem[] = [...taskGroup("done"), ...desks.filter(item => item.status.group === "done")].sort((a, b) => b.at - a.at);
  return {
    asks,
    deskAsks: desks.filter(item => item.status.group === "needs"),
    stuck: [...taskGroup("stuck"), ...desks.filter(item => item.status.group === "stuck")],
    working: [...taskGroup("working"), ...workingDesks, ...unlinked],
    people: waitingTasks.filter(item => waitsOnPeople(item.task)).sort(byHolder),
    followUps: waitingTasks.filter(item => !waitsOnPeople(item.task)).sort(bySoonest),
    desks: activeDesks,
    yours: yours.map((thread): ThreadItem => {
      const age = shortAgo(thread.latestAttentionAt, now);
      return { kind: "thread", key: `yours:${thread.id}`, title: plainNote(thread.displayTitle), status: { group: "waiting", mark: "info", words: "Your chat", note: age ? `active ${age === "now" ? "just now" : `${age} ago`}` : "" }, at: thread.latestAttentionAt, threadId: thread.id };
    }),
    later: [...taskGroup("later"), ...desks.filter(item => item.status.group === "later")],
    doneToday: done.filter(item => isSameLocalDay(item.at, now)),
    doneEarlier: done.filter(item => !isSameLocalDay(item.at, now)),
    workers: snapshot.known.has(bot.key) ? snapshot.byBot[bot.key]?.length ?? 0 : null,
    chatting: snapshot.chat.has(bot.key),
    stepsOnly: asks.length > 0 && asks.every(item => isStepAsk(item.task)) && !desks.some(item => item.status.group === "needs"),
  };
}

export interface Tally { group: Group; count: number; label: string }

export function panelTally(model: PanelModel): Tally[] {
  const freshAsks = model.asks.length + model.deskAsks.length;
  const parts: Tally[] = [
    { group: "needs", count: freshAsks, label: model.stepsOnly ? (freshAsks === 1 ? "step for you" : "steps for you") : freshAsks === 1 ? "needs you" : "need you" },
    { group: "stuck", count: model.stuck.length, label: "stuck" },
    { group: "working", count: model.working.length, label: "working" },
    { group: "people", count: model.people.length, label: model.people.length === 1 ? "waits on someone" : "wait on people" },
    { group: "followUps", count: model.followUps.length, label: model.followUps.length === 1 ? "bot follow-up" : "bot follow-ups" },
    { group: "desks", count: model.desks.length, label: model.desks.length === 1 ? "desk" : "desks" },
    { group: "later", count: model.later.length, label: "later" },
  ];
  return parts.filter(part => part.count > 0);
}
