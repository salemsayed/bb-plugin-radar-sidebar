import type { BoardRow } from "@/components/radar/board";
import { effectiveIndicator, isHeldThread } from "../../components/radar/time";
import type { DeskRow, Overview, Queue } from "./shapes";
import { headline, type ItemRow, type WaitRow, type Waits } from "./waits";
import { itemWords, workRows, type WorkBoard, type WorkRow } from "./work";
import { linkJobs } from "./links";
import { withReviews } from "./parked";

export type ReviewRow = WaitRow | { id: "rules"; kind: "rules"; count: number };
export type Timeline = ReturnType<typeof linkJobs>;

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

export function homeTimeline(waits: Waits, overview: Overview | null, board: WorkBoard | null, queue: Queue | null, rows: readonly BoardRow[], now: number, only?: string): Timeline {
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
  for (const { bot, running, chatting, previous } of rows) {
    if (only && bot.key !== only) continue;
    const add = (thread: string, title: string, at: number) => {
      if (tracked.has(thread)) return;
      tracked.add(thread);
      activity.push({ id: thread, thread, bot: bot.key, kind: "worker", owner: bot.name, title, hidden: bot.private,
        state: "Running", text: "", at, result: false });
    };
    for (const thread of running) add(thread.id, bot.private ? "Private worker" : thread.displayTitle, thread.experimental_statusChangedAt || thread.createdAt || thread.latestAttentionAt);
    if (chatting) add(bot.current, "Chat in progress", now);
    for (const thread of previous) {
      if (tracked.has(thread.id)) continue;
      tracked.add(thread.id);
      const indicator = effectiveIndicator(thread);
      const failed = indicator === "unread-error" || indicator === "queued-failed";
      const pending = thread.hasPendingInteraction || indicator === "waiting-for-input";
      const state = pending ? "Needs input" : failed || thread.status === "error" ? "Failed" :
        isHeldThread(thread) ? "Queued" : thread.isUnread ? "Unread" : "Earlier work";
      activity.push({
        id: thread.id, thread: thread.id, bot: bot.key, kind: "worker", owner: bot.name, hidden: bot.private,
        title: bot.private ? "Private worker" : thread.displayTitle, state, text: "", risk: failed,
        at: thread.latestAttentionAt || thread.experimental_statusChangedAt || thread.createdAt, result: !pending,
      });
    }
  }
  activity.sort((a, b) => Number(!!b.risk) - Number(!!a.risk) || Number(a.result) - Number(b.result)
    || (a.due ?? Infinity) - (b.due ?? Infinity) || b.at - a.at);
  const timeline = linkJobs(review, activity);
  return { ...timeline, saved: withReviews(timeline.saved, overview?.parked) };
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
