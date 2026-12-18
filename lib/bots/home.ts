import type { BoardRow } from "@/components/radar/board";
import { effectiveIndicator, isHeldThread, isRunningThread } from "../../components/radar/time";
import type { DeskRow, Overview, Queue } from "./shapes";
import { headline, type ItemRow, type WaitRow, type Waits } from "./waits";
import { itemWords, newestFirst, workRows, type WorkBoard, type WorkRow } from "./work";
import { linkJobs } from "./links";
import { withReviews } from "./parked";
import { isWorkerDismissed } from "./dismissedWarnings";

export type ReviewRow = WaitRow | { id: "rules"; kind: "rules"; count: number };
export type Timeline = ReturnType<typeof homeTimeline>;

export function rank(row: ReviewRow) {
  if (row.kind === "rules") return 2;
  if (row.kind === "desk") return 1;
  if (row.kind === "thread") return 3;
  if (row.item.state === "withdrawn") return 5;
  return row.item.kind === "question" ? 0 : 4;
}

export function timeOf(row: ReviewRow) {
  if (row.kind === "item") return row.item.openedAt;
  if (row.kind === "thread") return row.at;
  return row.kind === "desk" ? row.desk.updatedAt : 0;
}

export function nextUp(waits: Waits, proposed = 0) {
  const pending: ReviewRow[] = [...waits.threads];
  const receipts: ItemRow[] = [];
  for (const group of waits.groups) {
    for (const row of group.rows) {
      if (row.kind === "item" && row.hold) receipts.push(row);
      else pending.push(row);
    }
  }
  if (proposed) pending.push({ kind: "rules", count: proposed, id: "rules" });
  pending.sort((a, b) => rank(a) - rank(b) || timeOf(a) - timeOf(b) || a.id.localeCompare(b.id));
  return { now: pending, saved: waits.later, receipts };
}

const deskStates: Record<string, string> = {
  "in-work": "In progress", waits: "Waiting", fyi: "For review", done: "Done", closed: "Closed", "needs-you": "Needs you",
};

export function deskActivity(desk: DeskRow, bot: { name: string; private: boolean } | undefined): WorkRow {
  const visible = bot?.private === false;
  return {
    id: "desk:" + desk.id, kind: "desk", thread: desk.thread ?? "", bot: desk.bot, owner: bot?.name ?? desk.bot, hidden: !visible,
    title: visible ? desk.title : "Private desk", state: deskStates[desk.label] ?? desk.label,
    terms: visible ? desk.kind : "", text: visible ? desk.summary : "", at: desk.updatedAt,
    result: desk.label === "closed" || desk.label === "done",
  };
}

function chatLabel(thread: BoardRow["previous"][number], hidden: boolean, failed: boolean) {
  if (failed) return "Bot chat";
  if (hidden) return "Private chat";
  if (thread.status === "starting") return "Starting a reply";
  if (thread.status === "stopping") return "Stopping";
  if (thread.status === "active") return "Chat in progress";
  if (thread.activity.backgroundCommands) return "Running a background command";
  if (thread.activity.workflows) return "Running a workflow";
  return "Working in the background";
}

function threadActivity(
  thread: BoardRow["previous"][number],
  bot: BoardRow["bot"],
  tracked: boolean,
  resolved: boolean,
  dismissed?: ReadonlyMap<string, number>,
): WorkRow | null {
  const coordinator = thread.id === bot.current;
  const running = isRunningThread(thread);
  const indicator = effectiveIndicator(thread);
  const historical = resolved && indicator === "queued-failed" && thread.status === "idle" && !thread.hasPendingInteraction;
  const rawFailed = !historical && (indicator === "unread-error" || indicator === "queued-failed");
  const at = (running && !rawFailed ? thread.experimental_statusChangedAt || thread.latestAttentionAt
    : thread.latestAttentionAt || thread.experimental_statusChangedAt) || thread.createdAt;
  const dismissedFailure = rawFailed && isWorkerDismissed(dismissed, thread.id, at);
  const failed = rawFailed && !dismissedFailure;
  if (!failed && (tracked || coordinator && !running)) return null;
  const pending = thread.hasPendingInteraction || indicator === "waiting-for-input";
  const state = failed ? (indicator === "queued-failed" ? "Send failed" : "Failed")
    : dismissedFailure ? "Dismissed"
    : running ? "Running" : pending ? "Needs input" : historical ? "Resolved"
    : thread.status === "error" ? "Failed" : isHeldThread(thread) ? "Queued" : thread.isUnread ? "Unread" : "Earlier work";
  const activeChat = coordinator && !failed && thread.status === "active" && !bot.private;
  const title = coordinator ? chatLabel(thread, bot.private, failed)
    : bot.private ? "Private worker" : thread.displayTitle;
  return {
    id: thread.id, thread: thread.id, bot: bot.key, kind: "worker", owner: bot.name, hidden: bot.private,
    title, state, activeChat, text: "", risk: failed, at, result: !running && !pending,
  };
}

