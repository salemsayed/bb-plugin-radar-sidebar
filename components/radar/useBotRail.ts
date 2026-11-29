import { useSyncExternalStore } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import { activityContract } from "@/lib/railActivity";
import { questionSchema } from "@/lib/questionRecords";
import { NEEDS_CHANGED } from "@/lib/needsClient";
import { createSharedRead } from "@/lib/sharedRead";
import { isPluginAbsentError, refreshRoster, useRosterState } from "./useBotRoster";

const response = z.object({ questions: z.array(questionSchema) });
const saved = response.extend({ observedAt: z.number() });
const cacheKey = "radar.railQuestions.v1";
let sdk: ReturnType<typeof useSdk>;
const asks = createSharedRead<z.infer<typeof saved>>({
  load: async () => {
    const data = await sdk.plugins.callRpc({ pluginId: "orchestrator-mode", method: "bot_questions", input: {}, outputSchema: response });
    return { ...data, observedAt: Date.now() };
  },
  readCache: () => {
    try { return saved.parse(JSON.parse(localStorage.getItem(cacheKey) ?? "null")); } catch { return null; }
  },
  writeCache: data => {
    try {
      if (data) localStorage.setItem(cacheKey, JSON.stringify(data));
      else localStorage.removeItem(cacheKey);
    } catch {}
  },
  key: data => JSON.stringify(data.questions),
  absent: isPluginAbsentError,
  events: ["focus", NEEDS_CHANGED],
  refreshMs: 60_000,
});
const activity = createSharedRead({
  load: () => sdk.plugins.callRpc({ pluginId: "radar-sidebar", method: "rail_activity", input: null, outputSchema: activityContract.rail_activity.output }),
  readCache: () => null,
  writeCache: () => {},
  absent: isPluginAbsentError,
  events: ["focus", NEEDS_CHANGED],
  refreshMs: 30_000,
  keepAliveMs: 2_000,
});
const idle = { data: null, status: "loading" as const, cached: false };
const idleState = () => idle;
const idleSubscribe = () => () => {};

export function useBotRail(enabled: boolean) {
  sdk = useSdk();
  const roster = useRosterState(enabled);
  const questions = useSyncExternalStore(enabled ? asks.subscribe : idleSubscribe, enabled ? asks.get : idleState);
  const showActivity = enabled && !!roster.data?.length;
  const summaries = useSyncExternalStore(showActivity ? activity.subscribe : idleSubscribe, showActivity ? activity.get : idleState);
  return { roster, questions, summaries };
}

export const refreshBotRail = () => Promise.all([refreshRoster(), asks.refresh(), activity.refresh()]);
export type BotRailState = ReturnType<typeof useBotRail>;
