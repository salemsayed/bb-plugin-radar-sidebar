import { isAbsent, type BotsCalls, type DesksCalls } from "./calls";
import type { FeedSource } from "./feed";
import type { Overview, Queue } from "./shapes";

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
