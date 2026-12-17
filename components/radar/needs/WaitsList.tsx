import { useState } from "react";
import { useCardTapGuard } from "./useCardTapGuard";
import { HugeiconsIcon } from "@hugeicons/react";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import type { ItemWrite, Reminder } from "@/lib/bots/calls";
import { focusOf, inboxGroups, stackOf, type Picked } from "@/lib/bots/folds";
import type { LiveWaits } from "@/lib/bots/live";
import { opensAtPlace, opensWhereAsked } from "@/lib/bots/place";
import { headline } from "@/lib/bots/waits";
import type { DeskWaitRow, ItemRow, ThreadWaitRow, WaitGroup } from "@/lib/bots/waits";
import { clock, deskHref, plural, staleText } from "@/lib/bots/words";
import { BotFace, waitPose } from "../BotFace";
import { shortBotName } from "../bots";
import { DeskTitle } from "./DeskTitle";
import { ItemCard, type CardActions, type CardFold } from "./ItemCard";

export interface WaitsNavigation {
  openThread(threadId: string, messageSeq?: number): void;
  restored?(id: string): void;
  openDesk?(desk: DeskWaitRow["desk"]): void;
}

export function cardActions({ writing, run, place, undo }: LiveWaits, nav: WaitsNavigation) {
  return ({ id, item, desk }: ItemRow): CardActions => ({
    openDesk: desk && nav.openDesk ? () => nav.openDesk?.(desk) : undefined,
    busy: writing.busy.get(id),
    error: writing.errors.get(id),
    undo: undo ? () => { void undo(id); } : undefined,
    run: (action: ItemWrite, answer?: string, until?: Reminder) => {
      void run(id, action, answer, until, item).then(result => {
        if (action === "reopen" && result?.state === "open") nav.restored?.(result.id);
      });
    },
    openThread: opensAtPlace(place, nav.openThread, id),
    openAsked: opensWhereAsked(place, nav.openThread, id, item.asker),
  });
}

export function WaitsList({ live, now, nav, heading = true, groupHeads = true, threadRows = true, prioritize = false, laterStartsOpen = false, outside = 0, className }: {
  live: LiveWaits; now: number; nav: WaitsNavigation; heading?: boolean; groupHeads?: boolean; threadRows?: boolean; prioritize?: boolean; laterStartsOpen?: boolean; outside?: number; className?: string;
}) {
  const guard = useCardTapGuard();
  const { waits, stale, ready } = live;
  const [shown, setShown] = useState<ReadonlySet<string>>(() => new Set());
  const [parkedOpen, setParkedOpen] = useState(laterStartsOpen);
  const [laterOpen, setLaterOpen] = useState(laterStartsOpen);
  const [picked, setPicked] = useState<Picked>(null);
  const groups = prioritize ? inboxGroups(waits.groups) : waits.groups;
  const focus = focusOf(groups, picked);
  const foldFor = (id: string): CardFold | null => focus.folds ? { open: focus.open === id, toggle: () => setPicked({ id: focus.open === id ? null : id }) } : null;
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());
  const unfold = (bot: string) => setUnfolded(previous => {
    const next = new Set(previous);
    if (!next.delete(bot)) next.add(bot);
    return next;
  });
  const count = waits.count - (threadRows ? 0 : waits.threads.length);
  const actionsFor = cardActions(live, nav);
  const reveal = (id: string) => setShown(previous => new Set(previous).add(id));
  const empty = count + outside === 0;
  const owesOnly = groupHeads ? waits.groups.filter(group => group.rows.length === 0 && group.owes > 0) : [];
  return <section onClickCapture={guard} className={cn("rw-list", className)} aria-label="Needs you" data-count={count}>
    {heading ? <h2 className="rw-title">
      <span>Needs you</span>
      {count ? <b className="rw-count">{count}</b> : null}
    </h2> : null}
    {stale ? <p className="rw-stale" role="status"><Icon name="Clock" aria-hidden="true" />{staleText(stale.since, now)}</p> : null}
    {!ready && !stale ? <p className="rw-empty" role="status">{live.checking ?? "Checking for questions…"}</p> : null}
    {empty && ready && !stale ? <p className="rw-empty" role="status">No decisions waiting.</p> : null}
    {groups.filter(group => group.rows.length > 0).map(group => <BotGroup key={group.bot.key} group={group} head={groupHeads} now={now} nav={nav} shown={shown} onReveal={reveal} actionsFor={actionsFor} foldFor={foldFor}
      openId={focus.open} unfolded={unfolded.has(group.bot.key)} onUnfold={() => unfold(group.bot.key)} />)}
    {threadRows && waits.threads.length ? <section className="rw-bot" data-bot="threads" aria-label="Threads waiting on you">
      <header className="rw-bot-head"><b>Threads</b></header>
      <ol className="rw-rows">
        {waits.threads.map(row => <ThreadRow key={row.id} row={row} now={now} nav={nav} />)}
      </ol>
    </section> : null}
    {owesOnly.length ? <p className="rw-owes-all">
      {"Handoffs between bots: "}
      {owesOnly.map((group, index) => <span key={group.bot.key}>{index ? " · " : ""}{`${shortBotName(group.bot.name)} ${group.owes}`}</span>)}
    </p> : null}
    <LaterFold rows={waits.later.filter(row => row.item.laterUntil === null)} open={parkedOpen} onToggle={() => setParkedOpen(value => !value)} now={now} shown={shown} onReveal={reveal} actionsFor={actionsFor} />
    {waits.later.length ? <LaterFold rows={waits.later.filter(row => row.item.laterUntil !== null)} open={laterOpen} onToggle={() => setLaterOpen(value => !value)} now={now} shown={shown} onReveal={reveal} actionsFor={actionsFor} /> : null}
  </section>;
}

