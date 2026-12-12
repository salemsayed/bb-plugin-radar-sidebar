import { useEffect, useState } from "react";
import { useReveal } from "./useReveal";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import Clock01Icon from "@hugeicons/core-free-icons/Clock01Icon";
import { reviewState, reviewTitle, type ReviewRow } from "@/lib/bots/home";
import { refreshInbox, type LiveWaits } from "@/lib/bots/live";
import { openRoute, plainClick } from "@/lib/bots/route";
import { clock, deskHref, offersDone, staleText } from "@/lib/bots/words";
import type { ItemRow } from "@/lib/bots/waits";
import { BotFace } from "../BotFace";
import { shortBotName } from "../bots";
import { Dismiss, ItemCard, ItemSwipe } from "../needs/ItemCard";
import { replyDeadline } from "../needs/reminder";
import { JobHistory } from "./JobHistory";
import { ParkedContext } from "./ParkedContext";
import { DeskTitle } from "../needs/DeskTitle";
import { cardActions, type WaitsNavigation } from "../needs/WaitsList";

export interface ReviewContext {
  live: LiveWaits;
  now: number;
  nav: WaitsNavigation;
}

function RowLabel({ row, now }: { row: ReviewRow; now: number }) {
  const title = reviewTitle(row);
  const owner = "bot" in row ? shortBotName(row.bot.name) : null;
  const review = row.kind === "item" && !row.bot.private ? row.review : undefined;
  const note = row.kind === "item" && row.item.laterUntil ? replyDeadline(row.item, now, row.bot.private) ?? "Scheduled " + clock(row.item.laterUntil, now) :
    row.kind === "desk" && !row.bot.private && row.desk.summary ? row.desk.summary : reviewState(row);
  return <>
    {"bot" in row ? <BotFace botKey={row.bot.key} name={row.bot.name} size={24} /> : null}
    <span className="home-line-body">
      {row.kind === "desk" ? <DeskTitle title={title} /> : <bdi dir="auto">{title}</bdi>}
      {review ? <small className="home-reason" dir="auto">
        <span className="sr-only">{owner} · </span>{review.detail}
      </small> : <small>{owner ? <b>{owner}</b> : null}<span dir="auto">{note}</span></small>}
    </span>
  </>;
}

function Destination({ row, context }: { row: Exclude<ReviewRow, ItemRow>; context: ReviewContext }) {
  const body = <><RowLabel row={row} now={context.now} /><HugeiconsIcon icon={ArrowUpRight01Icon} aria-hidden="true" /></>;
  if (row.kind === "thread") return <button type="button" className="home-line" onClick={() => context.nav.openThread(row.threadId)}>{body}</button>;
  const href = row.kind === "desk" ? deskHref(row.desk.id) : "/plugins/desks/desks/rules";
  return <a className="home-line rw-desk" href={href} onClick={event => {
    if (!plainClick(event)) return;
    event.preventDefault();
    if (row.kind === "desk" && context.nav.openDesk) context.nav.openDesk(row.desk);
    else openRoute(href);
  }}>{body}</a>;
}

function Decision({ row, context, close }: { row: ItemRow; context: ReviewContext; close?: () => void }) {
  const [shown, reveal] = useState(false);
  const actions = cardActions(context.live, context.nav)(row);
  const card = <ItemCard row={row} now={context.now} actions={actions}
    history={row.job ? <JobHistory key={row.job.id} row={row.job} now={context.now} open={context.nav.openThread} /> : null}
    hidden={row.bot.private && !shown} onReveal={() => reveal(true)} fold={close ? { open: true, toggle: close } : null} />;
  return row.review && !row.bot.private
    ? <ParkedContext review={row.review} now={context.now} open={context.nav.openThread} close={close}
        dismiss={<Dismiss actions={actions} />} error={actions.error}>{card}</ParkedContext>
    : card;
}

