import type { PanelAnchor } from "./panel/BotWorkPanel";
import { PanelSelectionProvider, SelectedPanel, useSelectPanel } from "./panel/PanelSelection";
import { panelItemKey } from "./panel/fromItem";
import { useThreadClaims } from "./useThreadClaims";
import { ThreadsSection, threadsSummary } from "./ThreadsSection";
import { useVisibleSurface } from "@/lib/useVisibleSurface";
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { experimental_lazy, experimental_useSidebarThreads, useSdk, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { flushSync } from "react-dom";
import { needsYou, orderedBots, type BotTasksData, type BotTasksBot } from "@/lib/botTasks";
import { useDeskPress, type DeskMenu } from "./BotsView";
import { asOf } from "./taskLines";
import { botStyle } from "./bots";
import { keepHyphens, sentenceEnd } from "./displayText";
import { Icon } from "@/components/ui/icon";
import { useBotWorkers } from "./useDispatchWorkers";
import { NeedsSummary, askPlace, boxAnswers, botMenuLabel, needItems, notNowLabel, outsideItems, type NeedItem } from "./NeedsSummary";
import { useGrowSlot, useTouchHold, useWatching } from "./useGrowSlot";
import { CollapsedBots } from "./CollapsedBots";
import { useRoving } from "./useRoving";
import { StageFace } from "./StageFace";
import { useRailHomeCurrent } from "./useRailHomeCurrent";
import { needsCount, rowLook, sidebarUpdates, updatesLabel, type RowLook } from "./stage";
import type { Group } from "./panel/status";
import { fitWords } from "./FitLines";
import { noteOutcome, requestFill } from "@/lib/composerFill";
import { answerWorker } from "@/lib/workerAnswer";
import { armAskStrip, clearAskStrip, currentAskStrip } from "@/lib/askStrip";
import { refreshBotSidebar, type BotTasksState } from "./useBotTasks";
import { applyNotNow, notNow, useNotNow } from "@/lib/notNow";
import { applyUpdatesSeen, useUpdatesSeen } from "@/lib/updatesSeen";
import { NotNowToastView } from "./NotNowToast";
import { botOfThread, ownerOf } from "./threadOwner";
import { BotTopicList } from "./BotTopicList";
import { useTopicActions } from "./topicActions";
import { useTopicsCollapsed } from "./topicsCollapsed";
import { hasTopics, openTopic, openTopics, type BotTopicView } from "@/lib/botTopics";

const BotWorkPanel = experimental_lazy(() =>
  import("./panel/BotWorkPanel").then((module) => ({ default: module.BotWorkPanel })),
);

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

interface StageTopics { count: number; asks: boolean; expanded: boolean; controls: string; onToggle: () => void }

const OPENING_TIMEOUT_MS = 8000;
const STALE_AFTER_MS = 8000;

function StageRow({ bot, look, current, here, marked, opening, unread, needs, updates, topics, onChat, onShowWork, onShowUpdates }: {
  bot: BotTasksBot; look: RowLook; current: boolean; here: boolean; marked: boolean; opening: boolean; unread: boolean; needs: number; updates: number; topics?: StageTopics;
  onChat: () => void; onShowWork: (anchor: PanelAnchor) => void; onShowUpdates: (anchor: PanelAnchor) => void;
}) {
  const panelOpen = useContext(SelectedPanel)?.key === bot.key;
  const press = useDeskPress();
  const name = bot.name;
  const needsLabel = needs ? look.pose === "asking" && / for you$/.test(look.line) ? look.line : `${needs} ${needs === 1 ? "question" : "questions"} for you` : "";
  const full = look.ask ?? [look.whole ?? look.line, look.extra].filter(Boolean).join(" · ");
  const when = look.time === "<1m" ? "last reply under a minute ago" : look.time ? `last reply ${look.time} ago` : "";
  const updatesText = updates ? updatesLabel(updates) : "";
  const topicsText = topics?.count ? `${topics.count} open ${topics.count === 1 ? "topic" : "topics"}` : "";
  const spoken = [needsLabel, updatesText, topicsText, unread ? "new reply" : "", full, when, here ? "you are in one of its chats" : ""].filter(Boolean).join(", ");
  const row = (element: Element) => element.closest<HTMLElement>(".stage-row") ?? (element as HTMLElement);
  const [hover, setHover] = useState(false);
  return <div className="stage-row" data-bot={bot.key} data-tone={look.tone} data-kind={look.kind} data-current={current || undefined} data-here={here && !current || undefined}
      data-opening={opening || undefined} data-unread={unread || undefined} data-needs={needs || undefined} data-updates={updates || undefined} data-hover={hover || undefined} data-panel={panelOpen || undefined}
      data-topics={topics ? topics.expanded ? "open" : "closed" : undefined}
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
      <button type="button" className="stage-chat" data-rove={bot.key} aria-current={marked && (current || here) ? "page" : undefined} aria-busy={opening || undefined}
        aria-label={`${name}: ${sentenceEnd(spoken)} Open chat. Right arrow for tasks and settings`} aria-keyshortcuts="ArrowRight" title={full} onClick={onChat}>
        <span className="stage-figure">
          <StageFace botKey={bot.key} name={bot.name} pose={look.pose} bare />
        </span>
        <span className="stage-copy">
          <span className="stage-head">
            <b>{name}</b>
            {opening ? <span className="stage-opening" aria-hidden="true" />
              : <span className="stage-aside" aria-hidden="true">
                {look.time && !updates ? <span className="stage-time" title={look.timeTitle}>{look.time}</span> : null}
                {unread ? <span className="stage-unread-dot" title="New reply" /> : null}
              </span>}
            {updates ? <span className="stage-updates-room" aria-hidden="true">{updatesText}</span> : null}
          </span>
          <FitLine look={look} />
        </span>
      </button>
      <button type="button" className="stage-more" tabIndex={-1} aria-haspopup="dialog" aria-expanded={panelOpen}
        aria-label={botMenuLabel(name, needs > 0)}
        title={botMenuLabel(name, needs > 0)}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); onShowWork(panelAnchor(row(event.currentTarget))); }}>
        <Icon name="MoreHorizontal" aria-hidden="true" />
      </button>
      {updates ? <button type="button" className="stage-updates" tabIndex={-1} aria-haspopup="dialog" aria-label={`${name}: ${updatesText} you have not seen. Show them`} title="Show unseen updates"
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); onShowUpdates(panelAnchor(row(event.currentTarget))); }}>{updatesText}</button> : null}
      {topics ? <button type="button" className="stage-topics" tabIndex={-1} aria-expanded={topics.expanded} aria-controls={topics.expanded ? topics.controls : undefined}
        data-asks={topics.asks || undefined}
        aria-label={`${name}: ${topicsText || "no open topics"}. ${topics.expanded ? "Hide" : "Show"} topics`} title={topics.expanded ? "Hide topics" : "Show topics"}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); topics.onToggle(); }}>
        {topics.count ? <span className="stage-topics-count">{topics.count}</span> : null}
        <Icon name={topics.expanded ? "ChevronDown" : "ChevronRight"} aria-hidden="true" />
      </button> : null}
    </div>;
}

