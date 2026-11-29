import { useRosterState } from "./useBotRoster";
import type { PluginThreadActionRegistration } from "@get-bb/plugin-sdk/app";
import { BOT_TAB } from "./BotPanelTab";
import type { RosterBot } from "./bots";

export function botWorkLabel(open: number): string {
  return open ? `Bot work: ${open} open ${open === 1 ? "task" : "tasks"}` : "Bot work: nothing open";
}

export const botWorkAction: PluginThreadActionRegistration<RosterBot[]> = {
  id: "bot-work",
  title: "Bot work",
  icon: "Bot",
  group: "open",
  placement: "header",
  useData: ({ threadIds }) => {
    return (useRosterState(true).data ?? []).filter(bot => threadIds.includes(bot.current));
  },
  item: ({ thread, data, panel }) => {
    const bot = data?.find(bot => bot.current === thread.id);
    if (!bot) return null;
    return {
      label: bot.work ? botWorkLabel(bot.work.open) : "Bot work",
      icon: "Bot",
      run: () => {
        if (!panel.openTab({ tab: BOT_TAB })) {
          throw new Error("Open the bot's thread to view its work.");
        }
      },
    };
  },
};
