import { z } from "zod";
import type { Place } from "./place";
import { BOTS_PLUGIN, DESKS_PLUGIN, directory, itemResult, overview, place, queue, version, type DirectoryBot, type Item, type Overview, type Queue } from "./shapes";
import { assignment } from "./work";

const workMutation = z.object({ work: assignment, changedElsewhere: z.literal(true).optional() });
const ackResult = z.object({ acknowledged: z.boolean() });

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface PluginCaller {
  plugins: {
    callRpc<T>(args: { pluginId: string; method: string; input?: Json; outputSchema: z.ZodType<T> }): Promise<T>;
  };
}

export type ItemWrite = "answer" | "clarify" | "later" | "seen" | "dismiss" | "reopen";
export type Reminder = number | null | { onReply: string; until?: number };

export class ItemChanged extends Error {
  constructor(readonly current: Item) { super("This item changed elsewhere."); }
}

export interface BotsCalls {
  version(): Promise<number>;
  overview(): Promise<Overview>;
  directory(): Promise<DirectoryBot[]>;
  write(action: ItemWrite, id: string, answer?: string, until?: Reminder, before?: Item): Promise<Item>;
  place(id: string, thread?: string): Promise<Place>;
  cancelWork(bot: string, id: string, revision: number): Promise<{ changedElsewhere?: true }>;
  clearWorkDue(bot: string, id: string, revision: number): Promise<{ changedElsewhere?: true }>;
  cancelHandoff(id: string): Promise<{ changedElsewhere?: true }>;
  acknowledgeDelivery(id: string): Promise<{ acknowledged: boolean }>;
}

export interface DesksCalls {
  version(): Promise<number>;
  queue(): Promise<Queue>;
}

const WRITE_METHOD: Record<ItemWrite, string> = { answer: "item.answer", clarify: "item.clarify", later: "item.later", seen: "item.seen", dismiss: "item.dismiss", reopen: "item.reopen" };

export function botsCalls(sdk: PluginCaller): BotsCalls {
  const call = <T>(method: string, input: Json, outputSchema: z.ZodType<T>) => sdk.plugins.callRpc({ pluginId: BOTS_PLUGIN, method, input, outputSchema });
  return {
    version: async () => (await call("overview.version", null, version)).version,
    overview: () => call("overview", null, overview),
    directory: async () => (await call("directory.list", null, directory)).bots,
    write: async (action, id, answer, until, before) => {
      const input: Json = { id };
      if (action === "answer") {
        input.answer = answer ?? "";
        const id = before?.kind === "question" && before.body.choices?.find(choice => choice.label === answer)?.id;
        if (id) input.optionId = id;
      }
      if (action === "clarify") input.text = answer ?? "";
      if (action === "later" && until !== undefined) {
        if (until !== null && typeof until === "object") {
          input.onReply = until.onReply;
          if (until.until !== undefined) input.until = until.until;
        } else input.until = until;
      }
      if (before) input.expected = {
        ...(before.contentRevision && { contentRevision: before.contentRevision }),
        state: before.state, openedAt: before.openedAt, laterUntil: before.laterUntil,
        ...(before.replyWait && { replyRevision: before.replyWait.revision }),
      };
      const result = await call(WRITE_METHOD[action], input, itemResult);
      if (result.changedElsewhere) throw new ItemChanged(result.item);
      return result.item;
    },
    place: (id, thread) => call("item.place", thread === undefined ? { id } : { id, thread }, place),
    cancelWork: (bot, id, revision) => call("work.cancel", { bot, id, revision }, workMutation),
    clearWorkDue: (bot, id, revision) => call("work.clearDue", { bot, id, revision }, workMutation),
    cancelHandoff: id => call("handoff.cancel", { id }, itemResult),
    acknowledgeDelivery: id => call("delivery.acknowledge", { id }, ackResult),
  };
}

export function desksCalls(sdk: PluginCaller): DesksCalls {
  const call = <T>(method: string, input: Json, outputSchema: z.ZodType<T>) => sdk.plugins.callRpc({ pluginId: DESKS_PLUGIN, method, input, outputSchema });
  return {
    version: async () => (await call("version", null, version)).version,
    queue: () => call("queue", null, queue),
  };
}

const ABSENT = /unknown plugin|not installed|is disabled|plugin not found|has no rpc method|unknown.*method|method.*not found/i;

export function isAbsent(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return ABSENT.test(message);
}