let lineCanvas: HTMLCanvasElement | null = null;
const MARK_PX = 10;

function lineWidth(text: string, font: string): number {
  lineCanvas ??= document.createElement("canvas");
  const context = lineCanvas.getContext("2d");
  if (!context) return text.length * 7;
  context.font = font;
  return Math.ceil(context.measureText(text).width);
}

const KEEP_WORD = /[\d#!@/\u2192]|^(?:no|not|never|without|un\w+)$/i;

export function shorterForms(line: string): string[] {
  const split = /^([^:]{2,24}:\s)(.+)$/.exec(line);
  const lead = split?.[1] ?? "";
  const words = (split?.[2] ?? line).split(" ");
  if (words.length < 3 || words.some(word => !/^[\p{L}'\u2019-]+$/u.test(word))) return [];
  if (words.length > 7) return [];
  const forms: { text: string; first: boolean }[] = [];
  const free = words.length - 1;
  for (let mask = 1; mask < 1 << free; mask++) {
    const kept = words.filter((word, i) => i === free || !(mask & 1 << i));
    const dropped = words.filter((word, i) => i < free && mask & 1 << i);
    if (kept.length < 2 || dropped.some(word => KEEP_WORD.test(word))) continue;
    const text = kept.join(" ");
    forms.push({ text: `${lead}${text[0]!.toUpperCase()}${text.slice(1)}`, first: !(mask & 1) });
  }
  return forms.sort((a, b) => b.text.length - a.text.length || Number(b.first) - Number(a.first)).map(form => form.text);
}

const FitLine = memo(function FitLine({ look }: { look: RowLook }) {
  const ref = useRef<HTMLSpanElement>(null);
  const options = useMemo(() => [look.line, ...(look.alts ?? [])], [look.line, look.alts]);
  const [pick, setPick] = useState(0);
  const [cut, setCut] = useState<string | null>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) { setPick(0); setCut(null); return; }
    const measure = () => {
      const style = getComputedStyle(box);
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const room = box.clientWidth - (look.tone === "ask" || look.tone === "busy" || look.tone === "blocked" ? MARK_PX : 0);
      const fits = (option: string) => lineWidth(option, font) <= room;
      const whole = options.findIndex(option => !/\u2026$/.test(option) && fits(option));
      if (whole >= 0 || room <= 0) { setPick(Math.max(whole, 0)); setCut(null); return; }
      const plain = options.filter(option => !/\u2026$/.test(option));
      const narrowest = [...plain].sort((a, b) => lineWidth(a, font) - lineWidth(b, font))[0] ?? options[0]!;
      const shorter = look.exact ? undefined : plain.flatMap(shorterForms).find(fits);
      if (shorter) { setCut(shorter); return; }
      if (look.bare && fits(look.bare)) { setCut(look.bare); return; }
      const at = options.findIndex(fits);
      setPick(at >= 0 ? at : 0);
      setCut(at >= 0 ? null : fitWords(narrowest, fits));
    };
    let measuredWidth: number | undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry || entry.contentRect.width === measuredWidth) return;
      measuredWidth = entry.contentRect.width;
      measure();
    });
    observer.observe(box);

    document.fonts?.addEventListener("loadingdone", measure);
    return () => { observer.disconnect(); document.fonts?.removeEventListener("loadingdone", measure); };
  }, [options, look.tone, look.exact, look.bare]);
  const said = look.whole ?? look.line;
  const shown = cut ?? options[pick] ?? look.line;
  return <span className="stage-line" ref={ref} title={shown !== said ? said : undefined}><bdi>{keepHyphens(shown)}</bdi></span>;
}, ({ look: previous }, { look: next }) =>
  previous.line === next.line && previous.whole === next.whole && previous.tone === next.tone
  && previous.exact === next.exact && previous.bare === next.bare
  && (previous.alts === next.alts || previous.alts?.length === next.alts?.length
    && previous.alts?.every((line, index) => line === next.alts?.[index]) === true));

