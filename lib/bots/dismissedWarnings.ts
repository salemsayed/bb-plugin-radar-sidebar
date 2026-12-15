import { useSyncExternalStore } from "react";

const STORAGE_KEY = "radar-sidebar:dismissed-warnings:v1";
const MAX_ENTRIES = 200;
const MAX_AGE_MS = 30 * 86_400_000;

const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, number> | null = null;

function readStorage(): ReadonlyMap<string, number> {
  if (typeof window === "undefined" || !("localStorage" in window)) return new Map();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return new Map();
    const entries: [string, number][] = [];
    for (const [id, at] of Object.entries(parsed)) {
      if (typeof at === "number" && Number.isFinite(at) && at > 0) entries.push([id, at]);
    }
    return new Map(entries);
  } catch {
    return new Map();
  }
}

function writeStorage(map: ReadonlyMap<string, number>): void {
  if (typeof window === "undefined" || !("localStorage" in window)) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(map)));
  } catch {
    return;
  }
}

function current(): ReadonlyMap<string, number> {
  if (!snapshot) snapshot = readStorage();
  return snapshot;
}

export function isWorkerDismissed(dismissed: ReadonlyMap<string, number> | undefined, threadId: string, at: number): boolean {
  const seen = dismissed?.get(threadId);
  return seen !== undefined && seen >= at;
}

export function dismissWorkerWarning(threadId: string, at: number, now = Date.now()): void {
  const next = new Map(current());
  const prev = next.get(threadId) ?? 0;
  next.set(threadId, Math.max(prev, at));
  const cutoff = now - MAX_AGE_MS;
  const kept = [...next.entries()]
    .filter(([, time]) => time >= cutoff)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_ENTRIES);
  snapshot = new Map(kept);
  writeStorage(snapshot);
  for (const listener of [...listeners]) listener();
}

export function resetDismissedWarnings(): void {
  snapshot = new Map();
  if (typeof window !== "undefined" && "localStorage" in window) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      return;
    }
  }
  for (const listener of [...listeners]) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useDismissedWorkers(): ReadonlyMap<string, number> {
  return useSyncExternalStore(subscribe, current, current);
}
