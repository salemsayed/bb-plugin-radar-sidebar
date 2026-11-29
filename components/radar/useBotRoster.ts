import { useBotTasks } from "./useBotTasks";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { rosterSchema, type RosterBot } from "./bots";
import { useBotsPush } from "@/lib/botsPush";
import { NEEDS_CHANGED, needsChanged } from "@/lib/needsClient";
import { createSharedRead } from "@/lib/sharedRead";

const ROSTER_PLUGIN = "orchestrator-mode";
/** A fallback: bb-salem-bots pushes each change (bb 0.47), which reloads through radar:needs-changed. */
const REFRESH_MS = 60_000;
const CACHE_KEY = "radar.botRoster.v1";

function readCache(): RosterBot[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? rosterSchema.parse(JSON.parse(raw)).bots.filter(bot => bot.key !== "crew") : null;
  } catch {
    return null;
  }
}
export function cachedRoster(): RosterBot[] {
  return readCache() ?? [];
}
function writeCache(bots: RosterBot[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ bots }));
  } catch {
    // Private browsing or full storage: the next load just fetches again.
  }
}
function clearCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // Ignore.
  }
}
/** The server says the roster plugin is gone (uninstalled, disabled, or missing the method): nothing to wait for. */
export function isPluginAbsentError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /unknown plugin|has no rpc method|not installed|is disabled|plugin not found/i.test(message);
}

let rosterSdk: ReturnType<typeof useSdk> | null = null;
const roster = createSharedRead<RosterBot[]>({
  load: async () => (await rosterSdk!.plugins.callRpc({ pluginId: ROSTER_PLUGIN, method: "bot_roster", input: null, outputSchema: rosterSchema })).bots.filter(bot => bot.key !== "crew"),
  readCache,
  writeCache: bots => bots ? writeCache(bots) : clearCache(),
  absent: isPluginAbsentError,
  refreshMs: REFRESH_MS,
  events: ["focus", NEEDS_CHANGED],
});
const NO_BOTS: RosterBot[] = [];
const IDLE = { data: null, status: "loading" as const, cached: false };
const idleState = () => IDLE;
const idleSubscribe = () => () => {};

export function useRosterState(enabled: boolean) {
  rosterSdk = useSdk();
  useBotsPush(enabled, needsChanged);
  return useSyncExternalStore(enabled ? roster.subscribe : idleSubscribe, enabled ? roster.get : idleState);
}

export const refreshRoster = () => roster.refresh();

/**
 * The registered coordinators, from bb-salem-bots. An absent or failing plugin
 * yields an empty roster on a fresh client; a validated cached roster survives
 * reloads, errors and a crashed plugin, and is dropped only once the plugin
 * reports itself absent.
 */
export function useBotRoster(enabled: boolean, refreshKey = ""): RosterBot[] {
  const shown = useRosterState(enabled);
  const bots = shown.data ?? NO_BOTS;
  const legacy = bots.some(bot => bot.deskThreadIds === undefined);
  const desks = useBotTasks(enabled && legacy).data;
  const lastKey = useRef(refreshKey);
  useEffect(() => {
    if (!enabled || lastKey.current === refreshKey) return;
    lastKey.current = refreshKey;
    void roster.refresh();
  }, [enabled, refreshKey]);
  return useMemo(() => !legacy || !desks ? bots : bots.map(bot => ({ ...bot, deskThreadIds: desks?.bots.find(row => row.key === bot.key)?.desks.map(desk => desk.threadId).filter((id): id is string => !!id) ?? [] })), [bots, desks, legacy]);
}