export function DispatchBoard(props: ComponentProps<typeof Board>) {
  return <PanelSelectionProvider><Board {...props} /></PanelSelectionProvider>;
}

function Board({ data: raw, state, activeThreadId, isCompactViewport, now, onOpen, onShowThreads, unreadChats }: {
  data: BotTasksData; state: BotTasksState; activeThreadId: string | null; isCompactViewport: boolean; now: number; onOpen: (id: string, messageSeq?: number) => void; onShowThreads: () => void; deskMenu?: DeskMenu; unreadChats?: ReadonlySet<string>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const fresh = state.status !== "loading";
  const held = useRef<BotTasksData | null | undefined>(undefined);
  if (held.current === undefined) held.current = state.cached ? raw : null;
  if (fresh) held.current = null;
  const later = useNotNow();
  const sdk = useSdk();
  const seen = useUpdatesSeen(state.status === "ready" && !state.cached ? raw : null);
  const data = applyUpdatesSeen(applyNotNow(held.current ?? raw, later), seen);
  const { threads } = experimental_useSidebarThreads();
  const byId = useMemo(() => new Map(threads.map(thread => [thread.id, thread])), [threads]);
  const visible = useVisibleSurface(root);
  const snapshot = useBotWorkers(data, visible);
  const select = useSelectPanel();
  const topicActions = useTopicActions();
  const topicsFold = useTopicsCollapsed();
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
    if (state.status !== "loading") { setSlow(false); return; }
    const timer = setTimeout(() => setSlow(true), Math.max(0, STALE_AFTER_MS - (Date.now() - mountedAt)));
    return () => clearTimeout(timer);
  }, [state.status, mountedAt]);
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
  const claims = useThreadClaims();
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
  const threadNeeds = outsideItems(data, byId);
  const showPanel = (key: string, desks: boolean, from: string | null = null, group: Group | null = null) => (point: PanelAnchor) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scope = root.current?.closest("[data-bb-plugin]")?.getAttribute("data-bb-plugin") ?? undefined;
    select({ key, anchor: point, focusNeeds: desks, focusGroup: group, fromItem: from, keyboard: !!opener?.matches(":focus-visible"), opener, scope });
  };
  const currentKey = orderedBots(data).find(b => b.coordinatorThreadId === activeThreadId)?.key ?? null;
  const pageKey = useBotPage(!activeThreadId);
  const hereKey = currentKey ?? (activeThreadId ? ownerOf(activeThreadId, data, snapshot, byId) : pageKey && data.bots.some(b => b.key === pageKey) ? pageKey : null);
  const needMarked = !!activeThreadId && (data.bots.some(b => b.tasks.some(t => t.displayState === "needs" && askPlace(t, b.coordinatorThreadId).threadId === activeThreadId) || b.desks.some(d => needsYou(d) && (d.threadId ?? b.coordinatorThreadId) === activeThreadId)) || threadNeeds.some(item => item.threadId === activeThreadId));
  const unreachable = state.status === "error" || state.cached && state.status === "loading" && slow;
  const retry = () => { setRetrying(true); void refreshBotSidebar().finally(() => setRetrying(false)); };
  const staleNote = { asOf: asOf(data.observedAt, now), retrying, onRetry: retry };
  const armItem = (item: NeedItem) => armAskStrip({ key: item.id, questionId: item.notNowKey, threadId: item.threadId, messageSeq: item.messageSeq, question: item.fullQuestion ?? item.what, title: item.title, options: item.options ?? [], botName: item.botName, askedAt: item.at, ...(item.consequence ? { consequence: item.consequence } : {}), ...(item.recommended ? { recommended: item.recommended } : {}) });
  const topicRows = new Map(data.bots.filter(hasTopics).map(b => {
    const shown = openTopics(topicActions.visible(b.topics));
    const archived = b.archivedTopicsCount ?? 0;
    const expanded = topicsFold.expanded(b.key, shown.length > 0);
    return [b.key, { shown, expanded, stage: shown.length || archived ? {
      count: shown.length, asks: shown.some(t => t.state === "needs_you"), expanded, controls: `radar-topics-${b.key}`,
      onToggle: () => topicsFold.toggle(b.key, shown.length > 0),
    } satisfies StageTopics : undefined }];
  }));
  const activeTopic = !!activeThreadId && [...topicRows.values()].some(row => row.expanded && row.shown.some(t => t.threadId === activeThreadId));
  const onOpenTopic = (topic: BotTopicView) => openTopic(topic, { thread: id => open(id), desk: id => openDeskOrThread(id) });
  const roving = useRoving(list, { item: ".stage-chat, .bot-topic-open, .bot-topics-history", row: ".stage-row, .bot-topic, .bot-topics-history", side: ".stage-more, .stage-topics, .bot-topic-archive, .bot-topic-reopen", preferred: activeTopic ? `topic:${activeThreadId}` : hereKey });
  const scope = root.current?.closest("[data-bb-plugin]")?.getAttribute("data-bb-plugin") ?? undefined;
  const loose = threadsSummary(claims.ready ? claims.loose : []);
  const collapsedThreads = { text: loose.text, tone: loose.needs ? "needs" as const : loose.failed ? "failed" as const : loose.loud ? "unread" as const : null, count: claims.ready ? claims.loose.length : null };
  const openAsks = needItems(data).filter(item => item.kind === "ask").map(item => item.id).join("\n");
  useEffect(() => {
    const strip = currentAskStrip();
    if (strip && fresh && !openAsks.split("\n").includes(strip.key)) clearAskStrip(strip.key);
  }, [openAsks, fresh]);
  const rows = orderedBots(data).map(b => {
    const unread = !!unreadChats?.has(b.coordinatorThreadId) && activeThreadId !== b.coordinatorThreadId;
    const workers = snapshot.byBot[b.key] ?? [];
    const look = rowLook(b, { running: workers.length, runningTitle: workers[0]?.title, failedChecks: snapshot.failedChecks, chatting: snapshot.chat.has(b.key), unread, now, lastReply: byId.get(b.coordinatorThreadId)?.latestAttentionAt });
    const current = opening ? opening === b.coordinatorThreadId : activeThreadId === b.coordinatorThreadId;
    const needs = needsCount(b, data.tallies);
    return { bot: b, unread, look, current, here: !opening && hereKey === b.key, needs, updates: sidebarUpdates(b, needs) };
  });
  return <div className="stage" ref={root}
    onPointerEnter={event => { if (event.pointerType === "mouse" && inside(event.target)) setPointerIn(true); }}
    onPointerLeave={() => setPointerIn(false)}
    onFocus={event => { if (inside(event.target)) setKeysIn((event.target as HTMLElement).matches(":focus-visible")); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setKeysIn(false); }}>
    <div className="stage-needs-slot" ref={slot}><div ref={slotInner}>
      <NeedsSummary data={data} extra={threadNeeds} hold={pointerIn || keysIn || touchIn} watching={watching} seen={visible} now={now} activeThreadId={activeThreadId} onOpen={(id, seq, item) => { if (item?.kind === "desk") { openDeskOrThread(id, seq); return; } if (item?.kind === "ask" && !item.state) armItem(item); open(id, seq); }}
        onAnswer={(item, label) => {
          if (item.worker && item.notNowKey) {
            noteOutcome(item.id, label, "sending");
            answerWorker(sdk, item.notNowKey, label).then(() => noteOutcome(item.id, label, "sent"), () => noteOutcome(item.id, label, "failed"));
            return;
          }
          armItem(item); requestFill(item.threadId, label, boxAnswers(item), true, item.id); open(item.threadId, item.messageSeq);
        }}
        checking={!fresh && !unreachable} cold={!held.current}
        stale={unreachable ? staleNote : null}
        toast={later.toast}
        onMenu={(item, at) => { if (item.botKey) showPanel(item.botKey, true, panelItemKey(item.id))(panelAnchor(at)); }}
        onNotNow={item => { if (item.notNowKey) void notNow(item.notNowKey, notNowLabel(item)); }}
        parked={id => !!later.pending(id)?.on || data.questions.some(q => q.id === id && q.state === "later")} />
      </div>
    </div>
    <div className="stage-bots" role="list" aria-label="Bots" ref={list} onFocus={roving.onFocus} onKeyDown={event => {
      const first = list.current?.querySelector<HTMLElement>(".stage-chat");
      const above = Array.from(root.current?.querySelectorAll<HTMLElement>(".stage-needs-item") ?? []).at(-1);
      if (event.key === "ArrowUp" && above && event.target === first) { event.preventDefault(); above.focus(); return; }
      roving.onKeyDown(event);
    }}>
    {rows.map(({ bot: b, unread, look, current, here, needs, updates }) => {
      const topics = topicRows.get(b.key);
      return <div role="listitem" key={b.key}><StageRow bot={b} look={look} current={current} here={here} marked={!needMarked && !activeTopic} opening={opening === b.coordinatorThreadId} unread={unread} needs={needs} updates={updates}
        topics={topics?.stage}
        onChat={() => open(b.coordinatorThreadId)}
        onShowWork={showPanel(b.key, needs > 0)}
        onShowUpdates={showPanel(b.key, false, null, "updates")} />
        {topics?.stage && topics.expanded ? <BotTopicList bot={b} topics={topics.shown} id={topics.stage.controls} activeThreadId={activeThreadId} now={now} actions={topicActions} onOpenTopic={onOpenTopic} /> : null}
      </div>;
    })}
    </div>
    {data.notFiled.length ? <button className="dispatch-unfiled" onClick={onShowThreads}>{data.notFiled.length} not filed · All threads</button> : null}
    <ThreadsSection activeThreadId={activeThreadId} now={now} onOpen={open} onShowAll={onShowThreads} />
    <CollapsedBots root={root} scope={scope} onOpen={open} threads={collapsedThreads} bots={rows.map(({ bot: b, unread, look, current, here, needs }) => ({
      key: b.key, name: b.name, pose: look.pose, status: look.ask ?? [look.whole ?? look.line, look.extra].filter(Boolean).join(" · "), needs, unread, working: look.tone === "busy", current, here, threadId: b.coordinatorThreadId,
    }))} />
    <WorkPanel fleet={data} claimed={claims.byBot} sidebarReady={!state.cached && state.status === "ready"} stale={unreachable ? staleNote : null}
      askerOf={threadId => botOfThread(threadId, data, byId) ?? data.bots.find(b => b.key === ownerOf(threadId, data, snapshot, byId))?.name}
      snapshot={snapshot} activeThreadId={activeThreadId} isCompactViewport={isCompactViewport} now={now}
      onShowThreads={onShowThreads} onNavigate={open} onOpenDesk={openDeskOrThread} />
    <NotNowToastView toast={later.toast} scope={scope} />
  </div>;
}

