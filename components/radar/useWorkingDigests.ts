import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { WorkingDigest, workingRpcContract } from "@/lib/workingDigest";

const REFRESH_MS = 6_000;

// Last answers survive the card closing, so a second peek paints at once.
const remembered = new Map<string, WorkingDigest>();

/** Server-side digests for the working threads, refreshed while the peek is open. */
export function useWorkingDigests(threadIds: readonly string[]): ReadonlyMap<string, WorkingDigest> {
  const rpc = useRpc<typeof workingRpcContract>();
  const [digests, setDigests] = useState<ReadonlyMap<string, WorkingDigest>>(
    () => new Map(threadIds.flatMap((id) => (remembered.has(id) ? [[id, remembered.get(id)!]] : []))),
  );
  const key = threadIds.join("|");
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    let loading = false;
    const load = () => {
      if (loading || document.visibilityState === "hidden") return;
      loading = true;
      rpc.call("working_digest", { threadIds: key.split("|").slice(0, 12) }).then((result) => {
        if (cancelled) return;
        for (const digest of result.digests) remembered.set(digest.threadId, digest);
        setDigests(new Map(result.digests.map((digest) => [digest.threadId, digest])));
      }).catch(() => {
        if (!cancelled) setDigests(new Map());
      }).finally(() => {
        loading = false;
      });
    };
    load();
    document.addEventListener("visibilitychange", load);
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [rpc, key]);
  return digests;
}
