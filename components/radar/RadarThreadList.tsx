import { showMessage } from "@/lib/messageLink";
import { ComposerFill } from "./ComposerFill";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import {
  experimental_lazy,
  experimental_useSidebarThreads,
  type PluginThreadListProps,
} from "@get-bb/plugin-sdk/app";
import { cn } from "@/lib/utils";
import { Icon, preloadExtendedIcons } from "@/components/ui/icon";
import { flushSync } from "react-dom";
import { useRadarThreadActions } from "./threadActions";
import { useListSettings } from "./useListSettings";
import { BotsView } from "./BotsView";
import { BotDeskMenu } from "./BotDeskMenu";
import { useBotSidebar } from "./useBotTasks";
import { CLOCK_STEP_MS, clockNow } from "./stage";

export type { StatusFilter } from "./useListSettings";
export type { RowDragHandle } from "./RadarGroupList";

void preloadExtendedIcons().catch(() => undefined);

const RadarThreadsList = experimental_lazy(() =>
  import("./RadarThreadsList").then((module) => ({ default: module.RadarThreadsList })),
);

export function RadarThreadList(props: PluginThreadListProps) {
  const { botsSwitch } = useListSettings();
  return <><ComposerFill />{botsSwitch ? <RadarSwitchedList {...props} /> : <RadarThreadsList {...props} />}</>;
}

function RadarSwitchedList(props: PluginThreadListProps) {
  const { activeThreadId, isCompactViewport, onNavigate: hostOnNavigate } = props;
  const [mode, setMode] = useState<"bots" | "threads">("bots");
  const tasks = useBotSidebar(mode === "bots");
  const sidebar = experimental_useSidebarThreads();
  const unreadChats = useMemo(() => new Set(sidebar.threads.filter(thread => thread.isUnread).map(thread => thread.id)), [sidebar.threads]);
  const actions = useRadarThreadActions();
  const navigation = useRef(hostOnNavigate);
  useLayoutEffect(() => { navigation.current = hostOnNavigate; }, [hostOnNavigate]);
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    let timer = 0;
    const tick = () => { setNow(clockNow()); timer = window.setTimeout(tick, CLOCK_STEP_MS - Date.now() % CLOCK_STEP_MS + 20); };
    timer = window.setTimeout(tick, CLOCK_STEP_MS - Date.now() % CLOCK_STEP_MS + 20);
    return () => clearTimeout(timer);
  }, []);
  const openThread = useCallback((threadId: string, messageSeq?: number) => {
    actions.open(threadId);
    if (messageSeq !== undefined) showMessage(threadId, messageSeq);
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
            <BotsPane state={tasks} activeThreadId={activeThreadId} isCompactViewport={isCompactViewport}
              now={now} onOpen={openThread} onShowThreads={showThreads} unreadChats={unreadChats} />
          </div>
        </div>
      )}
    </div>
  );
}

function BotsPane(props: Omit<ComponentProps<typeof BotsView>, "deskMenu">) {
  // Each desk wears bb's thread menu for its bot's coordinator: long-press, right-click or its "⋯".
  return <BotsView {...props} deskMenu={BotDeskMenu} />;
}
