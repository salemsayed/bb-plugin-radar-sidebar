import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { RosterBot } from "@/lib/bots/roster";
import type { Waits } from "@/lib/bots/waits";
import { botLook, kindsOf, type RowLook } from "./botLook";
import { botWorkers } from "./botScope";
import type { StagePose } from "./StageFace";
import { isHeldThread, isRunningThread } from "./time";

export const ASLEEP_AFTER_MS = 24 * 60 * 60 * 1000;
export const DONE_FOR_MS = 10 * 60 * 1000;

/** The face follows BB Bots' table: failure, question, work, desk, waiting, done, idle and sleep after a quiet day. */
export function facePose({ look, chat, previous, desksOnly, now }: {
  look: RowLook;
  chat?: PluginSidebarThread;
  previous: readonly Pick<PluginSidebarThread, "status" | "queuedWork" | "updatedAt">[];
  desksOnly: boolean;
  now: number;
}): StagePose {
  if (chat && (chat.status === "error" || chat.queuedWork === "failed")) return "blocked";
  const busy = look.helpers > 0 || look.kind === "live";
  if (look.pose === "asking" && !desksOnly) return "asking";
  if (busy) return "working";
  if (look.pose === "asking") return "desk";
  if (look.pose === "waiting" || (chat && isHeldThread(chat))) return "waiting";
  if (look.pose === "done") return "done";
  const finished = previous.some(thread => thread.status === "idle" && thread.queuedWork !== "failed" && now - thread.updatedAt >= 0 && now - thread.updatedAt < DONE_FOR_MS);
  if (finished) return "done";
  const quiet = chat?.latestAttentionAt ?? 0;
  return quiet > 0 && now - quiet > ASLEEP_AFTER_MS ? "asleep" : "idle";
}

export interface BoardRow {
  bot: RosterBot;
  look: RowLook;
  face: StagePose;
  running: PluginSidebarThread[];
  previous: PluginSidebarThread[];
  chat?: PluginSidebarThread;
  chatting: boolean;
  unread: boolean;
}

export function boardRows({ roster, waits, threads, now, activeThreadId }: {
  roster: readonly RosterBot[]; waits: Waits; threads: readonly PluginSidebarThread[]; now: number; activeThreadId: string | null;
}): BoardRow[] {
  const byId = new Map(threads.map(thread => [thread.id, thread]));
  const groups = new Map(waits.groups.map(group => [group.bot.key, group]));
  return roster.map(bot => {
    const chat = byId.get(bot.current);
    const running: PluginSidebarThread[] = [];
    const previous: PluginSidebarThread[] = [];
    for (const thread of botWorkers(threads, bot)) {
      if (isRunningThread(thread)) running.push(thread);
      else previous.push(thread);
    }
    const chatting = !!chat && isRunningThread(chat);
    const group = groups.get(bot.key);
    const look = botLook({ group, tally: waits.tally.get(bot.key), private: bot.private, running, chatting, lastReply: chat?.latestAttentionAt, now });
    const asks = group ? kindsOf(group).filter(kind => kind !== "closed") : [];
    const face = facePose({ look, chat, previous, desksOnly: asks.length > 0 && asks.every(kind => kind === "desk"), now });
    return { bot, look, face, running, previous, chat, chatting, unread: !!chat?.isUnread && activeThreadId !== bot.current };
  });
}

export function ownerOf(threadId: string, roster: readonly RosterBot[], threads: ReadonlyMap<string, Pick<PluginSidebarThread, "lifecycleOwnerThreadId" | "parentThreadId">>): string | null {
  const direct = (id: string) => roster.find(bot => bot.current === id || bot.deskThreadIds.includes(id))?.key;
  let id: string | null | undefined = threadId;
  for (let hop = 0; id && hop < 4; hop++) {
    const key = direct(id);
    if (key) return key;
    const thread = threads.get(id);
    id = thread?.lifecycleOwnerThreadId ?? thread?.parentThreadId;
  }
  return null;
}
