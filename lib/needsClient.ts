import { useCallback, useEffect, useRef, useState } from "react";
import { useRpc, useSdk } from "@get-bb/plugin-sdk/app";
import { NEEDS_PLUGIN, needsListSchema, needsRpcContract, openNeeds, questionStateSchema, type NeedsAction, type NeedsItem, type UpdateNeed } from "./needs";
import { useBotsPush } from "./botsPush";

export const NEEDS_CHANGED = "radar:needs-changed";
const CACHE_KEY = "radar-sidebar:needs-cache:v1";

function cachedNeeds(): NeedsItem[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? needsListSchema.safeParse(JSON.parse(raw)) : null;
    return parsed?.success ? openNeeds(parsed.data.items) : null;
  } catch { return null; }
}

function saveNeeds(items: readonly NeedsItem[]) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ items })); } catch { return; }
}
const FIRST_TRIES = 3;
const RETRY_MS = 1200;

export function needsChanged() { window.dispatchEvent(new Event(NEEDS_CHANGED)); }

type CoreCall = (method: "needs_done" | "needs_not_now", input: { id: string; on: boolean; until?: number }) => Promise<{ state: "open" | "later" | "closed"; at: number | null }>;

export async function updateDecision(call: CoreCall, item: NeedsItem & { questionId: string }, action: NeedsAction, until?: string): Promise<NeedsItem> {
  const id = item.questionId;
  let result = action === "done" ? await call("needs_done", { id, on: true })
    : action === "snooze" ? await call("needs_not_now", { id, on: true, ...(until ? { until: Date.parse(until) } : {}) })
    : await call("needs_done", { id, on: false });
  if (action === "reopen" && result.state === "later") result = await call("needs_not_now", { id, on: false });
  const closedAt = result.state === "closed" && result.at !== null ? new Date(result.at).toISOString() : null;
  return { ...item, state: result.state === "closed" ? "done" : result.state === "later" ? "snoozed" : "open", snoozeUntil: result.state === "later" ? until ?? item.snoozeUntil : null, closedAt };
}

/** Reloads when bb-salem-bots pushes a change (bb 0.47) and after a reminder or row action; a slow poll is the fallback. */
export function useNeedsYou(enabled = true) {
  const rpc = useRpc<typeof needsRpcContract>();
  const sdk = useSdk();
  useBotsPush(enabled, needsChanged);
  const [items, setItems] = useState<NeedsItem[] | null>(() => enabled ? cachedNeeds() : null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const generation = useRef(0);
  useEffect(() => {
    if (!enabled) { setItems(null); setStatus("loading"); return; }
    let cancelled = false;
    let answered = false;
    let tries = 0;
    let retry = 0;
    const failed = (request: number) => {
      if (cancelled || request !== generation.current) return;
      if (!answered && tries < FIRST_TRIES) { retry = window.setTimeout(() => { void load(); }, RETRY_MS); return; }
      setItems(null);
      setStatus("unavailable");
    };
    const load = async () => {
      const request = ++generation.current;
      tries++;
      try {
        const result = await rpc.call("crew_needs_list", {});
        if (cancelled || request !== generation.current) return;
        if (result.items === null) { failed(request); return; }
        answered = true;
        setItems(openNeeds(result.items));
        saveNeeds(result.items);
        setStatus("ready");
      } catch { failed(request); }
    };
    const reload = () => { void load(); };
    void load();
    const timer = setInterval(reload, 120_000);
    window.addEventListener("focus", reload);
    window.addEventListener(NEEDS_CHANGED, reload);
    return () => { cancelled = true; clearInterval(timer); clearTimeout(retry); window.removeEventListener("focus", reload); window.removeEventListener(NEEDS_CHANGED, reload); };
  }, [rpc, enabled]);
  const update = useCallback<UpdateNeed>(async (item, action, until) => {
    const call: CoreCall = (method, input) => sdk.plugins.callRpc({ pluginId: NEEDS_PLUGIN, method, input, outputSchema: questionStateSchema });
    const next = item.questionId !== undefined ? await updateDecision(call, { ...item, questionId: item.questionId }, action, until)
      : (await rpc.call("crew_needs_update", { id: item.id, action, ...(until ? { until } : {}) })).item;
    ++generation.current;
    setItems(previous => openNeeds([...(previous ?? []).filter(row => row.id !== item.id), next]));
    setStatus("ready");
    needsChanged();
  }, [rpc, sdk]);
  return { items, status, update };
}

