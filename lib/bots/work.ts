import { z } from "zod";
import { item, type Overview } from "./shapes";
import { headline } from "./waits";

const assignment = z.object({
  id: z.string(), bot: z.string(), title: z.string(), thread: z.string(), note: z.string(),
  revision: z.number(), at: z.number(), due: z.number().nullable(), evidence: z.string().nullable(),
  dependency: z.string().nullable(), phase: z.enum(["active", "waiting", "blocked", "completed", "cancelled"]),
});
const receipt = z.object({
  id: z.string(), thread: z.string(), state: z.enum(["queued", "sent", "finished", "stopped", "removed", "failed"]),
  redirected: z.boolean(), retries: z.number(),
});
const delivery = {
  queued: "Queued", sent: "Sent to BB", finished: "Turn finished", stopped: "Turn stopped",
  removed: "Removed from queue", failed: "Delivery failed",
};
export const workBoard = z.object({
  version: z.number(), work: z.array(assignment), results: z.array(item).default([]), receipts: z.array(receipt).default([]),
});
export type WorkBoard = z.infer<typeof workBoard>;
export type WorkRow = {
  id: string; thread: string; owner: string; title: string; text: string; state: string;
  at: number; due?: number | null; risk?: boolean; result: boolean;
};

export function workRows(overview: Overview, board: WorkBoard | null, now: number): WorkRow[] {
  const rows: WorkRow[] = [];
  const bots = new Map(overview.bots.map(bot => [bot.key, bot]));
  const publicBot = (key: string) => bots.get(key)?.private === false;
  const waiting = new Set(overview.bots.flatMap(bot => [...bot.open, ...bot.later, ...bot.owes].map(row => row.id)));
  for (const bot of overview.bots) {
    for (const handoff of bot.owes) {
      const visible = !bot.private && publicBot(handoff.bot);
      const old = now - handoff.openedAt >= 86400000;
      rows.push({ id: handoff.id, thread: bot.chat, owner: bot.name, title: visible ? headline(handoff) : "Private handoff",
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
    const state = late ? "Overdue" : linked && !result ? "Waiting on an item" : job.phase;
    rows.push({ id: job.id, thread: job.thread, owner: owner.name, title: owner.private ? "Private assignment" : job.title,
      text: owner.private ? "" : [job.note, job.evidence].filter(Boolean).join(" · "), state, at: job.at,
      due: result ? null : job.due, risk: late || job.phase === "blocked", result });
  }
  const receipts = new Map(board?.receipts.map(entry => [entry.id, entry]));
  for (const decision of board?.results ?? []) {
    const owner = bots.get(decision.bot);
    if (!owner || (decision.kind === "handoff" && !publicBot(decision.waitsOn))) continue;
    const sent = receipts.get(decision.id);
    const status = sent ? [delivery[sent.state], sent.redirected ? "redirected" : "", sent.retries ? "resent" : ""].filter(Boolean).join(" · ") : null;
    rows.push({ id: decision.id, thread: sent?.thread ?? decision.asker, owner: owner.name, title: owner.private ? "Private item" : headline(decision),
      text: owner.private ? "" : decision.answer ?? "", state: status ?? (decision.state === "withdrawn" ? "Withdrawn" :
        decision.kind === "alert" ? "Seen" : decision.kind === "handoff" ? "Bot replied" : "Answered"),
      at: decision.closedAt ?? decision.openedAt, result: true });
  }
  return rows.sort((a, b) => Number(!!b.risk) - Number(!!a.risk) || (a.due ?? Infinity) - (b.due ?? Infinity) || b.at - a.at);
}
