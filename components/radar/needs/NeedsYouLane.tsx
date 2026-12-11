import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { LiveWaits } from "@/lib/bots/live";
import { WaitsList, type WaitsNavigation } from "./WaitsList";

export function laneCount(live: LiveWaits, waitingCount: number): number {
  return live.waits.count - live.waits.threads.length + waitingCount;
}

export function NeedsYouLane({ live, now, nav, waitingCount, waiting, open, onToggle }: {
  live: LiveWaits; now: number; nav: WaitsNavigation;
  waitingCount: number; waiting?: ReactNode;
  open: boolean; onToggle: () => void;
}) {
  const count = laneCount(live, waitingCount);
  if (count === 0 && live.waits.later.length === 0 && !live.stale) return null;
  return <section aria-label="Needs you" data-count={count}
    className={cn("radar-group radar-group-needs-you radar-needs-fold", open ? "radar-group-expanded" : "radar-group-collapsed")}>
    <div className="radar-group-header">
      <button type="button" className="radar-group-toggle" aria-expanded={open} onClick={onToggle}>
        <Icon name={open ? "ChevronDown" : "ChevronRight"} aria-hidden="true" className="radar-group-chevron" />
        <span className="radar-group-label">Needs you</span>
        {count ? <span className="radar-needs-fold-count"> · {count}</span> : null}
      </button>
    </div>
    {open ? <>
      <WaitsList live={live} now={now} nav={nav} heading={false} threadRows={false} outside={waitingCount} className="radar-needs-lane" />
      {waiting}
    </> : null}
  </section>;
}
