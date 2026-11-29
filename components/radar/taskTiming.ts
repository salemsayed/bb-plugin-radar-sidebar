import { STATE_LABEL, isClosed, localizeDoneLine, type BotTaskRow } from "@/lib/botTasks";

export function waitingLine(task: Pick<BotTaskRow, "line" | "waitFor">): string {
  const owner = task.waitFor ?? "";
  const prefix = `Waiting for ${owner}: `;
  const reason = task.line.startsWith(prefix) ? task.line.slice(prefix.length).trim() : "";
  if (!reason) return task.line || (owner ? `Waiting for ${owner}` : STATE_LABEL.waiting);
  return owner && owner !== "the bot" ? `${owner}: ${reason}` : reason;
}

const DONE_DAY = /^Done (today|\d{1,2} \S+|\S+ \d{1,2})(?:\s*[·:]\s*|$)/;

export const clockFormatter = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const clearsWeekdayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
export const dayMonthFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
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
  if (task.displayState === "waiting" && task.waitFor === "the bot") return "no date";
  if (task.displayState === "waiting") {
    const line = waitingLine(task);
    return line === STATE_LABEL.waiting ? "" : line.replace(/^Waiting for /, "");
  }
  const line = localizeDoneLine(task, now) || task.needs?.question || "";
  if (line === label) return "";
  if (isClosed(task.displayState)) return line.replace(DONE_DAY, "");
  return line.replace(new RegExp(`^${label}[:·]\\s*`, "i"), "");
}
