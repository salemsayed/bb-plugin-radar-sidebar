import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { botTasksSchema } from "./botTasks";
import { activityContract } from "./railActivity";
import { railWork } from "./railWork";
import { pulsePreview } from "../components/radar/bots";

export function registerRailActivity(bb: BbPluginApi) {
  const replies = new Map<string, { stamp: number; text: string | null }>();
  async function reply(threadId: string, stamp: number) {
    const cached = replies.get(threadId);
    if (cached?.stamp === stamp) return cached.text;
    try {
      const { output } = await bb.sdk.threads.output({ threadId });
      const text = pulsePreview(output);
      replies.set(threadId, { stamp, text });
      return text;
    } catch { return null; }
  }
  async function load() {
    const data = await bb.sdk.plugins.callRpc({ pluginId: "orchestrator-mode", method: "bot_panel_snapshot", input: { sidebar: true }, outputSchema: botTasksSchema });
    const ids = data.bots.map(bot => bot.coordinatorThreadId);
    const stamps = new Map<string, number>();
    for (let at = 0; at < ids.length; at += 200) {
      const threads = await bb.sdk.threads.list({ threadIds: ids.slice(at, at + 200), limit: 200, includeHidden: true });
      for (const thread of threads) stamps.set(thread.id, thread.latestAttentionAt);
    }
    for (const id of replies.keys()) if (!stamps.has(id)) replies.delete(id);
    const bots = await Promise.all(data.bots.map(async bot => {
      const threadId = bot.coordinatorThreadId;
      const replyAt = stamps.get(threadId) ?? null;
      return { threadId, ...railWork(bot, data.observedAt, data.canonicalLinks?.[bot.key]), replyAt, reply: replyAt ? await reply(threadId, replyAt) : null };
    }));
    return { bots };
  }
  let pending: ReturnType<typeof load> | undefined;
  bb.rpc.register(activityContract, { rail_activity: () => pending ??= load().finally(() => { pending = undefined; }) });
}
