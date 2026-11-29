import { useMemo } from "react";
import type { BotTasksBot } from "@/lib/botTasks";
import { applyNotNow, useNotNow } from "@/lib/notNow";
import { refreshBotTasks, useBotTasks } from "../useBotTasks";
import { useBotWorkers } from "../useDispatchWorkers";
import { originalLookup } from "../useRequestOriginals";
import type { RosterBot } from "../bots";

export function usePanelWork(identity: RosterBot) {
  const scoped = useBotTasks(true, identity.key);
  const later = useNotNow();
  const full = scoped.data && applyNotNow(scoped.data, later);
  const detail = full?.bots.find(bot => bot.key === identity.key && bot.coordinatorThreadId === identity.current);
  const shell = useMemo<BotTasksBot>(() => ({
    key: identity.key, name: identity.name, coordinatorThreadId: identity.current, order: 0,
    tasksV2: true, tasks: [], desks: [], unlinked: [], summary: {},
  }), [identity]);
  const one = useMemo(() => ({ bots: detail ? [detail] : [], observedAt: full?.observedAt ?? 0, questions: [], notFiled: [] }), [detail, full?.observedAt]);
  const snapshot = useBotWorkers(one, !!detail);
  const originalOf = useMemo(() => originalLookup(detail?.tasks.flatMap(task => {
    const ask = task.ask;
    return ask && /^You asked/.test(ask.label) ? [{ threadId: ask.ref.threadId, seq: ask.ref.seq, text: ask.full ?? ask.excerpt }] : [];
  }) ?? []), [detail]);
  const detailStatus = scoped.status === "error" || scoped.status === "missing" ? "error" : !detail ? scoped.status === "loading" ? "loading" : "error" : undefined;
  return { bot: detail ?? shell, snapshot, originalOf, detailStatus, actionsReady: !!detail && scoped.status === "ready",
    canonicalLinks: full?.canonicalLinks?.[identity.key], retryDetail: () => refreshBotTasks(identity.key) };
}