function WorkPanel({ claimed, onNavigate, onOpenDesk, ...props }: Omit<ComponentProps<typeof BotWorkPanel>, "summary" | "yours" | "onClose"> & {
  claimed: Readonly<Record<string, readonly PluginSidebarThread[]>>;
}) {
  const selected = useContext(SelectedPanel);
  const select = useSelectPanel();
  const summary = selected && props.fleet.bots.find(bot => bot.key === selected.key);
  useEffect(() => { if (selected && !summary) select(null); }, [selected, summary, select]);
  if (!selected || !summary) return null;
  const close = () => { select(null); selected.opener?.focus(); };
  const leave = (navigate: typeof onNavigate) => (id: string, seq?: number) => {
    flushSync(() => select(null));
    selected.opener?.focus();
    navigate(id, seq);
  };
  return <BotWorkPanel {...props} key={`${summary.key}:${selected.focusNeeds}:${selected.focusGroup ?? ""}`} summary={summary} scope={selected.scope} yours={claimed[summary.key] ?? []}
    anchor={selected.anchor} focusNeeds={selected.focusNeeds} focusGroup={selected.focusGroup ?? null} fromItem={selected.fromItem} keyboard={selected.keyboard}
    onClose={close} onNavigate={leave(onNavigate)} onOpenDesk={leave(onOpenDesk ?? onNavigate)} />;
}
