import { HugeiconsIcon } from "@hugeicons/react";
import ListViewIcon from "@hugeicons/core-free-icons/ListViewIcon";
import GridViewIcon from "@hugeicons/core-free-icons/GridViewIcon";
import { AnswerDrafts } from "./needs/Drafts";
import { Home } from "./home/Home";
import type { PanelAnchor } from "./panel/BotWorkPanel";
import { PanelSelectionProvider, SelectedPanel, useSelectPanel } from "./panel/PanelSelection";
import { useThreadClaims } from "./useThreadClaims";
import { AllThreads, ThreadsSection, threadsSummary } from "./ThreadsSection";
import { memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { experimental_lazy, experimental_useSidebarThreads, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { flushSync } from "react-dom";
import type { LiveWaits } from "@/lib/bots/live";
import type { RosterBot } from "@/lib/bots/roster";
import { openRoute } from "@/lib/bots/route";
import { deskHref } from "@/lib/bots/words";
import { useDeskPress } from "./useDeskPress";
import { botStyle, shortBotName } from "./bots";
import { keepHyphens, sentenceEnd } from "./displayText";
import { Icon } from "@/components/ui/icon";
import { CollapsedBots } from "./CollapsedBots";
import { useRoving } from "./useRoving";
import { useBotGrid } from "./useBotGrid";
import { cellStyle, gridStyle } from "./botGrid";
import { textWidth } from "./textWidth";
import { StageFace, type StagePose } from "./StageFace";
import { TabCountLine, tabSummary } from "./TabCounts";
import { useRailHomeCurrent } from "./useRailHomeCurrent";
import type { RowLook } from "./botLook";
import { boardRows, ownerOf, type BoardRow } from "./board";
import { fitWords } from "./FitLines";
import { type WaitsNavigation } from "./needs/WaitsList";

const BotWorkPanel = experimental_lazy(() =>
  import("./panel/BotWorkPanel").then((module) => ({ default: module.BotWorkPanel })),
);

function panelAnchor(row: HTMLElement): PanelAnchor {
  const box = row.getBoundingClientRect();
  const side = row.closest(".stage")?.getBoundingClientRect().right ?? box.right;
  return { x: side + 8, y: box.top, rowCenter: box.top + box.height / 2 };
}

const OPENING_TIMEOUT_MS = 8000;

export function botMenuLabel(name: string, needs: boolean): string {
  return needs ? `What ${name} needs from you, its work and settings` : `${name}: work, desks and settings`;
}

function compactLabel(name: string): string {
  const short = shortBotName(name);
  return short === "Chief of Staff" ? "Chief" : short;
}

function StageRow({ bot, compact, look, face, current, here, marked, opening, unread, needs, onChat, onShowWork }: {
  bot: RosterBot; compact: boolean; look: RowLook; face: StagePose; current: boolean; here: boolean; marked: boolean; opening: boolean; unread: boolean; needs: number;
  onChat: () => void; onShowWork: (anchor: PanelAnchor) => void;
}) {
  const panelOpen = useContext(SelectedPanel)?.key === bot.key;
  const press = useDeskPress();
  const name = compact ? shortBotName(bot.name) : bot.name;
  const label = compact ? compactLabel(bot.name) : name;
  const full = look.ask ? `${look.line}: ${look.ask}` : [look.whole ?? look.line, look.extra].filter(Boolean).join(" · ");
  const when = look.time === "<1m" ? "last reply under a minute ago" : look.time ? `last reply ${look.time} ago` : "";
  const tabs = bot.tabCounts ? tabSummary(bot.tabCounts) : "";
  const spoken = [unread ? "new reply" : "", full, tabs, when, here ? "you are in one of its chats" : ""].filter(Boolean).join(", ");
  const row = (element: Element) => element.closest<HTMLElement>(".stage-row") ?? (element as HTMLElement);
  const [hover, setHover] = useState(false);
  return <div className="stage-row" data-bot={bot.key} data-tone={look.tone} data-kind={look.kind} data-current={current || undefined} data-here={here && !current || undefined}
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
      <button type="button" className="stage-chat" data-rove={bot.key} aria-current={marked && (current || here) ? "page" : undefined} aria-busy={opening || undefined}
        aria-label={`${name}: ${sentenceEnd(spoken)} Open chat. ${compact ? "Shift F10" : "Right arrow"} for its work and settings`} aria-keyshortcuts={compact ? "Shift+F10" : "ArrowRight"} title={tabs ? `${full}\n${tabs}` : full} onClick={onChat}>
        <span className="stage-figure">
          <StageFace botKey={bot.key} name={bot.name} pose={face} size={compact ? 36 : 88} bare />
        </span>
        <span className="stage-copy">
          <span className="stage-head">
            <b>{label}</b>
            {opening ? <span className="stage-opening" aria-hidden="true" />
              : <span className="stage-aside" aria-hidden="true">
                {look.time ? <span className="stage-time" title={look.timeTitle}>{look.time}</span> : null}
                {unread ? <span className="stage-unread-dot" title="New reply" /> : null}
              </span>}
          </span>
          {compact ? null : <FitLine look={look} />}
          {bot.tabCounts ? <TabCountLine counts={bot.tabCounts} compact={compact} /> : null}
        </span>
      </button>
      <button type="button" className="stage-more" tabIndex={-1} aria-haspopup="dialog" aria-expanded={panelOpen}
        aria-label={botMenuLabel(name, needs > 0)}
        title={botMenuLabel(name, needs > 0)}
        onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); onShowWork(panelAnchor(row(event.currentTarget))); }}>
        <Icon name="MoreHorizontal" aria-hidden="true" />
      </button>
    </div>;
}

