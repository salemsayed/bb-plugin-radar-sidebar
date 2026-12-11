import { useSyncExternalStore } from "react";

export const TOPICS_COLLAPSED_KEY = "radar-bot-topics-collapsed";

type Saved = Readonly<Record<string, boolean>>;

const EMPTY: Saved = {};
let saved: Saved | null = null;
const listeners = new Set<() => void>();

function load(): Saved {
  try {
    const raw = localStorage.getItem(TOPICS_COLLAPSED_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY;
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"));
  } catch {
    return EMPTY;
  }
}

function read(): Saved {
  saved ??= load();
  return saved;
}

function persist(next: Saved): boolean {
  try {
    localStorage.setItem(TOPICS_COLLAPSED_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

function write(next: Saved) {
  saved = next;
  persist(next);
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== TOPICS_COLLAPSED_KEY) return;
    saved = load();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function topicsExpanded(state: Saved, botKey: string, hasOpen: boolean): boolean {
  const collapsed = state[botKey];
  return collapsed === undefined ? hasOpen : !collapsed;
}

export function toggledTopics(state: Saved, botKey: string, hasOpen: boolean): Saved {
  return { ...state, [botKey]: topicsExpanded(state, botKey, hasOpen) };
}

export function useTopicsCollapsed() {
  const state = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    expanded: (botKey: string, hasOpen: boolean) => topicsExpanded(state, botKey, hasOpen),
    toggle: (botKey: string, hasOpen: boolean) => write(toggledTopics(read(), botKey, hasOpen)),
  };
}
