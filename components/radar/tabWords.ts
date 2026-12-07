import type { BotTaskRow } from "@/lib/botTasks";
import { ago } from "./elapsed";
import { awaitedPerson, stageText, stageTitle, taskAsk, waitLine } from "./stage";
import { clauseCut, cutAtWord } from "./workText";

const WAIT_REASON = 64;
const AFTER_RUN = /, after the \d{1,2}:\d{2} run$/;
const BOT_WAIT = /^Waiting on the bot · /;
const REASON_LEAD = /^(?:waiting (?:for|on) [^:]{1,40}|with the bot|working|queued|checking):\s*/i;

export function capitalize(text: string): string {
  return text ? text[0]!.toUpperCase() + text.slice(1) : text;
}

function lowerFirst(text: string): string {
  return text ? text[0]!.toLowerCase() + text.slice(1) : text;
}

function shortReason(text: string): string {
  return text.length <= WAIT_REASON ? text : clauseCut(text, WAIT_REASON) || cutAtWord(text, WAIT_REASON);
}

export function taskReason(task: Pick<BotTaskRow, "line" | "title">): string {
  const text = capitalize(stageText(task.line).replace(REASON_LEAD, "").split(" · ")[0]!.trim());
  return text && text.toLowerCase() !== stageTitle(task.title).toLowerCase() ? text : "";
}

export function waitMeta(task: BotTaskRow, now: number, botName: string): string {
  if (task.displayState === "offline") return "Its machine is off";
  if (task.displayState === "ready" || /^filed\.\s*not started/i.test(task.line)) return "Not started yet";
  const line = capitalize(waitLine(task, now, botName));
  const who = awaitedPerson(task);
  const why = who && !line.includes(who) ? `Waiting on ${who}` : task.later ? "" : shortReason(taskReason(task));
  if (!why || line.toLowerCase().includes(why.toLowerCase())) return line;
  return `${why} · ${lowerFirst(line.replace(AFTER_RUN, "").replace(BOT_WAIT, ""))}`;
}

export function waitDetail(task: BotTaskRow, now: number, botName: string): string {
  const reason = taskReason(task);
  return waitMeta(task, now, botName).includes(reason) ? "" : reason;
}

export function askMeta(task: BotTaskRow, now: number): string {
  const title = stageTitle(task.title);
  const asked = task.needs?.askedAt !== undefined ? `asked ${ago(task.needs.askedAt, now)}` : "";
  const named = !taskAsk(task).toLowerCase().startsWith(title.toLowerCase());
  return named ? [title, asked].filter(Boolean).join(" · ") : capitalize(asked) || title;
}