const MARK_PX = 10;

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
      const room = box.clientWidth - (look.tone === "ask" || look.tone === "busy" ? MARK_PX : 0);
      const fits = (option: string) => textWidth(option, font) <= room;
      const whole = options.findIndex(option => !/\u2026$/.test(option) && fits(option));
      if (whole >= 0 || room <= 0) { setPick(Math.max(whole, 0)); setCut(null); return; }
      const plain = options.filter(option => !/\u2026$/.test(option));
      const narrowest = [...plain].sort((a, b) => textWidth(a, font) - textWidth(b, font))[0] ?? options[0]!;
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
  return <AnswerDrafts waits={props.live.waits}><PanelSelectionProvider><Board {...props} /></PanelSelectionProvider></AnswerDrafts>;
}

function Board({ roster, live, activeThreadId, isCompactViewport, now, onOpen, onShowThreads }: {
  roster: readonly RosterBot[]; live: LiveWaits; activeThreadId: string | null; isCompactViewport: boolean; now: number;
  onOpen: (id: string, messageSeq?: number) => void; onShowThreads: () => void;
}) {
  const [expanded, expand] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { threads } = experimental_useSidebarThreads();
  const byId = useMemo(() => new Map(threads.map(thread => [thread.id, thread])), [threads]);
  const select = useSelectPanel();
  const [opening, setOpening] = useState<string | null>(null);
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
  const nav: WaitsNavigation = { openThread: open, openDesk: desk => openRoute(deskHref(desk.id)) };
  const showPanel = (key: string) => (point: PanelAnchor) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const scope = root.current?.closest("[data-bb-plugin]")?.getAttribute("data-bb-plugin") ?? undefined;
    select({ key, anchor: point, keyboard: !!opener?.matches(":focus-visible"), opener, scope });
  };
  const rows = useMemo(() => boardRows({ roster, waits: live.waits, threads, now, activeThreadId }), [roster, live.waits, threads, now, activeThreadId]);
  const currentKey = roster.find(bot => bot.current === activeThreadId)?.key ?? null;
  const hereKey = currentKey ?? (activeThreadId ? ownerOf(activeThreadId, roster, byId) : null);
  const askers = useMemo(() => new Set(live.waits.groups.flatMap(group => group.rows.map(row => row.kind === "item" ? row.item.asker : row.desk.thread ?? ""))), [live.waits]);
  const needMarked = !!activeThreadId && askers.has(activeThreadId);
  const labels = useMemo(() => rows.map(row => compactLabel(row.bot.name)), [rows]);
  const grid = useBotGrid(list, labels, !expanded);
  const roving = useRoving(list, { item: ".stage-chat", row: ".stage-row", side: ".stage-more", preferred: hereKey, columns: expanded ? 0 : grid?.columns ?? 5 });
  const scope = root.current?.closest("[data-bb-plugin]")?.getAttribute("data-bb-plugin") ?? undefined;
  const loose = threadsSummary(claims.ready ? claims.loose : []);
  const collapsedThreads = { text: loose.text, tone: loose.needs ? "needs" as const : loose.failed ? "failed" as const : loose.loud ? "unread" as const : null, count: claims.ready ? claims.loose.length : null };
  const shown = rows.map(row => ({ ...row, current: opening ? opening === row.bot.current : activeThreadId === row.bot.current, here: !opening && hereKey === row.bot.key, needs: row.look.kind === "ask" ? live.waits.groups.find(group => group.bot.key === row.bot.key)?.rows.length ?? 0 : 0 }));
  return <div className="stage" ref={root}>
    <Home live={live} now={now} nav={nav} rows={rows} loose={claims.ready ? claims.loose : []}
      threads={!roster.length ? <AllThreads show={onShowThreads} /> : <ThreadsSection claims={claims} activeThreadId={activeThreadId} now={now} onOpen={open} onShowAll={onShowThreads} />}
      chats={<section className="home-chats">
        <header className="home-head">
          <h2>Chats</h2>
          <button type="button" className="home-tool" aria-expanded={expanded} aria-label={expanded ? "Compact chats" : "Show bot details and settings"}
            title={expanded ? "Compact chats" : "Bot details and settings"} onClick={() => expand(!expanded)}>
            <HugeiconsIcon icon={expanded ? GridViewIcon : ListViewIcon} aria-hidden="true" />
          </button>
        </header>
        <div className="stage-bots" data-compact={!expanded || undefined} role="list" aria-label="Bots" ref={list} style={grid ? gridStyle(grid) : undefined} onFocus={roving.onFocus} onKeyDown={roving.onKeyDown}>
          {shown.map(({ bot, unread, look, face, current, here, needs }, index) => <div role="listitem" key={bot.key} style={grid ? cellStyle(grid, index, shown.length) : undefined}>
            <StageRow compact={!expanded} bot={bot} look={look} face={face} current={current} here={here} marked={!needMarked} opening={opening === bot.current} unread={unread} needs={needs}
              onChat={() => open(bot.current)}
              onShowWork={showPanel(bot.key)} />
          </div>)}
        </div>
      </section>} />
    <CollapsedBots root={root} scope={scope} onOpen={open} threads={collapsedThreads} bots={shown.map(({ bot, unread, look, face, current, here, needs }) => ({
      key: bot.key, name: bot.name, pose: face, status: look.ask ? `${look.line}: ${look.ask}` : [look.whole ?? look.line, look.extra].filter(Boolean).join(" · "), needs, unread, working: look.tone === "busy", current, here, threadId: bot.current,
    }))} />
    <WorkPanel rows={rows} yours={claims.byBot} activeThreadId={activeThreadId} isCompactViewport={isCompactViewport} now={now}
      onShowThreads={onShowThreads} onNavigate={open} />
  </div>;
}

function WorkPanel({ rows, yours, onNavigate, ...props }: Omit<ComponentProps<typeof BotWorkPanel>, "row" | "yours" | "onClose" | "anchor" | "keyboard" | "scope"> & {
  rows: readonly BoardRow[];
  yours: Readonly<Record<string, readonly PluginSidebarThread[]>>;
}) {
  const selected = useContext(SelectedPanel);
  const select = useSelectPanel();
  const row = selected && rows.find(entry => entry.bot.key === selected.key);
  useEffect(() => { if (selected && !row) select(null); }, [selected, row, select]);
  if (!selected || !row) return null;
  const close = () => { select(null); selected.opener?.focus(); };
  const leave = (id: string, messageSeq?: number) => {
    flushSync(() => select(null));
    selected.opener?.focus();
    onNavigate(id, messageSeq);
  };
  return <BotWorkPanel {...props} key={row.bot.key} row={row} scope={selected.scope} yours={yours[row.bot.key] ?? []}
    anchor={selected.anchor} keyboard={selected.keyboard} onClose={close} onNavigate={leave} />;
}
