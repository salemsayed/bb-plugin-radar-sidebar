import type { BotTaskRow } from "@/lib/botTasks";
import { ago } from "../elapsed";

const WHO: Record<NonNullable<BotTaskRow["movedBy"]>, string> = { salem: "you", worker: "its worker", bot: "the bot" };

export function lastChange(task: Pick<BotTaskRow, "movedBy" | "movedAgoMs" | "observedAt">, now: number): string | null {
  if (!task.movedBy || task.movedAgoMs === undefined) return null;
  return `${WHO[task.movedBy]}, ${ago((task.observedAt ?? now) - task.movedAgoMs, now)}`;
}

export type ResultLink = { kind: "url"; url: string } | { kind: "thread"; threadId: string };

export function resultLink(task: Pick<BotTaskRow, "result">): ResultLink | null {
  const ref = task.result?.ref;
  if (!ref) return null;
  if (/^https:\/\//.test(ref)) return { kind: "url", url: ref };
  const thread = /^@thread:(thr_[A-Za-z0-9_-]+)$/.exec(ref)?.[1];
  return thread ? { kind: "thread", threadId: thread } : null;
}
