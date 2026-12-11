import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSdk, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { botsCalls, desksCalls, type PluginCaller } from "./calls";
import { createFeed } from "./feed";
import { placeWithin, type FindPlace } from "./place";
import { browserHost, createPoller } from "./poller";
import { rosterOf, type RosterBot } from "./roster";
import { overviewSource, queueSource } from "./sources";
import type { DirectoryBot } from "./shapes";
import { buildWaits, type WaitThread, type Waits } from "./waits";
import { createWrites } from "./writes";

let sdk: PluginCaller | null = null;

const caller: PluginCaller = {
  plugins: {
    callRpc(args) {
      if (!sdk) return Promise.reject(new Error("Radar has not mounted yet"));
      return sdk.plugins.callRpc(args);
    },
  },
};

const bots = botsCalls(caller);
const desks = desksCalls(caller);

export const botsFeed = createFeed(overviewSource(bots, Date.now));
export const desksFeed = createFeed(queueSource(desks, Date.now));

let directory: DirectoryBot[] | null = null;
let directoryKeys: string | null = null;
let directoryLoading = false;
const directoryListeners = new Set<() => void>();

function syncDirectory(): void {
  const keys = botsFeed.get().data?.bots.map(bot => bot.key).sort().join(" ") ?? null;
  if (directoryLoading || keys === null || keys === directoryKeys) return;
  directoryLoading = true;
  bots.directory().then(list => {
    directory = list;
    directoryKeys = keys;
    for (const listener of [...directoryListeners]) listener();
  }, () => undefined).finally(() => { directoryLoading = false; });
}

const poller = createPoller(browserHost(), () => {
  void botsFeed.check().then(syncDirectory);
  void desksFeed.check();
});

export const writes = createWrites({
  write: bots.write,
  written: () => poller.now(),
  now: Date.now,
  later: (ms, run) => { setTimeout(run, ms); },
});

const place = placeWithin(bots.place, ms => new Promise(resolve => { setTimeout(resolve, ms); }));

const subscribeDirectory = (listener: () => void) => {
  directoryListeners.add(listener);
  return () => { directoryListeners.delete(listener); };
};
const readDirectory = () => directory;
const idle = () => () => {};

export function useBotsLive(enabled = true) {
  sdk = useSdk();
  useEffect(() => (enabled ? poller.hold() : undefined), [enabled]);
  const overview = useSyncExternalStore(enabled ? botsFeed.subscribe : idle, botsFeed.get);
  const queue = useSyncExternalStore(enabled ? desksFeed.subscribe : idle, desksFeed.get);
  const writing = useSyncExternalStore(enabled ? writes.subscribe : idle, writes.get);
  return { overview, queue, writing };
}

export function useBotRoster(enabled = true): RosterBot[] {
  const { overview, queue } = useBotsLive(enabled);
  const listed = useSyncExternalStore(enabled ? subscribeDirectory : idle, readDirectory);
  return useMemo(() => (enabled ? rosterOf(listed, overview.data, queue.data) : []), [enabled, listed, overview.data, queue.data]);
}

export function waitingThreads(threads: readonly PluginSidebarThread[]): WaitThread[] {
  return threads
    .filter(thread => !thread.isArchived && (thread.hasPendingInteraction || thread.indicator === "waiting-for-input"))
    .map(thread => ({ id: thread.id, title: thread.displayTitle, at: thread.experimental_statusChangedAt || thread.latestAttentionAt }));
}

export interface LiveWaits {
  waits: Waits;
  ready: boolean;
  stale: { since: number | null } | null;
  writing: ReturnType<typeof writes.get>;
  run: typeof writes.run;
  place: FindPlace;
}

const NO_THREADS: readonly WaitThread[] = [];

export function useWaits({ enabled = true, threads = NO_THREADS, bot = null, now }: { enabled?: boolean; threads?: readonly WaitThread[]; bot?: string | null; now: number }): LiveWaits {
  const { overview, queue, writing } = useBotsLive(enabled);
  const waits = useMemo(
    () => buildWaits({ overview: overview.data, queue: queue.data, threads, holds: writing.holds, now, bot }),
    [overview.data, queue.data, threads, writing.holds, now, bot],
  );
  const staleFeed = overview.stale ? overview : queue.stale ? queue : null;
  return {
    waits,
    ready: overview.status !== "loading",
    stale: staleFeed ? { since: staleFeed.okAt } : null,
    writing,
    run: writes.run,
    place,
  };
}
