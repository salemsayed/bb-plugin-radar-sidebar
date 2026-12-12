import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { BotMenu } from "../BotMenu";
import { BotFace } from "../BotFace";
import { botStyle } from "../bots";
import type { BoardRow } from "../board";
import { BotWork } from "./BotWork";

export interface PanelAnchor { x: number; y: number; rowCenter?: number; align?: "start" | "end" }

const PANEL_WIDTH = 400;
const EDGE = 12;
const PREFERRED_PANEL = 760;
const SETTLE_MS = 450;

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
  const stops = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')).filter(node => node.getClientRects().length);
  const first = stops[0], last = stops.at(-1);
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last?.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
}

export function BotWorkPanel({ row, yours, anchor, keyboard = false, activeThreadId, isCompactViewport, now, scope, onNavigate, onClose, onShowThreads }: {
  row: BoardRow; yours: readonly PluginSidebarThread[]; anchor?: PanelAnchor; keyboard?: boolean; activeThreadId: string | null; isCompactViewport: boolean; now: number; scope?: string;
  onNavigate: (threadId: string, messageSeq?: number) => void; onClose: () => void; onShowThreads?: () => void;
}) {
  const { bot } = row;
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const openingUntil = useRef(isCompactViewport ? performance.now() + SETTLE_MS : 0);
  useEffect(() => {
    if (document.activeElement !== panel.current && panel.current?.contains(document.activeElement)) return;
    const first = keyboard ? panel.current?.querySelector<HTMLElement>(".rw-option, .rw-desk, .home-line") : null;
    if (first) (first as HTMLElement & { focus(options: FocusOptions & { focusVisible?: boolean }): void }).focus({ preventScroll: true, focusVisible: true });
    else panel.current?.focus({ preventScroll: true });
  }, [keyboard]);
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
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!isCompactViewport) return;
    const elements = [document.documentElement, document.body, document.querySelector<HTMLElement>(".radar-list-body")].filter((node): node is HTMLElement => !!node);
    const previous = elements.map(node => node.style.overflow);
    elements.forEach(node => { node.style.overflow = "hidden"; });
    return () => elements.forEach((node, i) => { node.style.overflow = previous[i]!; });
  }, [isCompactViewport]);
  const anchored = anchor && !isCompactViewport;
  return createPortal(<div className={`dispatch-overlay${isCompactViewport ? " dispatch-phone" : ""}${anchored ? " dispatch-anchored" : ""}`} data-bb-portaled-overlay="" data-bb-plugin={scope}
    onPointerDownCapture={() => { openingUntil.current = 0; }}
    onClickCapture={event => {
      if (event.detail > 0 && performance.now() < openingUntil.current) {
        event.preventDefault();
        event.stopPropagation();
      }
    }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dispatch-panel" data-caret={anchored && anchor?.rowCenter !== undefined || undefined} style={{ "--bot-hue": botStyle(bot.key, bot.name).hue, ...(anchored ? anchoredStyle(anchor) : {}) } as CSSProperties} ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${bot.name}: work and desks`}
      onKeyDown={event => {
        if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) return;
        if (event.key === "Escape") { event.stopPropagation(); onClose(); }
        if (event.key === "Tab") trapTab(panel.current, event);
      }}>
      {isCompactViewport ? <button className="dispatch-grabber" aria-label="Close work panel" onClick={onClose} onPointerDown={event => { drag.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); }} onPointerUp={event => { if (drag.current !== null && event.clientY - drag.current > 50) onClose(); drag.current = null; }}><span /></button> : null}
      <header className="dispatch-panel-head">
        <span className="dispatch-panel-face"><BotFace botKey={bot.key} name={bot.name} size={40} state={row.look.kind === "live" ? "working" : undefined} /></span>
        <div><h2>{bot.name}</h2></div>
        <button className="dispatch-close" aria-label={`Close ${bot.name}`} onClick={onClose}><Icon name="X" aria-hidden="true" /></button>
      </header>
      <nav className="dispatch-panel-actions" aria-label={`${bot.name} actions`}>
        {activeThreadId === bot.current ? null : <button className="dispatch-chat-pill" onClick={() => onNavigate(bot.current)}><Icon name="MessageSquare" aria-hidden="true" />Chat</button>}
        <BotMenu thread={{ id: bot.current }} botName={bot.name} sheet={isCompactViewport} onShowThreads={() => { window.dispatchEvent(new Event("radar:show-all-threads")); onShowThreads?.(); }} onClose={onClose} />
      </nav>
      <div className="dispatch-panel-body bot-work">
        <BotWork row={row} onExit={onClose} yours={yours} here={activeThreadId} now={now} onOpen={onNavigate} />
      </div>
    </div>
  </div>, document.body);
}
