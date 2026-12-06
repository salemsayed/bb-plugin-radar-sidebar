import { useMemo } from "react";
import { isClosed, type BotTasksBot, type BotTasksData } from "@/lib/botTasks";
import { applyNotNow, useNotNow } from "@/lib/notNow";
import { applyUpdatesSeen, useUpdatesSeen } from "@/lib/updatesSeen";
import { refreshBotTasks, useSidebarPanelDetails } from "../useBotTasks";
import { originalLookup } from "../useRequestOriginals";

export function usePanelWork(summary: BotTasksBot, fleet: BotTasksData, sidebarReady: boolean) {
  const scoped = useSidebarPanelDetails(!!summary.sidebarThreadIds, summary.key);
  const later = useNotNow();
  const fresh = scoped.status === "ready" && !scoped.cached ? scoped.data : null;
  const seen = useUpdatesSeen(fresh);
  const full = fresh ? applyUpdatesSeen(applyNotNow(fresh, later), seen) : null;
  const detail = full?.bots.find(bot => bot.key === summary.key && bot.coordinatorThreadId === summary.coordinatorThreadId);
  const useDetail = !!detail && !!full && (!sidebarReady || full.revision !== undefined && full.revision === fleet.revision || full.observedAt >= fleet.observedAt);
  const bot = useMemo(() => {
    if (!detail || useDetail) return detail ?? summary;
    const ids = new Set(summary.tasks.map(task => task.id));
    const history = detail.tasks.filter(task => isClosed(task.displayState) && !ids.has(task.id));
    return { ...summary, tasks: [...summary.tasks, ...history] };
  }, [detail, summary, useDetail]);
  const originalOf = useMemo(() => originalLookup((full ?? fleet).bots.flatMap(bot => bot.tasks.flatMap(task => {
    const ask = task.ask;
    return ask && /^You asked/.test(ask.label) ? [{ threadId: ask.ref.threadId, seq: ask.ref.seq, text: ask.full ?? ask.excerpt }] : [];
  }))), [full, fleet]);
  const detailStatus = !summary.sidebarThreadIds || detail ? undefined : scoped.status === "loading" ? "loading" : "error";
  return { bot, originalOf, detailStatus, actionsReady: !!detail || sidebarReady,
    canonicalLinks: (useDetail ? full : fleet)?.canonicalLinks?.[summary.key],
    retryDetail: () => refreshBotTasks(summary.key) };
}
