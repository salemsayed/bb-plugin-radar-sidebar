import { z } from "zod";
import type { useSdk } from "@get-bb/plugin-sdk/app";
import type { BotTopicKind, BotTopicState, BotTopicView } from "./tasks-v2-types";

export type { BotTopicKind, BotTopicState, BotTopicView };

export const TOPICS_PLUGIN = "orchestrator-mode";
export const TOPIC_KINDS = ["task", "desk", "alert", "repair"] as const satisfies readonly BotTopicKind[];
export const TOPIC_STATES = ["active", "needs_you", "waiting", "done", "archived"] as const satisfies readonly BotTopicState[];
const HISTORY_LIMIT = 50;

type Sdk = Pick<ReturnType<typeof useSdk>, "plugins">;

const optionalText = z.string().nullable().optional().catch(null);
const optionalNumber = z.number().nullable().optional().catch(null);

export const topicSchema = z.object({
  threadId: z.string().min(1),
  botKey: z.string().catch(""),
  kind: z.enum(TOPIC_KINDS).catch("task"),
  title: z.string().catch(""),
  state: z.enum(TOPIC_STATES).catch("active"),
  statusLine: z.string().catch(""),
  waitReason: optionalText,
  wakeAt: optionalNumber,
  originThreadId: optionalText,
  originSeq: optionalNumber,
  deskId: optionalText,
  automationId: optionalText,
  createdAt: z.number().catch(0),
  updatedAt: z.number().catch(0),
  archivedAt: optionalNumber,
});

export const topicsSchema = z.array(z.unknown()).catch([]).default([]).transform(rows => rows.flatMap(row => {
  const parsed = topicSchema.safeParse(row);
  return parsed.success ? [parsed.data] : [];
}));

export const topicListSchema = z.preprocess(
  value => Array.isArray(value) ? value : value && typeof value === "object" ? (value as { topics?: unknown }).topics : undefined,
  topicsSchema,
);

const STATE_RANK: Record<BotTopicState, number> = { needs_you: 0, active: 1, waiting: 2, done: 3, archived: 4 };

export function sortTopics(topics: readonly BotTopicView[]): BotTopicView[] {
  return [...topics].sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || b.updatedAt - a.updatedAt);
}

export function openTopics(topics: readonly BotTopicView[]): BotTopicView[] {
  return sortTopics(topics.filter(topic => topic.state !== "archived"));
}

export const WAKE_AHEAD_MS = 6 * 60 * 60_000;

export function asleep(topic: Pick<BotTopicView, "state" | "wakeAt">, now: number): boolean {
  return topic.state === "waiting" && topic.wakeAt != null && topic.wakeAt - now > WAKE_AHEAD_MS;
}

export function sidebarTopics(topics: readonly BotTopicView[], now: number, currentThreadId: string | null = null): BotTopicView[] {
  return openTopics(topics).filter(topic => !asleep(topic, now) || topic.threadId === currentThreadId);
}

export function archivedTopics(topics: readonly BotTopicView[]): BotTopicView[] {
  return topics.filter(topic => topic.state === "archived" || topic.archivedAt != null)
    .sort((a, b) => (b.archivedAt ?? b.updatedAt) - (a.archivedAt ?? a.updatedAt));
}

export function pastTopics(history: readonly BotTopicView[], live: readonly BotTopicView[], reopened: (topic: BotTopicView) => boolean = () => false): BotTopicView[] {
  const open = new Set(openTopics(live).map(topic => topic.threadId));
  return history.filter(topic => !open.has(topic.threadId) && !reopened(topic));
}

export function workerTopics(topics: readonly BotTopicView[] | undefined): BotTopicView[] {
  return openTopics((topics ?? []).filter(topic => topic.kind !== "desk"));
}

export function hasTopics(bot: { topicsEnabled?: boolean; topics?: readonly BotTopicView[]; archivedTopicsCount?: number }): boolean {
  return !!bot.topicsEnabled || !!bot.topics?.length || (bot.archivedTopicsCount ?? 0) > 0;
}

export function withoutListedDesks(topics: readonly BotTopicView[], desks: readonly { id: string; threadId: string | null }[]): BotTopicView[] {
  const ids = new Set(desks.map(desk => desk.id));
  const threads = new Set(desks.flatMap(desk => desk.threadId ? [desk.threadId] : []));
  return topics.filter(topic => topic.kind !== "desk" || !(topic.deskId && ids.has(topic.deskId)) && !threads.has(topic.threadId));
}

export function canArchive(topic: Pick<BotTopicView, "state">): boolean {
  return topic.state === "done" || topic.state === "waiting";
}

export function openTopic(topic: Pick<BotTopicView, "kind" | "threadId">, to: { thread: (id: string) => void; desk: (id: string) => void }): void {
  if (topic.kind === "desk") to.desk(topic.threadId);
  else to.thread(topic.threadId);
}

export type TopicTone = "ask" | "busy" | "wait" | "desk" | "alert" | "good" | "quiet";

export function topicTone(topic: Pick<BotTopicView, "kind" | "state">): TopicTone {
  if (topic.state === "needs_you") return "ask";
  if (topic.state === "done") return "good";
  if (topic.state === "archived") return "quiet";
  if (topic.kind === "desk") return "desk";
  if (topic.kind === "alert") return "alert";
  return topic.state === "waiting" ? "wait" : "busy";
}

const TONE_LABEL: Record<TopicTone, string> = { ask: "Needs you", busy: "Active", wait: "Waiting", desk: "Desk", alert: "Alert", good: "Done", quiet: "Archived" };

export function topicLabel(topic: Pick<BotTopicView, "kind" | "state">): string {
  return TONE_LABEL[topicTone(topic)];
}

export function topicLine(topic: Pick<BotTopicView, "statusLine" | "waitReason">): string {
  return (topic.statusLine || topic.waitReason || "").replace(/\s+/g, " ").trim();
}

export function archiveTopic(sdk: Sdk, threadId: string): Promise<unknown> {
  return sdk.plugins.callRpc({ pluginId: TOPICS_PLUGIN, method: "topic_archive", input: { threadId }, outputSchema: z.unknown() });
}

export function reopenTopic(sdk: Sdk, threadId: string): Promise<unknown> {
  return sdk.plugins.callRpc({ pluginId: TOPICS_PLUGIN, method: "topic_reopen", input: { threadId }, outputSchema: z.unknown() });
}

export function listBotTopics(sdk: Sdk, botKey: string, archived: boolean): Promise<BotTopicView[]> {
  return sdk.plugins.callRpc({ pluginId: TOPICS_PLUGIN, method: "topic_list", input: { bot: botKey, ...(archived ? { state: "archived" } : {}), limit: HISTORY_LIMIT }, outputSchema: topicListSchema });
}
