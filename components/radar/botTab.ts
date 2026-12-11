import { useBotRoster } from "./useBotRoster";
import { useBotSidebar } from "./useBotTasks";
import { topicOwner } from "./threadOwner";

export const BOT_TAB = { id: "bot", context: { kind: "thread" as const }, availability: "fixed" as const };

export function useIsBotThread({ threadId }: { threadId: string }): boolean {
  const coordinator = useBotRoster(true).some(bot => bot.current === threadId);
  const sidebar = useBotSidebar(!coordinator).data;
  return coordinator || !!sidebar && topicOwner(threadId, sidebar) !== null;
}
