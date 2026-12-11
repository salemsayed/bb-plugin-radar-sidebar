import { useBotRoster } from "@/lib/bots/live";

export const BOT_TAB = { id: "bot", context: { kind: "thread" as const }, availability: "fixed" as const };

export function useIsBotThread({ threadId }: { threadId: string }): boolean {
  return useBotRoster(true).some(bot => bot.current === threadId);
}
