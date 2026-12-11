export const PLACE_WAIT_MS = 1_500;

export interface Place { thread: string; seq: number | null }

export type FindPlace = (itemId: string, threadId?: string) => Promise<Place | null>;

type Open = (threadId: string, messageSeq?: number) => void;

export function placeWithin(find: FindPlace, wait: (ms: number) => Promise<void>): FindPlace {
  return (itemId, threadId) => Promise.race([find(itemId, threadId).catch(() => null), wait(PLACE_WAIT_MS).then(() => null)]);
}

export function opensAtPlace(find: FindPlace, open: Open, itemId: string): Open {
  return (threadId, messageSeq) => {
    if (messageSeq !== undefined) {
      open(threadId, messageSeq);
      return;
    }
    void find(itemId, threadId).then(found => open(threadId, found?.seq ?? undefined));
  };
}

export function opensWhereAsked(find: FindPlace, open: Open, itemId: string, asker: string): () => void {
  return () => {
    void find(itemId).then(found => open(found?.thread ?? asker, found?.seq ?? undefined));
  };
}
