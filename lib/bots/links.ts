import type { ReviewRow } from "./home";
import type { ItemRow } from "./waits";
import type { WorkRow } from "./work";

type Review = { now: ReviewRow[]; saved: ItemRow[]; receipts: ItemRow[] };

function visibleDeadline(job: WorkRow, row: ItemRow) {
  const { state, laterUntil } = row.item;
  return state === "later" && job.due != null && (laterUntil === null || laterUntil >= job.due);
}

function linkedState(job: WorkRow, primary: WorkRow | undefined) {
  if (!primary || job.result || job.risk || job.state !== "waiting") return job.state;
  if (primary.risk) return job.state;
  return primary.responder ? "Bot replied" : "Answered · awaiting update";
}

export function linkJobs(review: Review, activity: WorkRow[]) {
  const jobs = activity.filter(row => row.kind === "work" && row.link && !row.hidden);
  if (!jobs.length) return { ...review, activity, updates: activity };
  const owners = new Map<string, WorkRow | null>();
  for (const job of jobs) {
    for (const id of new Set([job.link, job.handoffId])) {
      if (id) owners.set(id, owners.has(id) ? null : job);
    }
  }
  const entries = new Map(activity.filter(row => row.requestedBy && !row.hidden).map(row => [row.id, row]));
  const joined = new Map<string, WorkRow>();
  const covered = new Set<string>();
  for (const job of jobs) {
    if (!job.link || owners.get(job.link) !== job) continue;
    const related: WorkRow[] = [];
    for (const id of new Set([job.link, job.handoffId])) {
      if (!id || owners.get(id) !== job) continue;
      const row = entries.get(id);
      if (!row || row.requestedBy !== job.bot || (id !== job.link && row.kind !== "handoff" && !row.responder)) continue;
      related.push(row);
      if (!row.risk && !job.risk && (!job.result || row.result)) covered.add(row.id);
    }
    if (related.length) {
      const primary = related.find(row => row.id === job.link);
      joined.set(job.id, { ...job, state: linkedState(job, primary), related });
    }
  }
  function bind(row: ItemRow): ItemRow {
    const job = owners.get(row.id);
    if (!job || job.link !== row.id || job.result || job.bot !== row.bot.key || row.bot.private ||
      row.item.bot !== job.bot || row.item.kind !== "question" || row.hold?.conflict ||
      (!row.hold && row.item.state !== "open" && row.item.state !== "later")) return row;
    if (!job.risk && !visibleDeadline(job, row)) covered.add(job.id);
    return { ...row, job: joined.get(job.id) ?? job };
  }
  const now = review.now.map(row => row.kind === "item" ? bind(row) : row);
  const saved = review.saved.map(bind);
  const receipts = review.receipts.map(bind);
  const history = activity.map(row => joined.get(row.id) ?? row);
  const updates = history.filter(row => !covered.has(row.id)).map(row => {
    const at = row.related?.reduce((latest, entry) => covered.has(entry.id) ? Math.max(latest, entry.at) : latest, row.at);
    return at && at > row.at ? { ...row, at } : row;
  });
  return { now, saved, receipts, updates, activity: history };
}
