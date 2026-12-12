import { z } from "zod";
import type { BoardRow } from "@/components/radar/board";
import type { PluginCaller } from "./calls";

const AUTOMATIONS = "saelmbot-automations";
const BATCH = 50;

export function repairCandidates(rows: readonly BoardRow[], only?: string) {
  const candidates = new Map<string, number>();
  for (const { bot, previous } of rows) {
    if (only && bot.key !== only) continue;
    for (const thread of previous) {
      if (thread.originPluginId === AUTOMATIONS && thread.status === "idle" && thread.indicator === "queued-failed" && !thread.hasPendingInteraction) {
        candidates.set(thread.id, Math.max(thread.updatedAt, thread.latestAttentionAt, thread.experimental_statusChangedAt));
      }
    }
  }
  return [...candidates].sort(([a], [b]) => a.localeCompare(b));
}

export async function confirmedRepairs(sdk: PluginCaller, ids: string[]) {
  const resolved = new Set<string>();
  for (let i = 0; i < ids.length; i += BATCH) {
    const threadIds = ids.slice(i, i + BATCH);
    const confirmed = await sdk.plugins.callRpc({
      pluginId: AUTOMATIONS, method: "repair.resolvedNotices", input: { threadIds }, outputSchema: z.array(z.string()),
    }).catch(() => []);
    for (const id of confirmed) if (threadIds.includes(id)) resolved.add(id);
  }
  return resolved;
}