export function homeTimeline(waits: Waits, overview: Overview | null, board: WorkBoard | null, queue: Queue | null,
  rows: readonly BoardRow[], now: number, only?: string, resolved?: ReadonlySet<string>, dismissedWorkers?: ReadonlyMap<string, number>) {
  const review = nextUp(waits, only ? 0 : queue?.proposed);
  const known = new Set([...review.now, ...review.receipts, ...review.saved].map(row => row.id));
  const activity = overview ? workRows(overview, board, now).filter(row => (!only || row.bot === only) && !known.has(row.id)) : [];
  const tracked = new Set(activity.filter(row => !row.result && row.kind === "work").map(row => row.thread));
  for (const row of review.now) {
    if (row.kind === "item") tracked.add(row.item.asker);
    if (row.kind === "desk" && row.desk.thread) tracked.add(row.desk.thread);
    if (row.kind === "thread") tracked.add(row.threadId);
  }
  const byKey = new Map(rows.map(row => [row.bot.key, row.bot]));
  for (const desk of queue?.desks ?? []) {
    if (desk.label === "needs-you" || only && desk.bot !== only) continue;
    if (desk.thread && tracked.has(desk.thread)) continue;
    if (desk.thread && !["done", "closed"].includes(desk.label)) tracked.add(desk.thread);
    activity.push(deskActivity(desk, byKey.get(desk.bot)));
  }
  const listed = new Set<string>();
  for (const { bot, running, chat, previous } of rows) {
    if (only && bot.key !== only) continue;
    for (const thread of [...running, ...previous, ...(chat ? [chat] : [])]) {
      if (listed.has(thread.id)) continue;
      listed.add(thread.id);
      const entry = threadActivity(thread, bot, tracked.has(thread.id), resolved?.has(thread.id) ?? false, dismissedWorkers);
      if (entry) activity.push(entry);
    }
  }
  for (const row of activity) {
    if (row.bot !== "lab" || row.hidden || row.result || row.risk) continue;
    const request = overview?.workerRequests?.find(item => item.thread === row.thread);
    if (request && (row.kind === "work" || row.kind === "worker" && row.state === "Running" && request.at >= row.at))
      row.request = request.text;
  }
  const timeline = linkJobs(review, activity.sort(newestFirst));
  const warnings = timeline.updates.filter(row => row.risk);
  const running = timeline.updates.filter(row => !row.risk && row.kind === "worker" && !row.result).sort(newestFirst);
  const updates = timeline.updates.filter(row => !row.risk && row.kind !== "worker" &&
    (!row.result || row.kind === "work" || row.kind === "decision" && !!row.receipt)).sort(newestFirst);
  return { ...timeline, running, updates, warnings, saved: withReviews(timeline.saved, overview?.parked) };
}

export function normalize(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[\p{M}ـ]/gu, "").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)).replace(/\s+/gu, " ").trim();
}

export function reviewTitle(row: ReviewRow): string {
  if (row.kind === "thread") return row.title;
  if (row.kind === "rules") return row.count === 1 ? "Review a proposed rule" : "Review " + row.count + " proposed rules";
  if (row.kind === "desk") return row.bot.private ? "Private desk" : row.desk.title;
  if (row.bot.private) return row.item.kind === "alert" ? "Private alert" : "Private question";
  return row.review?.title ?? headline(row.item);
}

export function reviewState(row: ReviewRow): string {
  if (row.kind === "rules") return "Desks";
  if (row.kind === "thread") return "Thread";
  if (row.kind === "desk") return "Desk";
  if (row.item.state === "later") return row.item.laterUntil === null ? "Parked" : "Later";
  if (row.item.state === "withdrawn") return "Closed";
  if (row.item.kind === "alert") return "Alert";
  return "Question";
}

export function reviewWords(row: ReviewRow): string {
  const bot = "bot" in row ? row.bot : null;
  let words = "";
  if (row.kind === "item" && !row.bot.private) words = [itemWords(row.item), row.desk?.title, row.desk?.kind, row.review?.detail,
    row.job ? activityWords(row.job) : ""].join(" ");
  if (row.kind === "desk" && !row.bot.private) words = [row.desk.summary, row.desk.kind].join(" ");
  return normalize([reviewTitle(row), bot?.name, bot?.key, reviewState(row), words].join(" "));
}

export function activityWords(row: WorkRow): string {
  return normalize([row.owner, row.bot, row.title, row.state, row.kind, row.text, row.detail, row.terms, row.result ? "history" : ""].join(" "));
}

export const matches = (words: string, terms: readonly string[]) => terms.every(term => words.includes(term));
