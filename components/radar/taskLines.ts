import {
  STATE_LABEL,
  isClosed,
  isSameLocalDay,
  localizeDoneLine,
  type BotTaskRow,
} from "@/lib/botTasks";

// 24-hour, like the waiting rows' "tonight 20:30" (a finished row read "5:54 PM" next to them).
const timeFormatter = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dateTimeFormatter = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** A copy from an earlier day says which day, so yesterday's tasks never read as current. */
export function asOf(observedAt: number, now: number): string {
  return (isSameLocalDay(observedAt, now) ? timeFormatter : dateTimeFormatter).format(new Date(observedAt));
}

/**
 * A waiting row's second line says what it waits for, not only whom: the core
 * writes "Waiting for the bot: <reason> · wakes 09:00", and the hollow ring
 * already says "waiting", so the row keeps the reason and drops the preamble.
 * A wait on a person keeps the name in front of the reason.
 */
export function waitingLine(task: Pick<BotTaskRow, "line" | "waitFor">): string {
  const owner = task.waitFor ?? "";
  const prefix = `Waiting for ${owner}: `;
  const reason = task.line.startsWith(prefix) ? task.line.slice(prefix.length).trim() : "";
  if (!reason) return task.line || (owner ? `Waiting for ${owner}` : STATE_LABEL.waiting);
  return owner && owner !== "the bot" ? `${owner}: ${reason}` : reason;
}

/**
 * What the row shows after its coloured state word: the wait's owner or
 * reason, the question, the progress line. A line that opens with the state
 * itself ("Queued: no capacity") loses that preamble; the word already shows.
 */
const DONE_DAY = /^Done (today|\d{1,2} \S+|\S+ \d{1,2})(?:\s*[·:]\s*|$)/;

export const clockFormatter = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const clearsWeekdayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
export const dayMonthFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
/**
 * When a waiting row clears, in the device's own day (Salem, 2026-10-29: "Show when it clears instead of the reason"):
 * "tonight 20:30", "tomorrow 07:00", "Sat 1 Nov" after the Waiting word, short enough for a phone row (the time was cut off
 * with "checks" in front); a passed date reads as overdue. The reason itself is in the row's details.
 */
export function clearsLine(at: number, now: number): string {
  const day = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const days = Math.round((day(at) - day(now)) / 86_400_000), time = clockFormatter.format(new Date(at));
  if (at < now) return days === 0 ? `overdue since ${time}` : `overdue since ${dayMonthFormatter.format(new Date(at))}`;
  if (days === 0) return `${new Date(at).getHours() >= 17 ? "tonight" : "today"} ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  if (days < 7) return `${clearsWeekdayFormatter.format(new Date(at))} ${time}`;
  return dayMonthFormatter.format(new Date(at));
}

export function rowDetail(task: BotTaskRow, now: number): string {
  const label = STATE_LABEL[task.displayState];
  if (task.displayState === "waiting" && task.wakeAt !== undefined) return clearsLine(task.wakeAt, now);
  // A wait on the bot itself with no date: said plainly, not hidden behind a nudge time (Salem, 2026-10-29: one reminder
  // system). A wait on someone else keeps naming them; it has no date of its own.
  if (task.displayState === "waiting" && task.waitFor === "the bot") return "no date";
  if (task.displayState === "waiting") {
    const line = waitingLine(task);
    return line === STATE_LABEL.waiting ? "" : line.replace(/^Waiting for /, "");
  }
  const line = localizeDoneLine(task, now) || task.needs?.question || "";
  if (line === label) return "";
  // A closed row's "Done today" or "Done 28 Oct" preamble is the state word and the age column over again.
  if (isClosed(task.displayState)) return line.replace(DONE_DAY, "");
  return line.replace(new RegExp(`^${label}[:·]\\s*`, "i"), "");
}
