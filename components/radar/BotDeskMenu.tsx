import { useMemo } from "react";
import {
  experimental_THREAD_ACTION_GROUPS,
  experimental_ThreadActionsContextMenu as ThreadActionsContextMenu,
  type PluginThreadActionsInlineItem,
} from "@get-bb/plugin-sdk/app";
import type { DeskMenuProps } from "./BotsView";

/**
 * A desk's menu (Salem, thr_2gjivwx8ea seq 2358: "I'm unable to open the bot context menu at all"): bb's own
 * thread menu for the bot's coordinator, the same one its row in Threads opens (pin, rename, notifications,
 * other plugins' actions, archive, delete), with Open chat on top (a tap on the desk shows the bot's work).
 * bb opens it on right-click and on a long-press; the desk turns its own long-press into the same event.
 */
export function BotDeskMenu({ bot, children, onOpenChat, onShowWork }: DeskMenuProps) {
  const inline = useMemo<PluginThreadActionsInlineItem[]>(() => [
    { key: "radar-sidebar/bot-open-chat", group: experimental_THREAD_ACTION_GROUPS.open,
      action: { label: "Open chat", icon: "MessageSquare", run: onOpenChat } },
    { key: "radar-sidebar/all-threads", group: experimental_THREAD_ACTION_GROUPS.open,
      action: { label: "All threads", icon: "List", run: () => window.dispatchEvent(new Event("radar:show-all-threads")) } },
    ...(onShowWork ? [{ key: "radar-sidebar/bot-show-work", group: experimental_THREAD_ACTION_GROUPS.open,
      action: { label: "Show work", icon: "ListTodo", run: onShowWork } }] : []),
  ], [onOpenChat, onShowWork]);
  return <ThreadActionsContextMenu thread={{ id: bot.coordinatorThreadId }} inline={inline}>{children}</ThreadActionsContextMenu>;
}
