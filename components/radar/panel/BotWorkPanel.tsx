import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/ui/icon";
import type { BotTasksBot, BotTasksData } from "@/lib/botTasks";
import { automationsHref } from "../automationsLink";
import { BotMenu } from "../BotMenu";
import { BotTopicList } from "../BotTopicList";
import { useTopicActions } from "../topicActions";
import { hasTopics, openTopic, openTopics, withoutListedDesks } from "@/lib/botTopics";
import { DeskHistory, usesDesks } from "../DeskHistory";
import { BotTaskFace } from "../BotsView";
import { botStyle } from "../bots";
import { ago } from "../elapsed";
import type { WorkerSnapshot } from "../useDispatchWorkers";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { usePanelWork } from "./usePanelWork";
import { PanelActionsReady } from "./PanelActionsReady";
import { DeskAskCard, TaskAskCard, type Navigate, type Park } from "./AskCard";
import { DoneSection } from "./DoneSection";
import type { StaleNote } from "../NeedsSummary";
import { StaleLine } from "../StaleLine";
import { panelModel, panelTally, type WorkItem } from "./panelModel";
import { Section } from "./Section";
import { GROUP_TITLE, type Group } from "./status";
import { StatusMark } from "./StatusMark";
import type { DetailContext } from "./taskDetail";
import { UpdatesSection } from "./UpdatesSection";
import { WorkRow } from "./WorkRow";

export interface PanelAnchor { x: number; y: number; rowCenter?: number; align?: "start" | "end" }

const PANEL_WIDTH = 400;
const EDGE = 12;
const PREFERRED_PANEL = 760;
const SETTLE_MS = 450;
const TALLY_MARK = { needs: "ask", updates: "update", stuck: "stuck", working: "working", waiting: "waiting", desks: "info", later: "later", done: "done" } as const;

function anchoredStyle(anchor: PanelAnchor): CSSProperties {
  const left = anchor.align === "end" ? anchor.x - PANEL_WIDTH : anchor.x;
  const bottom = window.innerHeight - EDGE;
  const wanted = Math.min(PREFERRED_PANEL, bottom - EDGE);
  const top = Math.max(EDGE, Math.min(anchor.y - 6, bottom - wanted));
  const caret = anchor.rowCenter !== undefined ? Math.min(Math.max(anchor.rowCenter - top, 24), bottom - top - 24) : undefined;
  return {
    position: "fixed",
    left: `clamp(${EDGE}px, ${left}px, calc(100vw - ${PANEL_WIDTH + EDGE}px))`,
    top: `${top}px`,
    maxHeight: `${bottom - top}px`,
    ...(caret !== undefined ? { "--caret-y": `${caret}px` } : {}),
  } as CSSProperties;
}

function trapTab(panel: HTMLElement, event: React.KeyboardEvent): void {
  const stops = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]'));
  const first = stops[0], last = stops.at(-1);
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}

