import { BotWorkPanel, type PanelAnchor } from "./panel/BotWorkPanel";
import { PanelSelectionProvider, SelectedPanel, useSelectPanel } from "./panel/PanelSelection";
import { railAsks } from "./railAsks";
import { useVisibleSurface } from "@/lib/useVisibleSurface";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { experimental_useSidebarThreads, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { flushSync } from "react-dom";
import { asOf, useDeskPress, type DeskMenu } from "./BotsView";
import { botStyle, type RosterBot } from "./bots";
import { sentenceEnd } from "./displayText";
import { Icon } from "@/components/ui/icon";
import { NeedsSummary, boxAnswers, botMenuLabel, notNowLabel, type NeedItem } from "./NeedsSummary";
import { useGrowSlot, useTouchHold, useWatching } from "./useGrowSlot";
import { CollapsedBots } from "./CollapsedBots";
import { useRoving } from "./useRoving";
import { ThreadsSection } from "./ThreadsSection";
import { isRunningThread, shortAgo } from "./time";
import type { ActivityItem, RailActivity } from "@/lib/railActivity";
import { StageFace, type StagePose } from "./StageFace";
import { useRailHomeCurrent } from "./useRailHomeCurrent";
import { requestFill } from "@/lib/composerFill";
import { armAskStrip, clearAskStrip, currentAskStrip } from "@/lib/askStrip";
import { refreshBotRail, type BotRailState } from "./useBotRail";
import { notNow, useNotNow } from "@/lib/notNow";
import { NotNowToastView } from "./NotNowToast";

const BOT_PAGE = /\/plugins\/orchestrator-mode\/bots\/([a-z0-9-]+)\//;
function useBotPage(watch: boolean): string | null {
  const read = () => BOT_PAGE.exec(location.pathname)?.[1] ?? null;
  const [key, setKey] = useState(read);
  useEffect(() => {
    setKey(read());
    if (!watch) return;
    const timer = setInterval(() => setKey(read()), 800);
    return () => clearInterval(timer);
  }, [watch]);
  return watch ? key : null;
}


function panelAnchor(row: HTMLElement): PanelAnchor {
  const box = row.getBoundingClientRect();
  const side = row.closest(".stage")?.getBoundingClientRect().right ?? box.right;
  return { x: side + 8, y: box.top, rowCenter: box.top + box.height / 2 };
}

const OPENING_TIMEOUT_MS = 8000;
const STALE_AFTER_MS = 8000;

function StageRow({ bot, current, here, marked, opening, unread, needs, ask, activity, pose, replyAt, now, onChat, onAsk, onShowWork }: {
  bot: RosterBot; current: boolean; here: boolean; marked: boolean; opening: boolean; unread: boolean; needs: number;
  activity?: RailActivity; pose: StagePose; replyAt?: number; now: number; ask?: NeedItem;
  onChat: () => void; onAsk: (item: NeedItem, anchor: PanelAnchor) => void; onShowWork: (anchor: PanelAnchor, item?: string) => void;
}) {
  const panelOpen = useContext(SelectedPanel)?.key === bot.key;
  const press = useDeskPress();
  const name = bot.name;
  const reply = activity?.reply;
  const fallback = unread ? "Unread reply" : "";
  const sessionStatus = bot.rolloverBlocked ? "Handover blocked" : pose === "working" && activity?.work?.group !== "working" ? "Working in chat" : null;
  const spoken = [needs ? `${needs} for you` : "", unread ? "Unread reply" : "", reply, here ? "you are in one of its chats" : ""].filter(Boolean).join(", ");
  const tone = pose === "blocked" ? "blocked" : needs ? "ask" : pose === "working" ? "busy" : "calm";
  const row = (element: Element) => element.closest<HTMLElement>(".stage-row") ?? (element as HTMLElement);
  const [hover, setHover] = useState(false);
  return <div className="stage-row" data-bot={bot.key} data-tone={tone} data-kind={pose === "working" ? "live" : needs ? "ask" : "calm"} data-current={current || undefined} data-here={here && !current || undefined}
      data-opening={opening || undefined} data-unread={unread || undefined} data-needs={needs || undefined} data-hover={hover || undefined} data-panel={panelOpen || undefined}
      style={{ "--bot-hue": botStyle(bot.key, bot.name).hue } as CSSProperties} {...press}
      onPointerEnter={event => { if (event.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onContextMenu={event => {
        press.onContextMenu(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        onShowWork(panelAnchor(event.currentTarget));
      }}
      onKeyDown={event => {
        if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) {
          event.preventDefault();
          onShowWork(panelAnchor(event.currentTarget));
        }
      }}>
      <button type="button" className="stage-chat" data-rove={bot.key} data-thread-id={bot.current} aria-current={marked && (current || here) ? "page" : undefined} aria-busy={opening || undefined}
        aria-label={`${sentenceEnd([name, spoken].filter(Boolean).join(", "))} Open chat. Right arrow for tasks and settings`} aria-keyshortcuts="ArrowRight" onClick={onChat}>
        <span className="stage-figure">
          <StageFace botKey={bot.key} name={bot.name} pose={pose} bare />
        </span>
        <span className="stage-copy">
          <span className="stage-head">
            <b title={name}>{name}</b>
            {opening ? <span className="stage-opening" aria-hidden="true" />
              : <span className="stage-aside" aria-hidden="true">
                {replyAt ? <time className="stage-time" dateTime={new Date(replyAt).toISOString()} title={`Last activity: ${new Date(replyAt).toLocaleString()}`}>{shortAgo(replyAt, now)}</time> : null}
                {unread ? <span className="stage-unread-dot" title="New reply" /> : null}
              </span>}
          </span>
          {sessionStatus ? <span className="rail-chat-status">{sessionStatus}</span> : null}
          {reply || fallback ? <span className="rail-reply" title={reply ?? fallback} dir="auto">{reply ?? fallback}</span> : null}
        </span>
      </button>
      <button type="button" className="stage-more" tabIndex={-1} aria-haspopup="dialog" aria-expanded={panelOpen}
        aria-label={`Work. ${botMenuLabel(name, needs > 0)}`}
        title={`Open ${name} work`}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); onShowWork(panelAnchor(row(event.currentTarget))); }}>
        Work
      </button>
      {ask || activity?.blocker || activity?.work ? <div className="rail-actions">
        {ask ? <button type="button" className="rail-activity" data-group="needs" title={ask.what}
          onClick={event => onAsk(ask, panelAnchor(row(event.currentTarget)))}>
          <span>{needs > 1 ? `${needs} asks` : "Asks"}</span><bdi>{ask.what}</bdi>
        </button> : null}
        {[activity?.blocker, activity?.work].filter((item): item is ActivityItem => !!item).map(item =>
          <button type="button" className="rail-activity" data-group={item.group} key={item.key} title={`${item.status} · ${item.title}`}
            onClick={event => onShowWork(panelAnchor(row(event.currentTarget)), item.key)}>
            <span>{item.group === "stuck" ? "Blocked" : item.group === "waiting" ? "Waiting" : item.status}</span><bdi>{item.title}</bdi>
          </button>)}
      </div> : null}
    </div>;
}

function ownerOf(threadId: string, bots: readonly RosterBot[], threads: ReadonlyMap<string, PluginSidebarThread>): RosterBot | undefined {
  let id: string | null | undefined = threadId;
  for (let hop = 0; id && hop < 4; hop++) {
    const currentId: string = id;
    const bot = bots.find(bot => bot.current === currentId || bot.coordinatorIds?.includes(currentId) || bot.deskThreadIds?.includes(currentId));
    if (bot) return bot;
    const thread = threads.get(id);
    id = thread?.lifecycleOwnerThreadId ?? thread?.parentThreadId;
  }
  return undefined;
}

export function DispatchBoard(props: ComponentProps<typeof Board>) {
  return <PanelSelectionProvider><Board {...props} /></PanelSelectionProvider>;
}

function Board({ bots, state, activeThreadId, isCompactViewport, now, onOpen, onShowThreads, unreadChats }: {
  bots: RosterBot[]; state: BotRailState; activeThreadId: string | null; isCompactViewport: boolean; now: number; onOpen: (id: string, messageSeq?: number) => void; onShowThreads: () => void; deskMenu?: DeskMenu; unreadChats?: ReadonlySet<string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const feed = state.questions;
  const fresh = feed.status === "ready" && !feed.cached;
  const later = useNotNow();
  const { threads } = experimental_useSidebarThreads();
  const byId = useMemo(() => new Map(threads.map(thread => [thread.id, thread])), [threads]);
  const visible = useVisibleSurface(root);
  const select = useSelectPanel();
  const [opening, setOpening] = useState<string | null>(null);
  const [pointerIn, setPointerIn] = useState(false);
  const touchIn = useTouchHold(root);
  const watching = useWatching(visible);
  const slot = useRef<HTMLDivElement>(null);
  const slotInner = useRef<HTMLDivElement>(null);
  useGrowSlot(slot, slotInner);
  const [keysIn, setKeysIn] = useState(false);
  const [mountedAt] = useState(() => Date.now());
  const [slow, setSlow] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const inside = (target: EventTarget | null) => target instanceof Node && !!root.current?.contains(target);
  useEffect(() => {
    if (feed.status !== "loading") { setSlow(false); return; }
    const timer = setTimeout(() => setSlow(true), Math.max(0, STALE_AFTER_MS - (Date.now() - mountedAt)));
    return () => clearTimeout(timer);
  }, [feed.status, mountedAt]);
  useEffect(() => {
    if (!pointerIn) return;
    const check = (event: PointerEvent) => { if (!inside(event.target)) setPointerIn(false); };
    const away = () => setPointerIn(false);
    const blurred = () => setPointerIn(!!root.current?.matches(":hover"));
    document.addEventListener("pointermove", check, true);
    document.addEventListener("pointerdown", check, true);
    document.documentElement.addEventListener("pointerleave", away);
    window.addEventListener("blur", blurred);
    return () => {
      document.removeEventListener("pointermove", check, true);
      document.removeEventListener("pointerdown", check, true);
      document.documentElement.removeEventListener("pointerleave", away);
      window.removeEventListener("blur", blurred);
    };
  }, [pointerIn]);
  useEffect(() => { if (!later.toast) setPointerIn(value => value && !!root.current?.matches(":hover")); }, [later.toast]);
  useRailHomeCurrent(!!activeThreadId);
  useEffect(() => {
    if (!opening) return;
    if (opening === activeThreadId) { setOpening(null); return; }
    const timer = setTimeout(() => setOpening(null), OPENING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [opening, activeThreadId]);
  const pendingOpen = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useLayoutEffect(() => () => clearTimeout(pendingOpen.current), [activeThreadId]);
  const open = (id: string, messageSeq?: number) => {
    clearTimeout(pendingOpen.current);
    if (isCompactViewport) {
      if (id !== activeThreadId) setOpening(id);
    } else {
      setOpening(null);
      if (id !== activeThreadId) pendingOpen.current = setTimeout(() => setOpening(id), 120);
    }
    onOpen(id, messageSeq);
  };
  const openDeskOrThread = (id: string, messageSeq?: number) => {
    const detail = { threadId: id, handled: false };
    window.dispatchEvent(new CustomEvent("bb:orchestrator-mode:open-desk", { detail }));
    if (detail.handled) return;
    open(id, messageSeq);
  };
  const asks = railAsks(feed.data?.questions ?? [], bots, byId)
    .filter(item => !item.notNowKey || !later.pending(item.notNowKey)?.on);
  const showPanel = (key: string, desks: boolean, from: string | null = null) => (point: PanelAnchor) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scope = root.current?.closest("[data-bb-plugin]")?.getAttribute("data-bb-plugin") ?? undefined;
    select({ key, anchor: point, focusNeeds: desks, fromItem: from, keyboard: !!opener?.matches(":focus-visible"), opener, scope });
  };
  const currentKey = bots.find(b => b.current === activeThreadId)?.key ?? null;
  const pageKey = useBotPage(!activeThreadId);
  const hereKey = currentKey ?? (activeThreadId ? ownerOf(activeThreadId, bots, byId)?.key : pageKey);
  const needMarked = asks.some(item => item.threadId === activeThreadId);
  const unreachable = feed.status === "error" || feed.status === "missing" || feed.status === "loading" && slow;
  const retry = () => { setRetrying(true); void refreshBotRail().finally(() => setRetrying(false)); };
  const staleNote = { asOf: feed.data ? asOf(feed.data.observedAt, now) : "last check", retrying, onRetry: retry };
  const armItem = (item: NeedItem) => armAskStrip({ key: item.id, questionId: item.notNowKey, threadId: item.threadId, messageSeq: item.messageSeq, question: item.what, title: item.title, options: item.options ?? [], botName: item.botName, askedAt: item.at, ...(item.consequence ? { consequence: item.consequence } : {}), ...(item.recommended ? { recommended: item.recommended } : {}) });
  const roving = useRoving(list, { item: ".stage-chat", row: ".stage-row", side: ".stage-more", preferred: hereKey });
  const scope = root.current?.closest("[data-bb-plugin]")?.getAttribute("data-bb-plugin") ?? undefined;
  const openAsks = asks.flatMap(item => [item.id, item.notNowKey]).join("\n");
  useEffect(() => {
    const strip = currentAskStrip();
    if (strip && fresh && !openAsks.split("\n").includes(strip.questionId ?? strip.key)) clearAskStrip(strip.key);
  }, [openAsks, fresh]);
  const summaries = useMemo(() => new Map(state.summaries.data?.bots.map(row => [row.threadId, row])), [state.summaries.data]);
  const rows = bots.map(bot => {
    const activity = summaries.get(bot.current);
    const thread = byId.get(bot.current);
    const unread = !!unreadChats?.has(bot.current) && activeThreadId !== bot.current;
    const open = asks.filter(item => item.botKey === bot.key);
    const working = activity?.work?.group === "working" || !!thread && isRunningThread(thread);
    const pose: StagePose = activity?.blocker || bot.rolloverBlocked ? "blocked" : open.length ? "asking" : working ? "working" : unread ? "unread" : activity?.work?.group === "waiting" ? "waiting" : activity?.work?.group === "done" ? "done" : "idle";
    return { bot, activity, pose, unread, working, current: (opening ?? activeThreadId) === bot.current, here: !opening && hereKey === bot.key,
      needs: open.length, ask: open[0], replyAt: thread?.latestAttentionAt ?? activity?.replyAt ?? undefined };
  });
  const openAsk = (item: NeedItem, point: PanelAnchor) => {
    if (item.inPanel) { showPanel(item.botKey, true, item.panelKey)(point); return; }
    if (item.kind === "desk") { openDeskOrThread(item.threadId, item.messageSeq); return; }
    armItem(item);
    open(item.threadId, item.messageSeq);
  };
  return <div className="stage" ref={root}
    onPointerEnter={event => { if (event.pointerType === "mouse" && inside(event.target)) setPointerIn(true); }}
    onPointerLeave={() => setPointerIn(false)}
    onFocus={event => { if (inside(event.target)) setKeysIn((event.target as HTMLElement).matches(":focus-visible")); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setKeysIn(false); }}>
    <div className="stage-needs-slot" ref={slot}><div ref={slotInner}>
      <NeedsSummary bots={bots} asks={asks} hold={pointerIn || keysIn || touchIn} watching={watching} seen={visible} now={now} activeThreadId={activeThreadId} onOpen={(id, seq, item) => { if (item?.kind === "desk") { openDeskOrThread(id, seq); return; } if (item?.kind === "ask" && !item.state) armItem(item); open(id, seq); }}
        onAnswer={(item, label) => { armItem(item); requestFill(item.threadId, label, boxAnswers(item), true, item.id); open(item.threadId, item.messageSeq); }}
        checking={!fresh && !unreachable} cold={!feed.data}
        stale={unreachable ? staleNote : null}
        toast={later.toast}
        onMenu={(item, at) => { if (item.botKey) showPanel(item.botKey, true, item.panelKey)(panelAnchor(at)); }}
        onNotNow={item => { if (item.notNowKey) void notNow(item.notNowKey, notNowLabel(item)); }}
        parked={id => !!later.pending(id)?.on || !!feed.data?.questions.some(q => q.id === id && q.state === "later")} />
      </div>
    </div>
    <div className="stage-bots" role="list" aria-label="Bots" ref={list} onFocus={roving.onFocus} onKeyDown={event => {
      const first = list.current?.querySelector<HTMLElement>(".stage-chat");
      const above = Array.from(root.current?.querySelectorAll<HTMLElement>(".stage-needs-item") ?? []).at(-1);
      if (event.key === "ArrowUp" && above && event.target === first) { event.preventDefault(); above.focus(); return; }
      roving.onKeyDown(event);
    }}>
    {rows.map(({ bot, unread, current, here, needs, ask, activity, pose, replyAt }) =>
      <div role="listitem" key={bot.key}><StageRow bot={bot} current={current} here={here} marked={!needMarked} opening={opening === bot.current}
        unread={unread} needs={needs} ask={ask} activity={activity} pose={pose} replyAt={replyAt} now={now}
        onChat={() => open(bot.current)} onAsk={openAsk}
        onShowWork={(point, item) => showPanel(bot.key, !item && needs > 0, item)(point)} /></div>)}
    </div>
    {state.summaries.status === "error" || state.summaries.status === "missing" ? <button type="button" className="radar-threads-all" onClick={retry}>Work summaries unavailable · Retry</button> : null}
    <ThreadsSection bots={bots} activeThreadId={activeThreadId} now={now} onOpen={open} />
    <button type="button" className="radar-threads-all" onClick={onShowThreads}>All threads<Icon name="ChevronRight" aria-hidden="true" /></button>
    <CollapsedBots root={root} scope={scope} onOpen={open} onShowThreads={onShowThreads} bots={rows.map(({ bot, unread, current, here, needs, pose, working, activity, ask }) => ({
      key: bot.key, name: bot.name, pose, working, status: [ask?.what, activity?.blocker?.title, activity?.work?.title, activity?.reply].filter(Boolean).join(" · "), needs, unread, current, here, threadId: bot.current,
    }))} />
    <WorkPanel bots={bots} askerOf={threadId => ownerOf(threadId, bots, byId)?.name}
      activeThreadId={activeThreadId} isCompactViewport={isCompactViewport} now={now}
      onShowThreads={onShowThreads} onNavigate={open} onOpenDesk={openDeskOrThread} />
    <NotNowToastView toast={later.toast} scope={scope} />
  </div>;
}

function WorkPanel({ bots, onNavigate, onOpenDesk, ...props }: Omit<ComponentProps<typeof BotWorkPanel>, "identity" | "onClose"> & {
  bots: RosterBot[];
}) {
  const selected = useContext(SelectedPanel);
  const select = useSelectPanel();
  const summary = selected && bots.find(bot => bot.key === selected.key);
  useEffect(() => { if (selected && !summary) select(null); }, [selected, summary, select]);
  if (!selected || !summary) return null;
  const close = () => { select(null); selected.opener?.focus(); };
  const leave = (navigate: typeof onNavigate) => (id: string, seq?: number) => {
    flushSync(() => select(null));
    selected.opener?.focus();
    navigate(id, seq);
  };
  return <BotWorkPanel {...props} key={`${summary.key}:${selected.focusNeeds}:${selected.fromItem ?? ""}`} identity={summary} scope={selected.scope}
    anchor={selected.anchor} focusNeeds={selected.focusNeeds} fromItem={selected.fromItem} keyboard={selected.keyboard}
    onClose={close} onNavigate={leave(onNavigate)} onOpenDesk={leave(onOpenDesk ?? onNavigate)} />;
}
