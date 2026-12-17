import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { headline, type BotTally, type WaitGroup } from "@/lib/bots/waits";
import { plural } from "@/lib/bots/words";
import type { StagePose } from "./StageFace";
import { shortAgo } from "./time";

export type StageTone = "ask" | "busy" | "quiet";
export type RowKind = "ask" | "live" | "calm";
export type RowBadge = "ask" | "wait" | null;

export interface RowLook {
  pose: StagePose;
  line: string;
  alts?: string[];
  whole?: string;
  exact?: boolean;
  bare?: string;
  ask?: string;
  extra: string;
  tone: StageTone;
  kind: RowKind;
  badge: RowBadge;
  time: string;
  timeTitle?: string;
  helpers: number;
}

export interface BotLookInput {
  group: WaitGroup | undefined;
  tally: BotTally | undefined;
  private: boolean;
  running: readonly PluginSidebarThread[];
  chatting: boolean;
  lastReply?: number;
  now: number;
}

export const CLOCK_STEP_MS = 10_000;

export function clockNow(): number {
  return Math.floor(Date.now() / CLOCK_STEP_MS) * CLOCK_STEP_MS;
}

export const ROW_LINE = 40;

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function rowFit(lead: string, title: string, tail = "", max = ROW_LINE): string {
  const whole = `${lead}${title}${tail}`;
  if (whole.length <= max) return whole;
  const room = max - lead.length - tail.length;
  return `${lead}${cutAtWord(title, Math.max(12, room))}${tail}`;
}

function fitted(lead: string, title: string, tail = ""): Pick<RowLook, "line" | "whole"> {
  return { line: rowFit(lead, title, tail), whole: `${lead}${title}${tail}` };
}

type Kind = "question" | "alert" | "desk" | "closed";

const NOUN: Record<Exclude<Kind, "closed">, [string, string]> = {
  question: ["question", "questions"],
  alert: ["alert", "alerts"],
  desk: ["desk", "desks"],
};

export function kindsOf(group: WaitGroup): Kind[] {
  return group.rows.flatMap((row): Kind[] => {
    if (row.kind === "desk") return ["desk"];
    if (row.hold) return [];
    if (row.item.state === "withdrawn") return ["closed"];
    return row.item.kind === "alert" ? ["alert"] : row.item.kind === "question" ? ["question"] : [];
  });
}

export function askLine(kinds: readonly Exclude<Kind, "closed">[]): string {
  const first = kinds[0];
  if (!first) return "";
  const same = kinds.every(kind => kind === first);
  const [one, many] = same ? NOUN[first] : ["thing", "things"];
  return `${plural(kinds.length, one, many)} for you`;
}

function firstAsk(group: WaitGroup, hidden: boolean): string | undefined {
  const row = group.rows.find(entry => entry.kind === "desk" || !entry.hold && entry.item.state !== "withdrawn");
  if (!row) return undefined;
  if (row.kind === "desk") return row.desk.title;
  return hidden ? "Private" : headline(row.item, 200);
}

const replyClock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function replyTime(at: number | undefined, now: number): Pick<RowLook, "time" | "timeTitle"> {
  if (at === undefined || at <= 0) return { time: "" };
  const age = shortAgo(at, now);
  return { time: age === "now" ? "<1m" : age, timeTitle: `Last reply ${replyClock.format(new Date(at))}` };
}

export function botLook(input: BotLookInput): RowLook {
  const { group, tally, running, chatting, now } = input;
  const when = replyTime(input.lastReply, now);
  const helpers = running.length;
  const kinds = group ? kindsOf(group) : [];
  const asks = kinds.filter(kind => kind !== "closed");
  const closed = kinds.length - asks.length;
  const owes = tally?.owes ?? 0;
  if (asks.length) {
    const ask = group ? firstAsk(group, input.private) : undefined;
    return { pose: "asking", line: askLine(asks), ...(ask ? { ask } : {}), extra: "", tone: "ask", kind: "ask", badge: "ask", ...when, helpers };
  }
  if (helpers) {
    const title = input.private ? "Private worker" : running[0]!.displayTitle;
    return { pose: "working", ...fitted("Working: ", title), bare: "Working", extra: plural(helpers, "worker running", "workers running"), tone: "busy", kind: "live", badge: null, ...when, helpers };
  }
  if (chatting) return { pose: "working", line: "Chatting with you", extra: "", tone: "busy", kind: "live", badge: null, ...when, helpers };
  if (closed) return { pose: "done", line: `${plural(closed, "item", "items")} closed by the bot`, extra: "", tone: "quiet", kind: "calm", badge: "wait", ...when, helpers };
  if (owes) return { pose: "waiting", line: `${plural(owes, "handoff", "handoffs")} from other bots`, extra: "", tone: "quiet", kind: "calm", badge: "wait", ...when, helpers };
  const later = tally?.later ?? 0;
  if (later) return { pose: "idle", line: `${plural(later, "item", "items")} for later`, extra: "", tone: "quiet", kind: "calm", badge: null, ...when, helpers };
  return { pose: "idle", line: "Idle, nothing waiting", extra: "", tone: "quiet", kind: "calm", badge: null, ...when, helpers };
}
