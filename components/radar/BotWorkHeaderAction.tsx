import type { PluginThreadActionRegistration } from "@get-bb/plugin-sdk/app";
import { useBotRoster } from "@/lib/bots/live";
import type { RosterBot } from "@/lib/bots/roster";
import { BOT_TAB } from "./botTab";

export function botWorkLabel(asks: number): string {
  return asks ? `Bot work: ${asks} for you` : "Bot work";
}

export const botWorkAction: PluginThreadActionRegistration<readonly RosterBot[]> = {
  id: "bot-work",
  title: "Bot work",
  icon: "Bot",
  group: "open",
  placement: "header",
  useData: ({ threadIds }) => useBotRoster(true).filter(bot => threadIds.includes(bot.current)),
  item: ({ thread, data, panel }) => {
    const bot = data?.find(entry => entry.current === thread.id);
    if (!bot) return null;
    return {
      label: botWorkLabel(bot.actionableNeeds),
      icon: "Bot",
      run: () => {
        if (!panel.openTab({ tab: BOT_TAB })) {
          throw new Error("Open the bot's thread to view its work.");
        }
      },
    };
  },
};
