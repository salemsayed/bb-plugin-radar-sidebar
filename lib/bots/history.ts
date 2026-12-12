import { useEffect, useState } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { botsFeed, useBotsLive } from "./live";
import { appendBoard, workBoard, type WorkBoard } from "./work";

type Cache = { board: WorkBoard; pages: number };

export function useWorkBoard(history: boolean) {
  const sdk = useSdk();
  const { overview } = useBotsLive();
  const version = overview.data?.version;
  const highlights = overview.data?.highlights;
  const [cache, save] = useState<Cache | null>(null);
  const [failedVersion, fail] = useState<number | null>(null);
  const [retry, refresh] = useState(0);
  const [pages, request] = useState(1);
  const current = cache && cache.board.version === version ? cache : null;
  const needed = (history || !highlights) && (!current || !!current.board.next && pages > current.pages);
  const failed = needed && failedVersion === version;

  useEffect(() => {
    if (!history) request(1);
  }, [history]);
  useEffect(() => {
    if (version === undefined || !needed) return;
    let valid = true;
    let timer: ReturnType<typeof setTimeout>;
    const read = () => {
      if (!valid) return;
      if (document.visibilityState === "hidden") {
        timer = setTimeout(read, 5000);
        return;
      }
      const before = current?.board.next;
      sdk.plugins.callRpc({
        pluginId: "bots", method: "work.board", input: before ? { before } : null, outputSchema: workBoard,
      }).then(data => {
        if (!valid) return;
        fail(null);
        if (data.version !== version) {
          void botsFeed.check();
          timer = setTimeout(read, 5000);
          return;
        }
        const board = current ? appendBoard(current.board, data) : data;
        save({ board, pages: (current?.pages ?? 0) + 1 });
      }, () => {
        if (!valid) return;
        fail(version);
        timer = setTimeout(read, 15000);
      });
    };
    queueMicrotask(read);
    return () => { valid = false; clearTimeout(timer); };
  }, [sdk, version, retry, needed, current]);

  useEffect(() => {
    if (highlights || !current?.board.receipts.some(entry => entry.state === "queued" || entry.state === "sent")) return;
    const timer = setTimeout(() => save(null), 5000);
    return () => clearTimeout(timer);
  }, [current, highlights]);

  return {
    overview: overview.data,
    board: highlights ?? current?.board ?? null,
    historyBoard: history ? current?.board : undefined,
    loading: needed && !failed,
    error: failed ? "Couldn’t load the full history." : null,
    retry: () => { fail(null); refresh(n => n + 1); },
    more: current?.board.next && !needed ? () => request(current.pages + 1) : undefined,
  };
}
