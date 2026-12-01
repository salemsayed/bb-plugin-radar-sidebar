import { useSyncExternalStore } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import { needsChanged } from "./needsClient";
import type { BotTasksData } from "./botTasks";

export const NOT_NOW_PLUGIN = "orchestrator-mode";
const resultSchema = z.object({ id: z.string(), state: z.enum(["open", "later", "closed"]), at: z.number().nullable() });
const activeSchema = z.object({ questions: z.array(z.object({ id: z.string() })) });
const UNDO_MS = 8_000;
const SETTLE_MS = 20_000;

export type NotNowToast = { key: string; label: string; expiresAt: number; busy: boolean; error: string | null; note: string | null };
type Store = { local: ReadonlyMap<string, { on: boolean; at: number }>; toast: NotNowToast | null };

let state: Store = { local: new Map(), toast: null };
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let sdk: ReturnType<typeof useSdk> | null = null;

function set(next: Partial<Store>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
const read = () => state;

function scheduleToastEnd(toast: NotNowToast | null) {
  clearTimeout(timer);
  if (!toast) return;
  timer = setTimeout(() => { if (state.toast?.key === toast.key && !state.toast.busy) set({ toast: null }); }, Math.max(0, toast.expiresAt - Date.now()));
}

async function call(id: string, on: boolean) {
  if (!sdk) throw new Error("Not now is unavailable here");
  return sdk.plugins.callRpc({ pluginId: NOT_NOW_PLUGIN, method: "needs_not_now", input: { id, on }, outputSchema: resultSchema });
}

async function stillActive(id: string): Promise<boolean | null> {
  if (!sdk) return null;
  try {
    const { questions } = await sdk.plugins.callRpc({ pluginId: NOT_NOW_PLUGIN, method: "bot_questions", input: {}, outputSchema: activeSchema });
    return questions.some(q => q.id === id);
  } catch {
    return null;
  }
}

async function settleFailure(id: string, label: string, error: string, parkedOnError: boolean) {
  const gone = await stillActive(id) === false;
  needsChanged();
  const toast: NotNowToast = gone
    ? { key: id, label, expiresAt: Date.now() + UNDO_MS, busy: false, error: null, note: "Already closed" }
    : { key: id, label, expiresAt: Date.now() + UNDO_MS, busy: false, error, note: null };
  set({ local: withLocal(id, gone || parkedOnError ? { on: true, at: Date.now() } : null), toast });
  scheduleToastEnd(toast);
}

function withLocal(id: string, value: { on: boolean; at: number } | null) {
  const local = new Map(state.local);
  if (value) local.set(id, value); else local.delete(id);
  return local;
}

export async function notNow(id: string, label: string) {
  const at = Date.now();
  const toast: NotNowToast = { key: id, label, expiresAt: at + UNDO_MS, busy: false, error: null, note: null };
  set({ local: withLocal(id, { on: true, at }), toast });
  scheduleToastEnd(toast);
  try {
    await call(id, true);
    needsChanged();
  } catch {
    await settleFailure(id, label, "Couldn't move it to Later. Try again in a moment.", false);
  }
}

export async function bringBack(id: string, label?: string) {
  const current = state.toast?.key === id ? state.toast : null;
  if (current) set({ toast: { ...current, busy: true, error: null, note: null } });
  set({ local: withLocal(id, { on: false, at: Date.now() }) });
  try {
    await call(id, false);
    if (state.toast?.key === id) set({ toast: null });
    needsChanged();
  } catch {
    await settleFailure(id, label ?? current?.label ?? "this", "Couldn't bring it back. Try Bring back in the bot's panel.", true);
  }
}

export function dismissToast() { clearTimeout(timer); set({ toast: null }); }

export interface NotNowView {
  toast: NotNowToast | null;
  pending: (id: string) => { on: boolean; at: number } | null;
}

export function useNotNow(): NotNowView {
  sdk = useSdk();
  const store = useSyncExternalStore(subscribe, read, read);
  return {
    toast: store.toast,
    pending: id => {
      const local = store.local.get(id);
      return local && Date.now() - local.at < SETTLE_MS ? local : null;
    },
  };
}

export function questionIdOf(task: { needs?: { questionId?: string }; later?: unknown; id: string }, data: Pick<BotTasksData, "questions">): string | null {
  return task.needs?.questionId ?? data.questions.find(q => q.taskId === task.id)?.id ?? null;
}

export function applyNotNow(data: BotTasksData, view: NotNowView): BotTasksData {
  if (!data.questions.some(q => view.pending(q.id))) return data;
  const parked = (id: string | undefined) => { const local = id ? view.pending(id) : null; return local?.on ? local.at : null; };
  const bots = data.bots.map(bot => ({
    ...bot,
    tasks: bot.tasks.map(task => {
      const at = task.displayState === "needs" ? parked(task.needs?.questionId) : null;
      return at === null ? task : { ...task, displayState: "waiting" as const, waitFor: "you", later: { reason: "not-now" as const, at } };
    }),
    desks: bot.desks.map(desk => {
      const at = desk.question?.state === "open" ? parked(desk.question.id) : null;
      return at === null ? desk : { ...desk, question: { ...desk.question!, state: "later" as const, laterAt: at } };
    }),
  }));
  const questions = data.questions.map(q => { const at = q.state === "open" ? parked(q.id) : null; return at === null ? q : { ...q, state: "later" as const, laterAt: at }; });
  if (!data.tallies) return { ...data, bots, questions };
  const perBotNeeds = { ...data.tallies.perBotNeeds };
  for (const bot of bots) {
    perBotNeeds[bot.key] = bot.tasks.filter(t => t.displayState === "needs").length + bot.desks.filter(d => d.question?.state === "open").length;
  }
  const outsideNeeds = questions.filter(q => q.bot === null && q.state === "open").length;
  const totalBotNeeds = Object.values(perBotNeeds).reduce((sum, n) => sum + n, 0);
  return {
    ...data,
    bots,
    questions,
    tallies: {
      ...data.tallies,
      perBotNeeds,
      outsideNeeds,
      globalNeedsWithOutside: totalBotNeeds + outsideNeeds,
    },
  };
}
