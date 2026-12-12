import type { ParkedReview } from "./shapes";
import type { ItemRow } from "./waits";

export function withReviews(rows: ItemRow[], reviews?: ParkedReview[]) {
  if (!reviews?.length) return rows;
  const byId = new Map<string, ParkedReview | null>();
  for (const record of reviews) byId.set(record.id, byId.has(record.id) ? null : record);
  return rows.map(row => {
    const { item, bot } = row;
    const review = byId.get(item.id);
    if (!review || row.hold || bot.private || row.id !== item.id || item.bot !== bot.key || item.bot !== review.bot ||
        item.state !== "later" || item.kind !== "question" || item.laterUntil !== null || item.waitsOn !== "salem" ||
        review.openedAt !== item.openedAt || review.at <= item.openedAt) return row;
    if (row.job && (review.kind === "done" || review.kind === "decision")) return row;
    return { ...row, review };
  });
}

export function groupParked(rows: ItemRow[]) {
  if (!rows.some(row => row.review || row.job && row.item.laterUntil === null)) return null;
  const scheduled: ItemRow[] = [];
  const focus: ItemRow[] = [];
  const other: ItemRow[] = [];
  const covered: ItemRow[] = [];
  for (const row of rows) {
    if (row.item.laterUntil !== null) scheduled.push(row);
    else if (row.review?.kind === "focus" || row.job) focus.push(row);
    else if (row.review?.kind === "decision" || row.review?.kind === "done") covered.push(row);
    else other.push(row);
  }
  const recent = (a: ItemRow, b: ItemRow) => (b.review?.at ?? 0) - (a.review?.at ?? 0);
  focus.sort((a, b) => Number(!!b.job) - Number(!!a.job) || recent(a, b));
  other.sort(recent);
  covered.sort(recent);
  const updated = other.filter(row => row.review?.kind === "update").length;
  const groups = [
    { key: "scheduled", title: "Scheduled", rows: scheduled, folded: false },
    { key: "focus", title: "Worth a look", rows: focus, folded: false },
    { key: "other", title: focus.length ? "Other parked" : "Parked", rows: other, folded: !!focus.length, updated },
    { key: "covered", title: "Decided or done", rows: covered, folded: true },
  ].filter(group => group.rows.length);
  return { groups, focus: focus.length };
}

export type ParkedGroup = NonNullable<ReturnType<typeof groupParked>>["groups"][number];