function BotGroup({ group, head, now, nav, shown, onReveal, actionsFor, foldFor, openId, unfolded, onUnfold }: {
  group: WaitGroup; head: boolean; now: number; nav: WaitsNavigation; shown: ReadonlySet<string>; onReveal: (id: string) => void;
  actionsFor: (row: ItemRow) => CardActions; foldFor: (id: string) => CardFold | null;
  openId: string | null; unfolded: boolean; onUnfold: () => void;
}) {
  const { bot } = group;
  const name = shortBotName(bot.name);
  const stack = stackOf(group.rows, openId, unfolded);
  return <section className="rw-bot" data-bot={bot.key} aria-label={`${name}: ${plural(group.rows.length, "waits on you", "wait on you")}`}>
    {head ? <header className="rw-bot-head">
      <BotFace botKey={bot.key} name={bot.name} pose={waitPose(group.rows)} size={16} />
      <b>{name}</b>
      {group.owes ? <span className="rw-owes" title="Asks from other bots this bot has not answered yet">{plural(group.owes, "handoff", "handoffs")} from bots</span> : null}
    </header> : null}
    <ol className="rw-rows">
      {stack.rows.map(row => <li key={row.id} className="rw-item" data-row={row.kind} data-held={row.kind === "item" && row.hold ? "" : undefined}>
        {row.kind === "item"
          ? <ItemCard row={row} now={now} hidden={bot.private && !shown.has(row.id)} fold={foldFor(row.id)} onReveal={() => onReveal(row.id)} actions={actionsFor(row)} />
          : <DeskRow row={row} now={now} nav={nav} />}
      </li>)}
    </ol>
    {stack.folds ? <button type="button" className="rw-more" aria-expanded={unfolded} onClick={onUnfold}>
      <span>{unfolded ? "Show fewer" : `${stack.more} more`}</span>
      <Icon name="ChevronDown" aria-hidden="true" />
    </button> : null}
  </section>;
}

