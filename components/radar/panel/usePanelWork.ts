import { useMemo } from "react";
import { isClosed, type BotTasksBot, type BotTasksData } from "@/lib/botTasks";
import { applyNotNow, useNotNow } from "@/lib/notNow";
import { refreshBotTasks, useBotTasks } from "../useBotTasks";
import { useRequestOriginals } from "../useRequestOriginals";
import { hasRelayedQuote, type OriginalOf } from "../workText";

export function usePanelWork(summary: BotTasksBot, fleet: BotTasksData, sidebarReady: boolean) {
  const scoped = useBotTasks(!!summary.sidebarThreadIds, summary.key);
  const later = useNotNow();
  const full = scoped.status === "ready" && !scoped.cached && scoped.data ? applyNotNow(scoped.data, later) : null;
  const detail = full?.bots.find(bot => bot.key === summary.key && bot.coordinatorThreadId === summary.coordinatorThreadId);
  const useDetail = !!detail && !!full && (!sidebarReady || full.revision !== undefined && full.revision === fleet.revision || full.observedAt >= fleet.observedAt);
  const bot = useMemo(() => {
    if (!detail || useDetail) return detail ?? summary;
    const ids = new Set(summary.tasks.map(task => task.id));
    const history = detail.tasks.filter(task => isClosed(task.displayState) && !ids.has(task.id));
    return { ...summary, tasks: [...summary.tasks, ...history] };
  }, [detail, summary, useDetail]);
  const originals = useRequestOriginals(!!detail?.tasks.some(task => task.ask && hasRelayedQuote(task.ask.excerpt)));
  const originalOf = useMemo<OriginalOf>(() => {
    const asks = originals ?? (full ?? fleet).bots.flatMap(b => b.tasks.flatMap(t => t.ask && /^You asked/.test(t.ask.label) ? [{ threadId: t.ask.ref.threadId, seq: t.ask.ref.seq, text: t.ask.full ?? t.ask.excerpt }] : []));
    return (threadId, seq, words) => {
      const same = asks.find(o => o.threadId === threadId && o.seq === seq);
      if (same) return same.text;
      if (words.length < 16) return undefined;
      for (const ask of asks) {
        const at = ask.text.indexOf(words);
        if (at >= 0) return ask.text.slice(at);
      }
      return undefined;
    };
  }, [originals, full, fleet]);
  const detailStatus = !summary.sidebarThreadIds || detail ? undefined : scoped.status === "loading" ? "loading" : "error";
  return { bot, originalOf, detailStatus, actionsReady: !!detail || sidebarReady,
    canonicalLinks: (useDetail ? full : fleet)?.canonicalLinks?.[summary.key],
    retryDetail: () => refreshBotTasks(summary.key) };
}
