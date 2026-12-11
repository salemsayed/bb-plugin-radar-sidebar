export const PLACE_WAIT_MS = 1_500;

export type FindPlace = (itemId: string, threadId: string) => Promise<number | null>;

export function placeWithin(find: FindPlace, wait: (ms: number) => Promise<void>): FindPlace {
  return (itemId, threadId) => Promise.race([find(itemId, threadId).catch(() => null), wait(PLACE_WAIT_MS).then(() => null)]);
}

export function opensAtPlace(find: FindPlace, open: (threadId: string, messageSeq?: number) => void, itemId: string): (threadId: string, messageSeq?: number) => void {
  return (threadId, messageSeq) => {
    if (messageSeq !== undefined) {
      open(threadId, messageSeq);
      return;
    }
    void find(itemId, threadId).then(found => open(threadId, found ?? undefined));
  };
}
