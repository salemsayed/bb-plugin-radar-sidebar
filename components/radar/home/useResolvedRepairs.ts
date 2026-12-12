import { useEffect, useState } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { browserHost, createPoller } from "@/lib/bots/poller";
import { confirmedRepairs, repairCandidates } from "@/lib/bots/repairs";
import type { BoardRow } from "../board";

export function useResolvedRepairs(rows: readonly BoardRow[], only?: string) {
  const sdk = useSdk();
  const key = JSON.stringify(repairCandidates(rows, only));
  const [checked, save] = useState<{ key: string; ids: Set<string> }>();
  useEffect(() => {
    const ids = (JSON.parse(key) as [string, number][]).map(([id]) => id);
    if (!ids.length) return;
    let active = true;
    let checking = false;
    const release = createPoller(browserHost(), () => {
      if (checking) return;
      checking = true;
      void confirmedRepairs(sdk, ids).then(result => {
        checking = false;
        if (active) save({ key, ids: result });
      });
    }, 30_000).hold();
    return () => { active = false; release(); };
  }, [sdk, key]);
  return checked?.key === key ? checked.ids : undefined;
}
