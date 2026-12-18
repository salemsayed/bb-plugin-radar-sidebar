import { z } from "zod";
import { item, type Item, type Overview } from "./shapes";
import { headline } from "./waits";

export const assignment = z.object({
  source: z.string().optional(),
  handoffId: z.string().optional(),
  id: z.string(), bot: z.string(), title: z.string(), thread: z.string(), note: z.string(),
  revision: z.number(), at: z.number(), due: z.number().nullable(), evidence: z.string().nullable(),
  dependency: z.string().nullable(), phase: z.enum(["active", "waiting", "blocked", "completed", "cancelled"]),
});
export const historyEntry = assignment.extend({
  replies: z.array(z.object({
    id: z.string(), thread: z.string(), at: z.number(), responder: z.string().nullable(), responderKey: z.string().nullable(),
    request: z.string(), answer: z.string(),
  })).optional(),
});
const receipt = z.object({
  id: z.string(), thread: z.string(), state: z.enum(["queued", "sent", "finished", "stopped", "removed", "failed"]),
  redirected: z.boolean(), retries: z.number(), unconfirmed: z.literal(true).optional(), acknowledged: z.literal(true).optional(),
});
const delivery = {
  queued: "Queued", sent: "Sent to BB", finished: "Turn finished", stopped: "Turn stopped",
  removed: "Removed from queue", failed: "Delivery failed",
};
export const workBoard = z.object({
  next: z.object({ id: z.string(), at: z.number() }).nullable().optional(),
  version: z.number(), work: z.array(assignment), results: z.array(item).default([]), receipts: z.array(receipt).default([]),
});
export type WorkBoard = z.infer<typeof workBoard>;
export type WorkRow = {
  id: string; thread: string; owner: string; title: string; text: string; state: string;
  bot: string; kind: "handoff" | "work" | "decision" | "worker" | "desk";
  activeChat?: boolean; request?: string;
  phase?: "active" | "waiting" | "blocked" | "completed" | "cancelled";
  detail?: string; evidence?: string | null; link?: string | null; hidden?: boolean;
  revision?: number; original?: { thread: string; seq: number };
  receipt?: z.infer<typeof receipt>; source?: string; responder?: string; terms?: string;
  handoffId?: string; requestedBy?: string; related?: WorkRow[];
  at: number; due?: number | null; risk?: boolean; result: boolean;
};

export const newestFirst = (a: WorkRow, b: WorkRow) => b.at - a.at || a.id.localeCompare(b.id);

export function appendBoard(board: WorkBoard, page: WorkBoard): WorkBoard {
  if (board.version !== page.version) throw new Error("Cannot combine different versions of the history.");
  return { ...board, next: page.next, results: [...board.results, ...page.results], receipts: [...board.receipts, ...page.receipts] };
}

export function detailOf(item: Item): string {
  if (item.kind === "alert") return [item.body.title, item.body.text].filter(Boolean).join("\n");
  if (item.kind === "handoff") return item.body.request;
  return item.body.question;
}

export function itemWords(item: Item): string {
  const extra = item.kind === "question" ? [item.body.why, item.body.recommend, ...item.body.options,
    ...item.body.fields.flatMap(field => [field.label, ...field.options])] : [];
  const body = detailOf(item);
  const singleLine = /[\r\n]/.test(body) ? body.replace(/[\r\n]/g, "") : "";
  return [body, item.askerTitle, item.answer, item.replyWait?.name, item.replyWait?.excerpt, ...extra, singleLine].filter(Boolean).join(" ");
}

export function workRows(overview: Overview, board: WorkBoard | null, now: number): WorkRow[] {
  const rows: WorkRow[] = [];
  const bots = new Map(overview.bots.map(bot => [bot.key, bot]));
  const publicBot = (key: string) => bots.get(key)?.private === false;
  const waiting = new Set(overview.bots.flatMap(bot => [...bot.open, ...bot.later, ...bot.owes].map(row => row.id)));
  for (const bot of overview.bots) {
    for (const handoff of bot.owes) {
      const visible = !bot.private && publicBot(handoff.bot);
      const old = now - handoff.openedAt >= 86400000;
      rows.push({ id: handoff.id, bot: bot.key, kind: "handoff", hidden: !visible, requestedBy: visible ? handoff.bot : undefined,
        detail: visible && handoff.kind === "handoff" ? handoff.body.request : "", source: visible ? handoff.asker : undefined,
        thread: bot.chat, owner: bot.name, title: visible ? headline(handoff) : "Private handoff",
        text: visible ? "From " + bots.get(handoff.bot)!.name : "", state: old ? "Waiting over a day" : "Handoff",
        at: handoff.openedAt, risk: old, result: false });
    }
  }
  for (const job of board?.work ?? []) {
    const owner = bots.get(job.bot);
    if (!owner) continue;
    const result = job.phase === "completed" || job.phase === "cancelled";
    const late = !result && job.due !== null && job.due <= now;
    const linked = job.dependency && waiting.has(job.dependency);
    const state = late ? "Overdue" : linked && !result && job.phase !== "blocked" ? "Waiting on an item" : job.phase;
    const original = owner.private ? null : /^(thr_[a-z0-9_]+):(\d+)$/i.exec(job.source ?? "");
    rows.push({ id: job.id, revision: job.revision, phase: job.phase,
      handoffId: owner.private ? undefined : job.handoffId,
      original: original ? { thread: original[1]!, seq: Number(original[2]) } : undefined, bot: owner.key, kind: "work", hidden: owner.private, link: job.dependency,
      evidence: owner.private ? null : job.evidence, detail: owner.private ? "" : job.note, thread: job.thread, owner: owner.name, title: owner.private ? "Private assignment" : job.title,
      text: owner.private ? "" : [job.note, job.evidence].filter(Boolean).join(" · "), state, at: job.at,
      due: result ? null : job.due, risk: late || job.phase === "blocked", result });
  }
  const receipts = new Map(board?.receipts.map(entry => [entry.id, entry]));
  for (const decision of board?.results ?? []) {
    const owner = bots.get(decision.bot);
    if (!owner || (decision.kind === "handoff" && !publicBot(decision.waitsOn))) continue;
    const sent = receipts.get(decision.id);
    const status = sent ? [sent.unconfirmed ? "Delivery unconfirmed" : delivery[sent.state], sent.redirected ? "redirected" : "",
      sent.retries ? "resent" : "", sent.acknowledged ? "acknowledged" : ""].filter(Boolean).join(" · ") : null;
    rows.push({ id: decision.id, bot: owner.key, kind: "decision", hidden: owner.private, receipt: sent,
      requestedBy: !owner.private && decision.state === "answered" && decision.kind !== "alert" ? owner.key : undefined,
      responder: decision.kind === "handoff" ? bots.get(decision.waitsOn)?.name : undefined,
      detail: owner.private ? "" : detailOf(decision), terms: owner.private ? "" : itemWords(decision),
      risk: (!!sent?.unconfirmed || sent?.state === "failed") && !sent?.acknowledged,
      thread: sent?.thread ?? decision.asker, owner: owner.name, title: owner.private ? "Private item" : headline(decision),
      text: owner.private ? "" : decision.answer ?? "", state: status ?? (decision.state === "withdrawn" ? (decision.closedBy === "card" ? "Dismissed" : "Withdrawn") :
        decision.kind === "alert" ? "Seen" : decision.kind === "handoff" ? "Bot replied" : "Answered"),
      at: decision.closedAt ?? decision.openedAt, result: true });
  }
  return rows.sort(newestFirst);
}
