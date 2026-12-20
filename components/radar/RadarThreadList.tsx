import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  experimental_lazy,
  experimental_useSidebarThreads,
  type PluginThreadListProps,
} from "@get-bb/plugin-sdk/app";
import { cn } from "@/lib/utils";
import { Icon, preloadExtendedIcons } from "@/components/ui/icon";
import { flushSync } from "react-dom";
import { atMessage, useRadarThreadActions } from "./threadActions";
import { useListSettings } from "./useListSettings";
import { BotsView } from "./BotsView";
import { CLOCK_STEP_MS, clockNow } from "./botLook";
import { AnswerDrafts } from "./needs/Drafts";
import { setCrewMotionEnabled } from "./crew/motion";
import { useBotRoster, useBotsLive, useWaits, waitingThreads } from "@/lib/bots/live";


void preloadExtendedIcons().catch(() => undefined);

const RadarThreadsList = experimental_lazy(() =>
  import("./RadarThreadsList").then((module) => ({ default: module.RadarThreadsList })),
);

export function RadarThreadList(props: PluginThreadListProps) {
  const { botsSwitch, motion } = useListSettings();
  useEffect(() => { setCrewMotionEnabled(motion); }, [motion]);
  return botsSwitch ? <RadarSwitchedList {...props} /> : <RadarThreadsList {...props} />;
}

function RadarSwitchedList(props: PluginThreadListProps) {
  const { activeThreadId, isCompactViewport, onNavigate: hostOnNavigate } = props;
  const [mode, setMode] = useState<"bots" | "threads">("bots");
  const sidebar = experimental_useSidebarThreads();
  const bots = mode === "bots";
  const roster = useBotRoster(bots);
  const { overview } = useBotsLive(bots);
  const waiting = useMemo(() => waitingThreads(sidebar.threads, roster), [sidebar.threads, roster]);
  const actions = useRadarThreadActions();
  const navigation = useRef(hostOnNavigate);
  useLayoutEffect(() => { navigation.current = hostOnNavigate; }, [hostOnNavigate]);
  const [now, setNow] = useState(clockNow);
  const live = useWaits({ enabled: bots, threads: waiting, now });
  useEffect(() => {
    let timer = 0;
    const tick = () => { setNow(clockNow()); timer = window.setTimeout(tick, CLOCK_STEP_MS - Date.now() % CLOCK_STEP_MS + 20); };
    timer = window.setTimeout(tick, CLOCK_STEP_MS - Date.now() % CLOCK_STEP_MS + 20);
    return () => clearTimeout(timer);
  }, []);
  const openThread = useCallback((threadId: string, messageSeq?: number) => {
    actions.open(threadId, atMessage(messageSeq));
    navigation.current();
  }, [actions]);
  const backButton = useRef<HTMLButtonElement>(null);
  const showThreads = useCallback(() => {
    flushSync(() => setMode("threads"));
    backButton.current?.focus();
  }, []);
  useEffect(() => {
    window.addEventListener("radar:show-all-threads", showThreads);
    return () => window.removeEventListener("radar:show-all-threads", showThreads);
  }, [showThreads]);
  const threadsQuery = useRef("");
  const keepQuery = useCallback((query: string) => { threadsQuery.current = query; }, []);
  return (
    <AnswerDrafts waits={live.waits}>
      <div className={cn("radar-list-shell", isCompactViewport && "radar-list-compact")} data-radar-mode={mode}>
        {mode === "threads" ? (
          <>
            <nav className="radar-all-threads-bar" aria-label="All threads">
              <button ref={backButton} type="button" className="radar-back-to-bots" onClick={() => setMode("bots")}>
                <Icon name="ChevronLeft" aria-hidden="true" />
                Bots
              </button>
              <span className="radar-all-threads-title">All threads</span>
            </nav>
            <RadarThreadsList {...props} everyThread initialQuery={threadsQuery.current} onQueryChange={keepQuery} />
          </>
        ) : (
          <div className={cn("radar-list", "radar-bots-list", isCompactViewport && "radar-list-compact")}>
            <div className="radar-list-body">
              <BotsView roster={roster} live={live} status={overview.status} activeThreadId={activeThreadId} isCompactViewport={isCompactViewport}
                now={now} onOpen={openThread} onShowThreads={showThreads} />
            </div>
          </div>
        )}
      </div>
    </AnswerDrafts>
  );
}
