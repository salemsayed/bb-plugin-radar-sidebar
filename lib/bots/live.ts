import { useEffect, useState, useMemo, useSyncExternalStore } from "react";
import { workBoard, type WorkBoard } from "./work";
import { useSdk, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { botsCalls, desksCalls, isAbsent, type PluginCaller } from "./calls";
import { createFeed, inboxStatus } from "./feed";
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

function questionThreads(data: ReturnType<typeof botsFeed.get>["data"]) {
  return JSON.stringify(data?.bots.flatMap(bot => bot.open.map(item => item.asker)).sort());
}

let deskQuestions: string | undefined;
const poller = createPoller(browserHost(), () => {
  void desksFeed.check();
  void botsFeed.check().then(() => {
    syncDirectory();
    const data = botsFeed.get().data;
    if (!data) return;
    const next = questionThreads(data);
    if (deskQuestions !== undefined && next !== deskQuestions) void desksFeed.check(true);
    deskQuestions = next;
  });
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
  checking?: string | null;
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
  const checking = inboxStatus(overview.status, queue.status, queue.data !== null);
  return {
    waits,
    checking,
    ready: !checking,
    stale: staleFeed ? { since: staleFeed.okAt } : null,
    writing,
    run: writes.run,
    place,
  };
}

export function useWorkBoard(results = false) {
  const { overview } = useBotsLive();
  const [board, setBoard] = useState<WorkBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const version = overview.data?.version;
  useEffect(() => {
    if (version === undefined) return;
    let valid = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = (ms: number) => {
      timer = setTimeout(() => {
        if (document.visibilityState === "hidden") refresh(ms);
        else setRetry(value => value + 1);
      }, ms);
    };
    const read = (method: string) => caller.plugins.callRpc({ pluginId: "bots", method, input: null, outputSchema: workBoard });
    const load = results ? read("work.board") : read("work.active").catch(cause => {
      if (!isAbsent(cause)) throw cause;
      return read("work.board");
    });
    load.then(data => {
      if (!valid) return;
      setBoard(data);
      if (data.receipts.some(entry => entry.state === "queued" || entry.state === "sent")) refresh(5000);
      setError(null);
    }, () => {
      if (!valid) return;
      setError("Couldn't update assignments and decisions. Retrying…");
      refresh(15000);
    });
    return () => { valid = false; clearTimeout(timer); };
  }, [version, retry, results]);
  return { overview: overview.data, board, loading: !board, error: overview.status === "failing" ? "Couldn't refresh bots." : error };
}
