export const STALE_AFTER_MS = 30_000;

export type FeedStatus = "loading" | "ready" | "failing" | "absent";

export interface FeedState<T> {
  data: T | null;
  status: FeedStatus;
  okAt: number | null;
  stale: boolean;
}

export function inboxStatus(bots: FeedStatus, desks: FeedStatus, knownDesks: boolean): string | null {
  if (bots === "failing" || bots === "absent") return "Couldn't check questions. Retrying…";
  if (desks === "failing" || (desks === "absent" && knownDesks)) return "Couldn't check desks. Retrying…";
  if (bots === "loading") return "Checking for questions…";
  if (desks === "loading") return "Checking desks…";
  return null;
}

export interface FeedSource<T> {
  initial?(): Promise<{ data: T; version: number }>;
  version(): Promise<number>;
  read(version: number): Promise<{ data: T; version: number }>;
  absent(error: unknown): boolean;
  now(): number;
}

export interface Feed<T> {
  get(): FeedState<T>;
  subscribe(listener: () => void): () => void;
  check(force?: boolean): Promise<void>;
}

export function createFeed<T>(source: FeedSource<T>): Feed<T> {
  const listeners = new Set<() => void>();
  let state: FeedState<T> = { data: null, status: "loading", okAt: null, stale: false };
  let seen: number | null = null;
  let confirmedAt: number | null = null;
  let failingSince: number | null = null;
  let running: Promise<void> | null = null;
  let again = false;
  let forceNext = false;

  const publish = (next: FeedState<T>) => {
    if (next.data === state.data && next.status === state.status && next.okAt === state.okAt && next.stale === state.stale) return;
    state = next;
    for (const listener of [...listeners]) listener();
  };

  const succeed = (data: T) => {
    confirmedAt = source.now();
    failingSince = null;
    publish({ data, status: "ready", okAt: confirmedAt, stale: false });
  };

  const confirm = () => {
    confirmedAt = source.now();
    failingSince = null;
    if (state.status !== "ready" || state.stale) publish({ ...state, status: "ready", okAt: confirmedAt, stale: false });
  };

  const fail = (error: unknown) => {
    const at = source.now();
    failingSince ??= at;
    const absent = source.absent(error);
    const noticed = at - failingSince >= STALE_AFTER_MS && (confirmedAt !== null || !absent);
    publish({ data: state.data, status: absent ? "absent" : "failing", okAt: confirmedAt, stale: noticed });
  };

  const once = async (force: boolean) => {
    try {
      if (seen === null && source.initial) {
        const first = await source.initial();
        seen = first.version;
        succeed(first.data);
        return;
      }
      const current = await source.version();
      if (!force && seen !== null && current === seen && state.data !== null) {
        confirm();
        return;
      }
      const read = await source.read(current);
      seen = read.version;
      succeed(read.data);
    } catch (error) {
      fail(error);
    }
  };

  const check = async (force = false): Promise<void> => {
    if (running) {
      again = true;
      forceNext ||= force;
      return running;
    }
    running = (async () => {
      let next = force;
      do {
        again = false;
        await once(next);
        next = forceNext;
        forceNext = false;
      } while (again);
    })();
    try {
      await running;
    } finally {
      running = null;
    }
  };

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    check,
  };
}
