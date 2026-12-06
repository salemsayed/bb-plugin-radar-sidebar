import { useEffect, useSyncExternalStore } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import { needsChanged } from "./needsClient";
import type { BotTasksData, TaskUpdate } from "./botTasks";

export const UPDATES_PLUGIN = "orchestrator-mode";
const seenOutput = z.object({ key: z.string() });
const seenAllOutput = z.object({ bot: z.string(), cleared: z.number().int().nonnegative() });

export interface SeenMark { bot: string; updatedAt: number; confirmed: boolean }
export type SeenMarks = ReadonlyMap<string, SeenMark>;

export interface UpdatesSeenRpc {
  seen(key: string): Promise<unknown>;
  seenAll(bot: string): Promise<unknown>;
}

let marks: SeenMarks = new Map();
let rpc: UpdatesSeenRpc | null = null;
const listeners = new Set<() => void>();

function set(next: SeenMarks) {
  if (next === marks) return;
  marks = next;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export const readSeenMarks = (): SeenMarks => marks;

function sdkRpc(sdk: ReturnType<typeof useSdk>): UpdatesSeenRpc {
  return {
    seen: key => sdk.plugins.callRpc({ pluginId: UPDATES_PLUGIN, method: "updates_seen", input: { key }, outputSchema: seenOutput }),
    seenAll: bot => sdk.plugins.callRpc({ pluginId: UPDATES_PLUGIN, method: "updates_seen_all", input: { bot }, outputSchema: seenAllOutput }),
  };
}

export function isHidden(update: Pick<TaskUpdate, "key" | "updatedAt">, hidden: SeenMarks): boolean {
  const mark = hidden.get(update.key);
  return !!mark && mark.updatedAt >= update.updatedAt;
}

export function unseenUpdates(updates: readonly TaskUpdate[], hidden: SeenMarks): TaskUpdate[] {
  return updates.filter(update => !isHidden(update, hidden));
}

export function settleSeen(hidden: SeenMarks, bot: string, updates: readonly TaskUpdate[]): SeenMarks {
  const listed = new Map(updates.map(update => [update.key, update.updatedAt]));
  let next: Map<string, SeenMark> | null = null;
  for (const [key, mark] of hidden) {
    if (mark.bot !== bot) continue;
    const at = listed.get(key);
    const caughtUp = at === undefined ? mark.confirmed : at > mark.updatedAt;
    if (!caughtUp) continue;
    next ??= new Map(hidden);
    next.delete(key);
  }
  return next ?? hidden;
}

export function applyUpdatesSeen(data: BotTasksData, hidden: SeenMarks): BotTasksData {
  if (!hidden.size || !data.bots.some(bot => bot.updates.some(update => isHidden(update, hidden)))) return data;
  return { ...data, bots: data.bots.map(bot => bot.updates.some(update => isHidden(update, hidden)) ? { ...bot, updates: unseenUpdates(bot.updates, hidden) } : bot) };
}

async function hide(bot: string, updates: readonly TaskUpdate[], send: (call: UpdatesSeenRpc) => Promise<unknown>): Promise<boolean> {
  if (!updates.length) return true;
  const before = new Map(updates.map(update => [update.key, marks.get(update.key)]));
  const next = new Map(marks);
  for (const update of updates) next.set(update.key, { bot, updatedAt: update.updatedAt, confirmed: false });
  set(next);
  const ours = (key: string, mark: SeenMark | undefined) => mark?.bot === bot && mark.updatedAt === updates.find(update => update.key === key)?.updatedAt;
  try {
    if (!rpc) throw new Error("Seen is unavailable here");
    await send(rpc);
    const done = new Map(marks);
    for (const [key, mark] of marks) if (before.has(key) && ours(key, mark)) done.set(key, { ...mark, confirmed: true });
    set(done);
    needsChanged();
    return true;
  } catch {
    const back = new Map(marks);
    for (const [key, previous] of before) {
      if (!ours(key, back.get(key))) continue;
      if (previous) back.set(key, previous); else back.delete(key);
    }
    set(back);
    return false;
  }
}

export function markUpdateSeen(bot: string, update: TaskUpdate): Promise<boolean> {
  return hide(bot, [update], call => call.seen(update.key));
}

export function markAllUpdatesSeen(bot: string, updates: readonly TaskUpdate[]): Promise<boolean> {
  return hide(bot, updates, call => call.seenAll(bot));
}

export function connectUpdatesSeen(next: UpdatesSeenRpc | null): void {
  rpc = next;
}

export function useUpdatesSeen(fresh?: BotTasksData | null): SeenMarks {
  rpc = sdkRpc(useSdk());
  const hidden = useSyncExternalStore(subscribe, readSeenMarks, readSeenMarks);
  useEffect(() => {
    if (!fresh) return;
    let next = marks;
    for (const bot of fresh.bots) next = settleSeen(next, bot.key, bot.updates);
    set(next);
  }, [fresh]);
  return hidden;
}
