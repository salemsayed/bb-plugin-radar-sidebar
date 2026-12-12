import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { RosterBot } from "@/lib/bots/roster";
import type { Waits } from "@/lib/bots/waits";
import { botLook, type RowLook } from "./botLook";
import { botWorkers } from "./botScope";
import { isRunningThread } from "./time";

export interface BoardRow {
  bot: RosterBot;
  look: RowLook;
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
    const look = botLook({ group: groups.get(bot.key), tally: waits.tally.get(bot.key), private: bot.private, running, chatting, lastReply: chat?.latestAttentionAt, now });
    return { bot, look, running, previous, chat, chatting, unread: !!chat?.isUnread && activeThreadId !== bot.current };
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
