import type { LiveWaits } from "@/lib/bots/live";
import type { RosterBot } from "@/lib/bots/roster";
import { DispatchBoard } from "./DispatchBoard";

export type BotsStatus = "loading" | "ready" | "failing" | "absent";

export function BotsView({ roster, live, status, activeThreadId, isCompactViewport, now, onOpen, onShowThreads }: {
  roster: readonly RosterBot[];
  live: LiveWaits;
  status: BotsStatus;
  activeThreadId: string | null;
  isCompactViewport: boolean;
  now: number;
  onOpen: (threadId: string, messageSeq?: number) => void;
  onShowThreads: () => void;
}) {
  if (roster.length === 0 && status === "absent") {
    return <div className="radar-tasks-fallback" role="status">
      <p>The bots plugin is not installed on this server.</p>
      <button type="button" className="radar-tasks-fallback-action" onClick={onShowThreads}>Show threads</button>
    </div>;
  }
  return <DispatchBoard roster={roster} live={live} activeThreadId={activeThreadId} isCompactViewport={isCompactViewport} now={now}
    onOpen={onOpen} onShowThreads={onShowThreads} />;
}