export function BotWorkPanel({ summary, fleet, sidebarReady, yours, anchor, focusNeeds = false, focusGroup = null, fromItem = null, keyboard = false, snapshot, activeThreadId, isCompactViewport, now, scope, stale = null, onNavigate, onOpenDesk, onClose, onShowThreads, askerOf }: {
  summary: BotTasksBot; fleet: BotTasksData; sidebarReady: boolean; yours: readonly PluginSidebarThread[]; anchor?: PanelAnchor; stale?: StaleNote | null; askerOf?: (threadId: string) => string | undefined; focusNeeds?: boolean; focusGroup?: Group | null; fromItem?: string | null; keyboard?: boolean; snapshot: WorkerSnapshot; activeThreadId: string | null; isCompactViewport: boolean; now: number; scope?: string;
  onNavigate: Navigate; onOpenDesk?: Navigate; onClose: () => void; onShowThreads?: () => void;
}) {
  const { bot, canonicalLinks, detailStatus, retryDetail, actionsReady, originalOf } = usePanelWork(summary, fleet, sidebarReady);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const openingUntil = useRef(isCompactViewport ? performance.now() + SETTLE_MS : 0);
  const parkUntil = useRef(0);
  useEffect(() => {
    if (document.activeElement !== panel.current && panel.current?.contains(document.activeElement)) return;
    const from = fromItem ? panel.current?.querySelector<HTMLElement>(`[data-item="${CSS.escape(fromItem)}"]`) : null;
    const group = focusGroup ? body.current?.querySelector<HTMLElement>(`[data-group="${focusGroup}"]`) : null;
    from?.scrollIntoView({ block: "nearest" });
    group?.scrollIntoView({ block: "start" });
    const firstAsk = focusNeeds && keyboard ? (from ?? panel.current)?.querySelector<HTMLElement>(".panel-ask-question") : null;
    const firstInGroup = keyboard ? group?.querySelector<HTMLElement>(".panel-row button") : null;
    const target = firstAsk ?? firstInGroup;
    if (target) (target as HTMLElement & { focus(options: FocusOptions & { focusVisible?: boolean }): void }).focus({ preventScroll: true, focusVisible: true });
    else panel.current?.focus({ preventScroll: true });
  }, [focusNeeds, focusGroup, fromItem, keyboard]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.activeElement instanceof Node && panel.current?.contains(document.activeElement)) return;
      if (document.querySelector('[role="menu"], [role="listbox"]')) return;
      event.preventDefault();
      closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const settle = window.setTimeout(() => {
      const active = document.activeElement;
      const typing = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLElement && active.isContentEditable;
      if (!active || active === document.body || !panel.current?.contains(active) && !typing) panel.current?.focus({ preventScroll: true });
    }, SETTLE_MS + 50);
    return () => { document.removeEventListener("keydown", onKey); window.clearTimeout(settle); };
  }, []);
  useEffect(() => {
    if (!isCompactViewport) return;
    const elements = [document.documentElement, document.body, document.querySelector<HTMLElement>(".radar-list-body")].filter((node): node is HTMLElement => !!node);
    const previous = elements.map(node => node.style.overflow);
    elements.forEach(node => { node.style.overflow = "hidden"; });
    return () => elements.forEach((node, i) => { node.style.overflow = previous[i]!; });
  }, [isCompactViewport]);

  const model = panelModel({ bot, snapshot, now, yours, canonicalLinks });
  const topicActions = useTopicActions();
  const openTopicRows = openTopics(topicActions.visible(withoutListedDesks(bot.topics ?? [], bot.desks)));
  const showTopics = hasTopics(bot) && (openTopicRows.length > 0 || (bot.archivedTopicsCount ?? 0) > 0);
  const tally = panelTally(model);
  const context: DetailContext = { now, botName: bot.name, askerOf, originalOf };
  const openCount = model.asks.length + model.deskAsks.length + model.updates.length + model.stuck.length + model.working.length + model.waiting.length + model.desks.length + model.later.length + model.yours.length + openTopicRows.length;
  const lastDone = model.doneToday[0] ?? model.doneEarlier[0];
  const park: Park = (from, act) => {
    const holder = from.closest<HTMLElement>("[data-item]");
    const siblings = Array.from(holder?.parentElement?.querySelectorAll<HTMLElement>(":scope > [data-item]") ?? []);
    const at = holder ? siblings.indexOf(holder) : -1;
    const next = siblings[at + 1] ?? siblings[at - 1];
    parkUntil.current = performance.now() + SETTLE_MS;
    void act();
    requestAnimationFrame(() => ((next?.isConnected ? next.querySelector<HTMLElement>("button") : null) ?? panel.current)?.focus({ preventScroll: false }));
  };
  const jump = (group: Group) => body.current?.querySelector<HTMLElement>(`[data-group="${group}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" });
  const isCurrent = (item: WorkItem) => !!activeThreadId && (item.kind === "task" ? item.task.conversationThreadId === activeThreadId : item.kind === "desk" ? item.desk.threadId === activeThreadId : item.threadId === activeThreadId);
  const deskNavigate = onOpenDesk ?? onNavigate;
  const rows = (items: readonly WorkItem[]) => <ul className="panel-rows">{items.map(item => <WorkRow key={item.key} item={item} bot={bot} context={context} current={isCurrent(item)} onNavigate={onNavigate} onOpenDesk={deskNavigate} onPark={park} />)}</ul>;
  const workersNote = model.workers ? `${model.workers} ${model.workers === 1 ? "worker" : "workers"} running` : undefined;
  const workingAside = model.working.some(item => item.kind !== "task") ? `${model.working.length} active` : workersNote ?? model.working.length;
  const busy = (model.workers ?? 0) > 0 || model.chatting || model.working.length > 0;
  const anchored = anchor && !isCompactViewport;
  const quietLine = model.chatting ? "Nothing else is open."
    : lastDone ? `Last one finished ${ago(lastDone.at, now)}.`
    : "Ask for something in its chat and it shows up here.";

  return createPortal(<div className={`dispatch-overlay${isCompactViewport ? " dispatch-phone" : ""}${anchored ? " dispatch-anchored" : ""}`} data-bb-portaled-overlay="" data-bb-plugin={scope}
    onPointerDownCapture={() => { openingUntil.current = 0; }}
    onClickCapture={event => {
      const now = performance.now();
      if (now < parkUntil.current || event.detail > 0 && now < openingUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dispatch-panel" data-caret={anchored && anchor?.rowCenter !== undefined || undefined} style={{ "--bot-hue": botStyle(bot.key, bot.name).hue, ...(anchored ? anchoredStyle(anchor) : {}) } as CSSProperties} ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${bot.name}: tasks and desks`}
      onKeyDown={event => {
        if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) return;
        if (event.key === "Escape") { event.stopPropagation(); onClose(); }
        if (event.key === "Tab") trapTab(panel.current, event);
      }}>
      {isCompactViewport ? <button className="dispatch-grabber" aria-label="Close work panel" onClick={onClose} onPointerDown={event => { drag.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerUp={event => { if (drag.current !== null && event.clientY - drag.current > 50) onClose(); drag.current = null; }}><span /></button> : null}
      <header className="dispatch-panel-head">
        <span className="dispatch-panel-face"><BotTaskFace bot={bot} size={40} state={model.stuck.length ? "failed" : busy ? "working" : undefined} /></span>
        <div><h2>{bot.name}</h2></div>
        <button className="dispatch-close" aria-label={`Close ${bot.name}`} onClick={onClose}><Icon name="X" aria-hidden="true" /></button>
      </header>
      {tally.length ? <p className="panel-tally">{tally.map(part => <button key={part.group} type="button" className="panel-tally-part" data-group={part.group} title={`Jump to ${GROUP_TITLE[part.group]}`} onClick={() => jump(part.group)}><StatusMark mark={TALLY_MARK[part.group]} /><b>{part.count}</b> {part.label}</button>)}</p>
        : <p className="panel-tally panel-tally-quiet">{model.chatting ? "Replying in chat" : openTopicRows.length ? `${openTopicRows.length} ${openTopicRows.length === 1 ? "open topic" : "open topics"}` : "Nothing open"}</p>}
      {stale ? <StaleLine stale={stale} className="panel-stale" /> : null}
      <nav className="dispatch-panel-actions" aria-label={`${bot.name} actions`}>
        {activeThreadId === bot.coordinatorThreadId ? null : <button className="dispatch-chat-pill" onClick={() => onNavigate(bot.coordinatorThreadId)}><Icon name="MessageSquare" aria-hidden="true" />Chat</button>}
        <a className="dispatch-automations" href={automationsHref(bot.key)} onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) onClose(); }}><Icon name="Clock" aria-hidden="true" />Automations</a>
        <BotMenu thread={{ id: bot.coordinatorThreadId }} botName={bot.name} sheet={isCompactViewport} onShowThreads={() => { window.dispatchEvent(new Event("radar:show-all-threads")); onShowThreads?.(); }} onClose={onClose} />
      </nav>
      <PanelActionsReady.Provider value={actionsReady}><div className="dispatch-panel-body" ref={body}>
        {model.asks.length || model.deskAsks.length ? <Section group="needs" title={GROUP_TITLE.needs} aside={model.asks.length + model.deskAsks.length}>
          <div className="panel-asks">
            {model.asks.map(item => <TaskAskCard key={item.key} item={item} bot={bot} context={context} current={isCurrent(item)} from={item.key === fromItem} onNavigate={onNavigate} onPark={park} />)}
            {model.deskAsks.map(item => <DeskAskCard key={item.key} item={item} botKey={bot.key} botName={bot.name} now={now} current={isCurrent(item)} from={item.key === fromItem} onNavigate={onNavigate} onOpenDesk={deskNavigate} onPark={park} />)}
          </div>
        </Section> : null}
        <UpdatesSection botKey={bot.key} updates={model.updates} now={now} onNavigate={onNavigate} onOpenDesk={deskNavigate} onPark={park} />
        {model.stuck.length ? <Section group="stuck" title={GROUP_TITLE.stuck} aside={model.stuck.length}>{rows(model.stuck)}</Section> : null}
        {model.working.length ? <Section group="working" title={GROUP_TITLE.working} aside={workingAside}>{rows(model.working)}</Section> : null}
        {model.waiting.length ? <Section group="waiting" title={GROUP_TITLE.waiting} aside={model.waiting.length}>{rows(model.waiting)}</Section> : null}
        {model.desks.length ? <Section group="desks" title={GROUP_TITLE.desks} aside={model.desks.length}>{rows(model.desks)}</Section> : null}
        {model.yours.length ? <Section group="yours" title="Started by you" aside={model.yours.length}>{rows(model.yours)}</Section> : null}
        {model.later.length ? <Section group="later" title={GROUP_TITLE.later} aside={model.later.length}>{rows(model.later)}</Section> : null}
        {showTopics ? <Section group="topics" title="Topics" aside={openTopicRows.length || undefined}>
          <BotTopicList bot={bot} topics={openTopicRows} id={`work-panel-topics-${bot.key}`} activeThreadId={activeThreadId} now={now} actions={topicActions} onOpenTopic={topic => openTopic(topic, { thread: onNavigate, desk: deskNavigate })} />
        </Section> : null}
        {usesDesks(bot, canonicalLinks) ? <DeskHistory key={bot.key} bot={bot.key} onOpen={deskNavigate} /> : null}
        {openCount || detailStatus ? null : <p className="panel-quiet">{quietLine}</p>}
        {detailStatus === "error" && <p role="status">Couldn’t load work details. <button type="button" onClick={retryDetail}>Try again</button></p>}
        {detailStatus === "loading" && <p role="status">Loading work details…</p>}
        {!detailStatus && <DoneSection today={model.doneToday} earlier={model.doneEarlier} now={now} renderRows={rows} />}
      </div></PanelActionsReady.Provider>
    </div>
  </div>, document.body);
}
