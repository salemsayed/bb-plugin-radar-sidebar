import { isAbsent, type BotsCalls } from "./calls";
import type { WorkRow } from "./work";

export type WarningActionKind = "cancel-work" | "clear-due" | "cancel-handoff" | "ack-delivery" | "dismiss-worker";

export interface WarningActionsState {
  busy: ReadonlyMap<string, WarningActionKind>;
  errors: ReadonlyMap<string, string>;
}

export interface WarningActions {
  get(): WarningActionsState;
  subscribe(listener: () => void): () => void;
  run(row: WorkRow, action: WarningActionKind): Promise<boolean>;
  clearError(id: string): void;
}

export interface WarningActionsDeps {
  bots: Pick<BotsCalls, "cancelWork" | "clearWorkDue" | "cancelHandoff" | "acknowledgeDelivery">;
  dismissWorker(threadId: string, at: number): void;
  written(): void;
}

export function createWarningActions(deps: WarningActionsDeps): WarningActions {
  const listeners = new Set<() => void>();
  let state: WarningActionsState = { busy: new Map(), errors: new Map() };

  const change = (next: Partial<WarningActionsState>) => {
    state = { ...state, ...next };
    for (const listener of [...listeners]) listener();
  };
  const without = <V>(map: ReadonlyMap<string, V>, id: string) => {
    if (!map.has(id)) return map;
    const next = new Map(map);
    next.delete(id);
    return next;
  };

  async function run(row: WorkRow, action: WarningActionKind): Promise<boolean> {
    if (state.busy.has(row.id)) return false;
    if (action === "dismiss-worker") {
      deps.dismissWorker(row.thread, row.at);
      change({ errors: without(state.errors, row.id) });
      return true;
    }
    change({ busy: new Map(state.busy).set(row.id, action), errors: without(state.errors, row.id) });
    let refresh = false;
    try {
      if (action === "cancel-work") {
        if (row.revision == null) throw new Error("Missing work revision");
        const result = await deps.bots.cancelWork(row.bot, row.id, row.revision);
        refresh = true;
        if (result.changedElsewhere) {
          change({ errors: new Map(state.errors).set(row.id, "Changed elsewhere. Refreshing…") });
          return false;
        }
        return true;
      }
      if (action === "clear-due") {
        if (row.revision == null) throw new Error("Missing work revision");
        const result = await deps.bots.clearWorkDue(row.bot, row.id, row.revision);
        refresh = true;
        if (result.changedElsewhere) {
          change({ errors: new Map(state.errors).set(row.id, "Changed elsewhere. Refreshing…") });
          return false;
        }
        return true;
      }
      if (action === "cancel-handoff") {
        const result = await deps.bots.cancelHandoff(row.id);
        refresh = true;
        if (result.changedElsewhere) {
          change({ errors: new Map(state.errors).set(row.id, "Changed elsewhere. Refreshing…") });
          return false;
        }
        return true;
      }
      const result = await deps.bots.acknowledgeDelivery(row.id);
      refresh = true;
      if (!result.acknowledged) {
        change({ errors: new Map(state.errors).set(row.id, "Nothing left to dismiss. Refreshing…") });
        return false;
      }
      return true;
    } catch (error) {
      const message = isAbsent(error)
        ? "Update the Bots plugin to dismiss this warning."
        : "Couldn’t update this warning. Try again.";
      change({ errors: new Map(state.errors).set(row.id, message) });
      return false;
    } finally {
      change({ busy: without(state.busy, row.id) });
      if (refresh) deps.written();
    }
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    run,
    clearError(id) {
      if (state.errors.has(id)) change({ errors: without(state.errors, id) });
    },
  };
}
