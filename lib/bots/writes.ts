import type { ItemWrite } from "./calls";
import type { Item } from "./shapes";

export const HOLD_MS = 3_000;

export interface Hold { item: Item; action: Exclude<ItemWrite, "reopen">; until: number }

export interface WritesState {
  busy: ReadonlyMap<string, ItemWrite>;
  holds: ReadonlyMap<string, Hold>;
  errors: ReadonlyMap<string, string>;
}

export interface Writes {
  get(): WritesState;
  subscribe(listener: () => void): () => void;
  run(id: string, action: ItemWrite, answer?: string, until?: number | null): Promise<Item | null>;
}

export interface WritesDeps {
  write(action: ItemWrite, id: string, answer?: string, until?: number | null): Promise<Item>;
  written(): void;
  now(): number;
  later(ms: number, run: () => void): void;
}

const FAILED: Record<ItemWrite, string> = {
  answer: "Couldn't send the answer. Try again.",
  later: "Couldn't move it to Later. Try again.",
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

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async run(id, action, answer, until) {
      const words = answer?.trim() ?? "";
      if (state.busy.has(id) || state.holds.has(id)) return null;
      if (action === "answer" && words === "") return null;
      change({ busy: new Map(state.busy).set(id, action), errors: without(state.errors, id) });
      try {
        const item = await deps.write(action, id, action === "answer" ? words : undefined, until);
        if (action !== "reopen") {
          const hold: Hold = { item, action, until: deps.now() + HOLD_MS };
          change({ holds: new Map(state.holds).set(id, hold) });
          deps.later(HOLD_MS, () => { if (state.holds.get(id) === hold) change({ holds: without(state.holds, id) }); });
        }
        return item;
      } catch {
        change({ errors: new Map(state.errors).set(id, FAILED[action]) });
        return null;
      } finally {
        change({ busy: without(state.busy, id) });
        deps.written();
      }
    },
  };
}
