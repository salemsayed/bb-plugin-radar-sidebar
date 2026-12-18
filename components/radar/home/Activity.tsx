import { Exchange } from "./Exchange";
import { Revisions, Related } from "./JobHistory";
import { useReveal } from "./useReveal";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import type { WorkRow } from "@/lib/bots/work";
import type { WarningActionKind, WarningActionsState } from "@/lib/bots/warningWrites";
import { plainText } from "@/lib/bots/refs";
import { deskHref, clock } from "@/lib/bots/words";
import { openRoute, plainClick } from "@/lib/bots/route";
import { elapsed } from "../elapsed";
import { BotFace } from "../BotFace";
import { shortBotName } from "../bots";
import { LinkedText } from "../needs/LinkedText";
import { DeskTitle } from "../needs/DeskTitle";
import type { WaitsNavigation } from "../needs/WaitsList";

type Open = WaitsNavigation["openThread"];

export interface WarningActionsControl extends WarningActionsState {
  resolve(row: WorkRow, action: WarningActionKind): Promise<boolean>;
}

function WarningControls({ row, now, actions }: { row: WorkRow; now: number; actions: WarningActionsControl }) {
  const busy = actions.busy.get(row.id);
  const error = actions.errors.get(row.id);
  const buttons: { action: WarningActionKind; label: string; busyLabel: string }[] = [];
  if (row.kind === "work") {
    if (row.phase !== "blocked" && row.due != null && row.due <= now) {
      buttons.push({ action: "clear-due", label: "Clear deadline", busyLabel: "Clearing…" });
    }
    buttons.push({ action: "cancel-work", label: "Cancel job", busyLabel: "Cancelling…" });
  } else if (row.kind === "handoff") {
    buttons.push({ action: "cancel-handoff", label: "Cancel handoff", busyLabel: "Cancelling…" });
  } else if (row.kind === "decision") {
    buttons.push({ action: "ack-delivery", label: "Dismiss", busyLabel: "Dismissing…" });
  } else if (row.kind === "worker") {
    buttons.push({ action: "dismiss-worker", label: "Dismiss", busyLabel: "Dismissing…" });
  }
  if (!buttons.length) return null;
  return <div className="home-warn-footer">
    <div className="home-warn-actions">
      {buttons.map(entry => <button key={entry.action} type="button" className="home-warn-btn"
        disabled={!!busy} aria-busy={busy === entry.action || undefined}
        onClick={() => void actions.resolve(row, entry.action)}>
        {busy === entry.action ? entry.busyLabel : entry.label}
      </button>)}
    </div>
    {error ? <p className="home-warn-error" role="alert">{error}</p> : null}
  </div>;
}

function Details({ row, now, open, onFind, warningActions }: {
  row: WorkRow; now: number; open: Open; onFind?: (id: string) => void; warningActions?: WarningActionsControl;
}) {
  const controls = row.risk && warningActions ? <WarningControls row={row} now={now} actions={warningActions} /> : null;
  if (row.kind === "decision" && row.receipt && !row.hidden) {
    return <>
      <Exchange row={row} open={open} />
      {controls ? <div className="home-detail home-warn-extra">{controls}</div> : null}
    </>;
  }
  const workerNote = row.kind === "worker" && row.risk && !row.detail
    ? (row.state === "Send failed" ? "A queued message could not be delivered to this thread." : "This thread ended with an error.")
    : null;
  const privateNote = row.hidden && row.risk && !row.detail ? "Private warning. Open chat for details or clear it here." : null;
  return <div className="home-detail">
    {row.detail ? <p dir="auto"><LinkedText text={row.detail} onOpen={open} /></p> : null}
    {workerNote ? <p>{workerNote}</p> : privateNote ? <p>{privateNote}</p> : null}
    {row.text && row.kind !== "work" ? <p dir="auto" className="home-answer">
      <LinkedText text={row.text} onOpen={open} />
    </p> : null}
    {row.evidence ? <p dir="auto" className="home-proof"><b>Checked </b><LinkedText text={row.evidence} onOpen={open} /></p> : null}
    {row.related?.map(entry => <Related key={entry.id} row={entry} open={open} />)}
    {row.kind === "work" && !row.hidden ? <Revisions key={row.revision} row={row} now={now} open={open} /> : null}
    {controls}
    <div className="home-links">
      {row.link && onFind ? <button type="button" onClick={() => onFind(row.link!)}>Show related item</button> : null}
      {row.original ? <button type="button" onClick={() => open(row.original!.thread, row.original!.seq)}>Original request</button> : null}
      {row.source ? <button type="button" onClick={() => open(row.source!)}>Open request</button> : null}
      <button type="button" onClick={() => open(row.thread)}>{row.kind === "handoff" ? "Open " + shortBotName(row.owner) : "Open chat"}</button>
    </div>
  </div>;
}

function label(row: WorkRow, now: number) {
  if (row.kind === "handoff" && row.risk) {
    const days = Math.floor((now - row.at) / 86400000);
    return "Waiting " + days + (days === 1 ? " day" : " days");
  }
  if (row.kind === "decision" && row.receipt?.state === "finished" && !row.receipt.redirected && !row.receipt.retries) {
    return row.responder ? "Bot replied" : "Answered";
  }
  return row.state[0]!.toUpperCase() + row.state.slice(1);
}

export function ActivityLine({ row, now, open, selected, pick, onFind, scoped, warningActions }: {
  row: WorkRow; now: number; open: Open; selected: boolean; scoped?: boolean;
  pick: (id: string | null) => void; onFind?: (id: string) => void; warningActions?: WarningActionsControl;
}) {
  const direct = !row.risk && (row.kind === "desk" || row.kind === "worker" || row.hidden);
  const entry = useReveal(selected && !direct);
  const detailTitle = selected && !direct && row.kind !== "work" && row.detail;
  const duration = row.kind === "worker" && row.state === "Running" ? elapsed(row.at, now) : null;
  const content = <>
    {scoped ? null : <BotFace botKey={row.bot} name={row.owner} size={24} />}
    <span className="home-line-body">
      {row.kind === "desk" ? <DeskTitle title={row.title} /> : <bdi dir="auto">{detailTitle ? label(row, now) : plainText(row.title)}</bdi>}
      {row.request ? <span className="home-request">{row.request}</span> : null}
      <small>{scoped ? null : <b>{shortBotName(row.owner)}</b>}
        {detailTitle ? null : <span>{label(row, now)}{duration ? " · " + duration : null}</span>}
        <time dateTime={new Date(row.at).toISOString()}>{clock(row.at, now)}</time>
      </small>
      {row.due ? <small>Due {clock(row.due, now)}</small> : null}
    </span>
    <HugeiconsIcon icon={direct ? ArrowUpRight01Icon : ArrowDown01Icon} aria-hidden="true" />
  </>;
  const href = deskHref(row.id.slice(5));
  return <div ref={entry} className="home-entry" data-id={row.id} data-kind={row.kind} data-risk={row.risk || undefined} data-live={!row.result || undefined} data-open={selected || undefined}>
    {row.kind === "desk" ? <a href={href} className="home-line" onClick={event => {
      if (plainClick(event)) { event.preventDefault(); openRoute(href); }
    }}>{content}</a> : <button type="button" className="home-line" aria-expanded={direct ? undefined : selected}
      onClick={() => direct ? open(row.thread) : pick(selected ? null : row.id)}>{content}</button>}
    {selected && !direct ? <Details row={row} now={now} open={open} onFind={onFind} warningActions={warningActions} /> : null}
  </div>;
}
