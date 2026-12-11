import { useSyncExternalStore } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { archiveTopic, listBotTopics, reopenTopic, type BotTopicView } from "@/lib/botTopics";
import { needsChanged } from "@/lib/needsClient";
import { refreshBotSidebar } from "./useBotTasks";

type Sdk = Pick<ReturnType<typeof useSdk>, "plugins">;

export type TopicAction = "archive" | "reopen";
export type TopicActionStatus = "pending" | "done" | "failed";
export interface TopicActionState { action: TopicAction; status: TopicActionStatus; at: number }
interface Snapshot { byThread: ReadonlyMap<string, TopicActionState>; revision: number }

export const TOPIC_SETTLE_MS = 20_000;

export interface TopicActionStore {
  subscribe(listener: () => void): () => void;
  read(): Snapshot;
  archive(sdk: Sdk, threadId: string): Promise<boolean>;
  reopen(sdk: Sdk, threadId: string): Promise<boolean>;
}

export function createTopicActionStore({ refresh, clock = Date.now }: { refresh: () => void; clock?: () => number }): TopicActionStore {
  let snapshot: Snapshot = { byThread: new Map(), revision: 0 };
  const listeners = new Set<() => void>();
  const set = (threadId: string, value: TopicActionState, bump = false) => {
    const byThread = new Map(snapshot.byThread);
    byThread.set(threadId, value);
    snapshot = { byThread, revision: snapshot.revision + (bump ? 1 : 0) };
    for (const listener of [...listeners]) listener();
  };
  const run = async (action: TopicAction, threadId: string, call: () => Promise<unknown>) => {
    if (snapshot.byThread.get(threadId)?.status === "pending") return false;
    set(threadId, { action, status: "pending", at: clock() });
    try {
      await call();
    } catch {
      set(threadId, { action, status: "failed", at: clock() });
      return false;
    }
    set(threadId, { action, status: "done", at: clock() }, true);
    refresh();
    return true;
  };
  return {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    read: () => snapshot,
    archive: (sdk, threadId) => run("archive", threadId, () => archiveTopic(sdk, threadId)),
    reopen: (sdk, threadId) => run("reopen", threadId, () => reopenTopic(sdk, threadId)),
  };
}

export function hideSettled(topics: readonly BotTopicView[], byThread: ReadonlyMap<string, TopicActionState>, now: number): BotTopicView[] {
  return topics.filter(topic => {
    const local = byThread.get(topic.threadId);
    return !(local?.action === "archive" && local.status === "done" && now - local.at < TOPIC_SETTLE_MS);
  });
}

export function recentlyReopened(local: TopicActionState | null | undefined, now: number): boolean {
  return local?.action === "reopen" && local.status === "done" && now - local.at < TOPIC_SETTLE_MS;
}

const store = createTopicActionStore({ refresh: () => { void refreshBotSidebar(); needsChanged(); } });

export interface TopicActions {
  revision: number;
  status(threadId: string): TopicActionState | null;
  visible(topics: readonly BotTopicView[] | undefined): BotTopicView[];
  archive(threadId: string): Promise<boolean>;
  reopen(threadId: string): Promise<boolean>;
  history(botKey: string): Promise<BotTopicView[]>;
}

export function useTopicActions(): TopicActions {
  const sdk = useSdk();
  const snapshot = useSyncExternalStore(store.subscribe, store.read, store.read);
  return {
    revision: snapshot.revision,
    status: threadId => snapshot.byThread.get(threadId) ?? null,
    visible: topics => hideSettled(topics ?? [], snapshot.byThread, Date.now()),
    archive: threadId => store.archive(sdk, threadId),
    reopen: threadId => store.reopen(sdk, threadId),
    history: botKey => listBotTopics(sdk, botKey, true),
  };
}
