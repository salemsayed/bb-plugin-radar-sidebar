import { ItemChanged, type ItemWrite, type Reminder } from "./calls";
import type { Item } from "./shapes";

export const HOLD_MS = 3_000;

export interface Hold { item: Item; action: Exclude<ItemWrite, "reopen" | "clarify">; until: number; before?: Item; conflict?: boolean }

export interface WritesState {
  busy: ReadonlyMap<string, ItemWrite>;
  holds: ReadonlyMap<string, Hold>;
  errors: ReadonlyMap<string, string>;
}

export interface Writes {
  get(): WritesState;
  subscribe(listener: () => void): () => void;
  run(id: string, action: ItemWrite, answer?: string, until?: Reminder, before?: Item): Promise<Item | null>;
  undo(id: string): Promise<Item | null>;
}

export interface WritesDeps {
  write(action: ItemWrite, id: string, answer?: string, until?: Reminder, before?: Item): Promise<Item>;
  written(): void;
  now(): number;
  later(ms: number, run: () => void): void;
}

const FAILED: Record<ItemWrite, string> = {
  answer: "Couldn't send the answer. Try again.",
  clarify: "Couldn't send your question. Try again.",
  later: "Couldn't move it to Later. Try again.",
  dismiss: "Couldn't dismiss the question. Try again.",
  seen: "Couldn't mark it done. Try again.",
  reopen: "Couldn't bring it back. Try again.",
};

export function createWrites(deps: WritesDeps): Writes {
  const listeners = new Set<() => void>();
  let state: WritesState = { busy: new Map(), holds: new Map(), errors: new Map() };

  const change = (next: Partial<WritesState>) => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };
  const without = <V>(map: ReadonlyMap<string, V>, id: string) => {
    const next = new Map(map);
    next.delete(id);
    return next;
  };

  function hold(id: string, entry: Omit<Hold, "until">) {
    const current: Hold = { ...entry, until: deps.now() + HOLD_MS };
    change({ holds: new Map(state.holds).set(id, current) });
    deps.later(HOLD_MS, () => {
      if (state.holds.get(id) === current) change({ holds: without(state.holds, id) });
    });
  }

  async function send(id: string, action: ItemWrite, answer?: string, until?: Reminder, before?: Item, undoing = false) {
    const words = answer?.trim() ?? "";
    if (state.busy.has(id) || (!undoing && state.holds.has(id))) return null;
    if ((action === "answer" || action === "clarify") && words === "") return null;
    change({ busy: new Map(state.busy).set(id, action), errors: without(state.errors, id) });
    try {
      const item = await deps.write(action, id, action === "answer" || action === "clarify" ? words : undefined, until, before);
      if (undoing) change({ holds: without(state.holds, id) });
      else if (action !== "reopen" && action !== "clarify") hold(id, { item, action, before: action === "later" ? before : undefined });
      return item;
    } catch (error) {
      if (error instanceof ItemChanged) {
        hold(id, { item: error.current, action: action === "reopen" ? "later" : action === "clarify" ? "answer" : action, conflict: true });
      } else {
        change({ errors: new Map(state.errors).set(id, FAILED[action]) });
      }
      return null;
    } finally {
      change({ busy: without(state.busy, id) });
      deps.written();
    }
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    run: send,
    undo(id) {
      const entry = state.holds.get(id);
      if (!entry || entry.conflict || entry.until <= deps.now()) return Promise.resolve(null);
      if (entry.action === "dismiss") return send(id, "reopen", undefined, undefined, entry.item, true);
      if (!entry.before || entry.action !== "later") return Promise.resolve(null);
      const { before, item } = entry;
      const scheduled = before.state === "later" && (before.laterUntil === null || before.laterUntil > deps.now());
      if (!scheduled) return send(id, "reopen", undefined, undefined, item, true);
      const reminder = before.replyWait?.status === "armed" && before.laterUntil !== null
        ? { onReply: before.replyWait.handoff, until: before.laterUntil } : before.laterUntil;
      return send(id, "later", undefined, reminder, item, true);
    },
  };
}
