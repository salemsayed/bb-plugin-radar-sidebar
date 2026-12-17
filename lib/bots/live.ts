import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSdk, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { botsCalls, desksCalls, type PluginCaller } from "./calls";
import { createFeed, inboxStatus } from "./feed";
import { placeWithin, type FindPlace } from "./place";
import { browserHost, createPoller, together } from "./poller";
import { botScopeIds } from "@/components/radar/botScope";
import { rosterOf, type RosterBot } from "./roster";
import { homeSource, deskSource } from "./sources";
import type { DirectoryBot } from "./shapes";
import { buildWaits, type WaitThread, type Waits } from "./waits";
import { createWrites } from "./writes";
import { dismissWorkerWarning } from "./dismissedWarnings";
import { createWarningActions } from "./warningWrites";

let sdk: PluginCaller | null = null;

const caller: PluginCaller = {
  plugins: {
    callRpc(args) {
      if (!sdk) return Promise.reject(new Error("Radar has not mounted yet"));
      return sdk.plugins.callRpc(args);
    },
  },
};

const time = () => Date.now();
const bots = botsCalls(caller);
const desks = desksCalls(caller);

export const botsFeed = createFeed(homeSource(caller, bots, time));
export const desksFeed = createFeed(deskSource(caller, desks, time));

let directory: DirectoryBot[] | null = null;
let directoryKeys: string | null = null;
let directoryLoading = false;
const directoryListeners = new Set<() => void>();

function syncDirectory(): void {
  const current = botsFeed.get().data;
  if (current?.directory) return;
  const keys = current?.bots.map(bot => [bot.key, bot.name, bot.chat, bot.private, bot.order].join(":")).sort().join(" ") ?? null;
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
const poller = createPoller(browserHost(), together(() => {
  void desksFeed.check(desksFeed.get().data?.questionsUnavailable);
  void botsFeed.check().then(() => {
    syncDirectory();
    const data = botsFeed.get().data;
    if (!data) return;
    const next = questionThreads(data);
    if (deskQuestions !== undefined && next !== deskQuestions) void desksFeed.check(true);
    deskQuestions = next;
  });
}));

export const writes = createWrites({
  write: (action, id, answer, until, before) => bots.write(action, id, answer, until, action === "dismiss" || before?.contentRevision || before?.replyWait || botsFeed.get().data?.highlights ? before : undefined),
  written: () => poller.now(),
  now: time,
  later: (ms, run) => { setTimeout(run, ms); },
});

export const warningWrites = createWarningActions({
  bots,
  dismissWorker: (threadId, at) => dismissWorkerWarning(threadId, at, time()),
  written: () => poller.now(),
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
  return useMemo(() => (enabled ? rosterOf(overview.data?.directory ?? listed, overview.data, queue.data) : []), [enabled, listed, overview.data, queue.data]);
}

export function waitingThreads(threads: readonly PluginSidebarThread[], roster: readonly RosterBot[]): WaitThread[] {
  const hidden = new Set(roster.flatMap(bot => bot.private ? [...botScopeIds(threads, bot)] : []));
  return threads
    .filter(thread => !thread.isArchived && (thread.hasPendingInteraction || thread.indicator === "waiting-for-input"))
    .map(thread => ({ id: thread.id, title: !roster.length || thread.isHidden || hidden.has(thread.id) ? "Private thread" : thread.displayTitle, at: thread.experimental_statusChangedAt || thread.latestAttentionAt }));
}

export interface LiveWaits {
  waits: Waits;
  ready: boolean;
  checking?: string | null;
  retryable?: boolean;
  stale: { since: number | null } | null;
  writing: ReturnType<typeof writes.get>;
  run: typeof writes.run;
  undo?: typeof writes.undo;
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
  const checking = inboxStatus(overview.status, queue.status, queue.data !== null)
    ?? (queue.data?.questionsUnavailable ? "Desk questions couldn’t be checked." : null);
  return {
    waits,
    checking,
    retryable: !!checking && overview.status !== "loading" && queue.status !== "loading",
    ready: !checking,
    stale: staleFeed ? { since: staleFeed.okAt } : null,
    writing,
    run: writes.run,
    undo: overview.data?.highlights ? writes.undo : undefined,
    place,
  };
}

export function useWarningActions() {
  sdk = useSdk();
  const state = useSyncExternalStore(warningWrites.subscribe, warningWrites.get);
  return { ...state, resolve: warningWrites.run, clearError: warningWrites.clearError };
}

export function refreshInbox() {
  void botsFeed.check(true);
  void desksFeed.check(true);
}