export function ReviewLine({ row, context, open, onPick, close }: {
  row: ReviewRow; context: ReviewContext; open: boolean; onPick: () => void; close?: () => void;
}) {
  const { live, now, nav } = context;
  const action = row.kind === "item" ? cardActions(live, nav)(row) : null;
  const entry = useReveal(open && !!close);
  const preview = row.kind === "item" && !open && !row.hold && row.item.state !== "withdrawn";
  const tick = row.kind === "item" && offersDone(row.item) && !row.bot.private;
  return <div ref={entry} className="rw-item" data-row={row.kind === "item" && row.item.state === "later" ? "later" : row.kind} data-review={row.id}>
    {row.kind !== "item" ? <Destination row={row} context={context} />
      : preview && action ? <>
        <ItemSwipe item={row.item} hidden={row.bot.private} actions={action}>
          <button type="button" className="home-line" data-noted={row.review ? true : undefined} onClick={onPick} aria-expanded={false}>
            <RowLabel row={row} now={now} />
            {!tick ? <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" /> : null}
          </button>
          {tick ? <button type="button" className="home-tool" disabled={!!action.busy} aria-label={"Done: " + reviewTitle(row)} onClick={() => action.run("seen")}>
            <HugeiconsIcon icon={CheckmarkCircle02Icon} aria-hidden="true" />
          </button> : null}
        </ItemSwipe>
        {action.error ? <span className="rw-note" role="alert">{action.error}</span> : null}
      </> : <Decision key={row.id} context={context} row={row} close={close} />}
  </div>;
}

export function Pager({ cursor, count, pick }: { cursor: number; count: number; pick: (at: number) => void }) {
  return <div className="home-pager">
    <button type="button" className="home-tool" disabled={cursor === 0} onClick={() => pick(cursor - 1)} aria-label="Previous">
      <HugeiconsIcon icon={ArrowLeft01Icon} aria-hidden="true" />
    </button>
    <button type="button" className="home-tool" disabled={cursor === count - 1} onClick={() => pick(cursor + 1)} aria-label="Next">
      <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" />
    </button>
  </div>;
}

export function Review({ rows, context, saved = false, focus, onFocus, onJump }: {
  rows: ReviewRow[]; context: ReviewContext; saved?: boolean;
  focus: string | null; onFocus: (id: string | null) => void; onJump: (id: string) => void;
}) {
  const [list, setList] = useState(false);
  const [index, setIndex] = useState(0);
  const selected = rows.findIndex(row => row.id === focus);
  const cursor = selected >= 0 ? selected : Math.min(index, rows.length - 1);
  const current = rows[cursor];
  const count = rows.length;
  const many = count > 1;
  const showList = many && list && selected < 0;
  useEffect(() => {
    if (!current || showList || current.id === focus) return;
    onFocus(current.id);
  }, [current, showList, focus, onFocus]);
  const pick = (at: number) => {
    setIndex(at);
    const select = showList ? onJump : onFocus;
    select(rows[at]!.id);
    setList(false);
  };
  const toggle = () => {
    if (showList) pick(cursor);
    else { onFocus(null); setList(true); }
  };
  if (!current) return null;
  const heading = saved ? current.kind === "item" && current.item.laterUntil === null ? "Parked" : "Scheduled" : "Needs you";
  return <section className="home-review rw-list" aria-label={heading} data-count={count} data-list={showList || undefined}>
    <header className="home-head">
      <h2 aria-label={heading} tabIndex={many ? undefined : -1}>
        {many ? <button type="button" className="home-position" aria-expanded={showList} onClick={toggle}
          aria-label={showList ? "One at a time" : "Show all " + count}>
          <span>{heading}</span>
          <span aria-live="polite">{showList ? "One at a time" : (cursor + 1) + " of " + count}</span>
          <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
        </button> : heading}
      </h2>
      {many && !showList ? <Pager cursor={cursor} count={count} pick={pick} /> : null}
    </header>
    {showList ? rows.map((row, i) => <ReviewLine key={row.id} context={context} row={row} open={false} onPick={() => pick(i)} />)
      : <ReviewLine key={current.id} context={context} row={current} open onPick={toggle} />}
  </section>;
}

export function LaterToggle({ rows, now, open, waiting, toggle, hint }: {
  rows: ItemRow[]; now: number; open: boolean; waiting: number; toggle: () => void; hint?: string;
}) {
  if (!rows.length) return null;
  if (open) return <button type="button" className="home-later home-back" aria-expanded={true} onClick={toggle}>
    <HugeiconsIcon icon={ArrowLeft01Icon} aria-hidden="true" />
    <span>{waiting ? "Back to " + waiting + " waiting" : "Back"}</span>
  </button>;
  const first = rows[0]!;
  const next = first.item.laterUntil;
  const wait = !first.bot.private && first.item.replyWait?.status === "armed" ? first.item.replyWait : null;
  return <button type="button" className="home-later" aria-expanded={open} onClick={toggle}>
    <HugeiconsIcon icon={Clock01Icon} aria-hidden="true" />
    <span>{wait && next !== null ? <>Later · When {shortBotName(wait.name)} replies<small>Back by {clock(next, now)}</small></>
      : next !== null ? "Later · " + clock(next, now) : <>Parked{hint ? <small className="home-hint">{hint}</small> : null}</>}</span>
    <span>{rows.length}</span>
    <HugeiconsIcon icon={ArrowDown01Icon} aria-hidden="true" />
  </button>;
}

export function SyncStatus({ live, now, incomplete, resume }: { live: LiveWaits; now: number; incomplete?: boolean; resume?: () => void }) {
  const issue = live.stale ? staleText(live.stale.since, now) : live.checking;
  if (!issue && !incomplete) return null;
  return <div className="home-status" role="status">
    {issue}
    {live.stale || live.retryable ? <button type="button" onClick={event => {
      if (event.detail === 0) resume?.();
      refreshInbox();
    }}>Retry</button> : null}
    {incomplete ? <a href="/plugins/desks/desks">Some desks were left out. Open Desks</a> : null}
  </div>;
}
