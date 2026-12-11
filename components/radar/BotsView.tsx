import { Icon } from "@/components/ui/icon";
import type { LiveWaits } from "@/lib/bots/live";
import type { RosterBot } from "@/lib/bots/roster";
import { DispatchBoard } from "./DispatchBoard";

const SKELETON_ROWS = 7;

function BoardSkeleton() {
  return <div className="stage stage-skeleton" aria-busy="true">
    <div className="stage-needs-slot">
      <p className="rw-empty stage-checking" role="status"><Icon name="Clock" aria-hidden="true" />Checking for questions…</p>
    </div>
    <div className="stage-bots" aria-hidden="true">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => <div className="stage-row" data-skeleton="" key={index}><div className="stage-chat">
        <span className="stage-figure"><span className="stage-skel-face" /></span>
        <span className="stage-copy">
          <span className="stage-head"><span className="stage-skel-bar" data-w="name" /></span>
          <span className="stage-skel-bar" data-w="line" />
        </span>
      </div></div>)}
    </div>
  </div>;
}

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
  if (roster.length === 0 && status === "failing") {
    return <div className="radar-tasks-fallback" role="status">
      <p>Bots didn't load. Retrying automatically.</p>
      <button type="button" className="radar-tasks-fallback-action" onClick={onShowThreads}>Show threads</button>
    </div>;
  }
  if (roster.length === 0 && status === "loading") return <BoardSkeleton />;
  return <DispatchBoard roster={roster} live={live} activeThreadId={activeThreadId} isCompactViewport={isCompactViewport} now={now}
    onOpen={onOpen} onShowThreads={onShowThreads} />;
}