function DeskRow({ row, now, nav }: { row: DeskWaitRow; now: number; nav: WaitsNavigation }) {
  const { desk } = row;
  return <a className="rw-desk" href={deskHref(desk.id)} onClick={event => {
    if (!nav.openDesk || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    nav.openDesk(desk);
  }}>
    <span className="rw-desk-tag">Desk</span>
    <span className="rw-desk-text">
      <DeskTitle title={row.bot.private ? "Private desk" : desk.title} />
      {!row.bot.private && desk.summary ? <bdi dir="auto" className="rw-desk-summary">{desk.summary}</bdi> : null}
    </span>
    <time className="rw-time">{clock(desk.updatedAt, now)}</time>
  </a>;
}

function ThreadRow({ row, now, nav }: { row: ThreadWaitRow; now: number; nav: WaitsNavigation }) {
  return <li className="rw-item" data-row="thread">
    <button type="button" className="rw-thread" onClick={() => nav.openThread(row.threadId)}>
      <span className="rw-dot" aria-hidden="true" />
      <span className="rw-row-text">
        <span className="rw-row-title"><bdi dir="auto">{row.title}</bdi></span>
        <span className="rw-row-state">Waiting for your answer</span>
      </span>
      <time className="rw-time">{clock(row.at, now)}</time>
    </button>
  </li>;
}

function LaterFold({ rows, open, onToggle, now, shown, onReveal, actionsFor }: {
  rows: readonly ItemRow[]; open: boolean; onToggle: () => void; now: number; shown: ReadonlySet<string>; onReveal: (id: string) => void; actionsFor: (row: ItemRow) => CardActions;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [query, search] = useState("");
  const [review, setReview] = useState(false);
  const [cursor, select] = useState(0);
  if (!rows.length) return null;
  const term = query.trim().toLocaleLowerCase();
  const matches = term ? rows.filter(row => {
    const words = row.bot.private && !shown.has(row.id) ? "" : headline(row.item, 12000);
    return (row.bot.name + " " + words).toLocaleLowerCase().includes(term);
  }) : rows;
  const index = Math.max(0, Math.min(cursor, matches.length - 1));
  const visible = review ? matches.slice(index, index + 1) : matches;
  const next = rows.find(row => row.item.laterUntil !== null)?.item.laterUntil ?? null;
  return <div className="rw-later">
    <button type="button" className="rw-later-toggle" aria-expanded={open} onClick={onToggle}>
      <HugeiconsIcon icon={Clock01Icon} aria-hidden="true" />
      <span>{next === null ? "Parked · no reminder" : "Later"} · {rows.length}{next !== null ? ` · next back ${clock(next, now)}` : ""}</span>
      <Icon name="ChevronDown" aria-hidden="true" />
    </button>
    {open ? <>
      {rows.length > 1 || review || query ? <div className="rw-review">
        <input type="search" className="rw-input" value={query} dir="auto" aria-label={next === null ? "Search parked items" : "Search Later"} placeholder="Find a question or bot"
          onChange={event => { search(event.target.value); select(0); }} />
        <button type="button" className="rw-link" aria-pressed={review} onClick={() => { setReview(!review); select(0); }}>{review ? "List" : "One at a time"}</button>
        {review && matches.length ? <div className="rw-review-step">
          <button type="button" className="rw-link" disabled={index === 0} onClick={() => select(index - 1)}>Previous</button>
          <span aria-live="polite">{index + 1} of {matches.length}</span>
          <button type="button" className="rw-link" disabled={index === matches.length - 1} onClick={() => select(index + 1)}>Next</button>
        </div> : null}
      </div> : null}
      {!matches.length ? <p className="rw-empty" role="status">No matches.</p> : null}
      <ol className="rw-rows" aria-label={next === null ? "Parked" : "Later"}>
      {visible.map(row => <li key={row.id} className="rw-item" data-row="later">
        <ItemCard row={row} now={now} hidden={row.bot.private && !shown.has(row.id)} onReveal={() => onReveal(row.id)} actions={actionsFor(row)}
          fold={review ? null : { open: picked === row.id, toggle: () => setPicked(current => current === row.id ? null : row.id) }} />
      </li>)}
    </ol></> : null}
  </div>;
}
