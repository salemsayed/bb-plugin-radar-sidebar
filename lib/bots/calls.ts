import type { z } from "zod";
import type { Place } from "./place";
import { BOTS_PLUGIN, DESKS_PLUGIN, directory, itemResult, overview, place, queue, version, type DirectoryBot, type Item, type Overview, type Queue } from "./shapes";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface PluginCaller {
  plugins: {
    callRpc<T>(args: { pluginId: string; method: string; input?: Json; outputSchema: z.ZodType<T> }): Promise<T>;
  };
}

export type ItemWrite = "answer" | "later" | "seen" | "reopen";

export class ItemChanged extends Error {
  constructor(readonly current: Item) { super("This item changed elsewhere."); }
}

export interface BotsCalls {
  version(): Promise<number>;
  overview(): Promise<Overview>;
  directory(): Promise<DirectoryBot[]>;
  write(action: ItemWrite, id: string, answer?: string, until?: number | null, before?: Item): Promise<Item>;
  place(id: string, thread?: string): Promise<Place>;
}

export interface DesksCalls {
  version(): Promise<number>;
  queue(): Promise<Queue>;
}

const WRITE_METHOD: Record<ItemWrite, string> = { answer: "item.answer", later: "item.later", seen: "item.seen", reopen: "item.reopen" };

export function botsCalls(sdk: PluginCaller): BotsCalls {
  const call = <T>(method: string, input: Json, outputSchema: z.ZodType<T>) => sdk.plugins.callRpc({ pluginId: BOTS_PLUGIN, method, input, outputSchema });
  return {
    version: async () => (await call("overview.version", null, version)).version,
    overview: () => call("overview", null, overview),
    directory: async () => (await call("directory.list", null, directory)).bots,
    write: async (action, id, answer, until, before) => {
      const input: Json = action === "answer" ? { id, answer: answer ?? "" } : action === "later" && until !== undefined ? { id, until } : { id };
      if (before) input.expected = { state: before.state, openedAt: before.openedAt, laterUntil: before.laterUntil };
      const result = await call(WRITE_METHOD[action], input, itemResult);
      if (result.changedElsewhere) throw new ItemChanged(result.item);
      return result.item;
    },
    place: (id, thread) => call("item.place", thread === undefined ? { id } : { id, thread }, place),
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
