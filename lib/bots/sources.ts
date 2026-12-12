import { isAbsent, type BotsCalls, type DesksCalls } from "./calls";
import type { FeedSource } from "./feed";
import { z } from "zod";
import type { PluginCaller } from "./calls";
import { directoryBot, overview, queue, type Overview, type Queue } from "./shapes";
import { workBoard } from "./work";

export function overviewSource(bots: BotsCalls, now: () => number): FeedSource<Overview> {
  return {
    version: bots.version,
    read: async () => {
      const data = await bots.overview();
      return { data, version: data.version };
    },
    absent: isAbsent,
    now,
  };
}

export function queueSource(desks: DesksCalls, now: () => number): FeedSource<Queue> {
  return {
    version: desks.version,
    read: async version => ({ data: await desks.queue(), version }),
    absent: isAbsent,
    now,
  };
}

const home = overview.extend({ directory: z.array(directoryBot), highlights: workBoard });
const deskList = queue.extend({ version: z.number() });
type Home = Overview & Partial<Pick<z.infer<typeof home>, "directory" | "highlights">>;

function preferSnapshot<T>(fallback: FeedSource<T>, snapshot: () => Promise<T & { version: number }>): FeedSource<T> {
  const read = async (version?: number) => {
    try {
      const data = await snapshot();
      return { data, version: data.version };
    } catch (error) {
      if (!isAbsent(error)) throw error;
      return fallback.read(version ?? await fallback.version());
    }
  };
  return { ...fallback, initial: read, read };
}

export function homeSource(caller: PluginCaller, bots: BotsCalls, now: () => number) {
  const source = preferSnapshot<Home>(overviewSource(bots, now), () => caller.plugins.callRpc({
    pluginId: "bots", method: "sidebar", input: null, outputSchema: home,
  }));
  return {
    ...source,
    async version() {
      try {
        return (await caller.plugins.callRpc({ pluginId: "bots", method: "sidebar.version", input: null, outputSchema: z.object({ version: z.number() }) })).version;
      } catch (error) {
        if (!isAbsent(error)) throw error;
        return source.version();
      }
    },
  };
}

export function deskSource(caller: PluginCaller, desks: DesksCalls, now: () => number) {
  return preferSnapshot<Queue>(queueSource(desks, now), () => caller.plugins.callRpc({
    pluginId: "desks", method: "sidebar", input: null, outputSchema: deskList,
  }));
}
