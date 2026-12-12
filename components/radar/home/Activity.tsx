import { Exchange } from "./Exchange";
import { Revisions, Related } from "./JobHistory";
import { useReveal } from "./useReveal";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import type { WorkRow } from "@/lib/bots/work";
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

function Details({ row, now, open, onFind }: { row: WorkRow; now: number; open: Open; onFind?: (id: string) => void }) {
  if (row.kind === "decision" && row.receipt && !row.hidden) return <Exchange row={row} open={open} />;
  return <div className="home-detail">
    {row.detail ? <p dir="auto"><LinkedText text={row.detail} onOpen={open} /></p> : null}
    {row.text && row.kind !== "work" ? <p dir="auto" className="home-answer">
      <LinkedText text={row.text} onOpen={open} />
    </p> : null}
    {row.evidence ? <p dir="auto" className="home-proof"><b>Checked </b><LinkedText text={row.evidence} onOpen={open} /></p> : null}
    {row.related?.map(entry => <Related key={entry.id} row={entry} open={open} />)}
    {row.kind === "work" ? <Revisions key={row.revision} row={row} now={now} open={open} /> : null}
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

export function ActivityLine({ row, now, open, selected, pick, onFind, scoped }: {
  row: WorkRow; now: number; open: Open; selected: boolean; scoped?: boolean; pick: (id: string | null) => void; onFind?: (id: string) => void;
}) {
  const direct = row.kind === "desk" || row.kind === "worker" || row.hidden;
  const entry = useReveal(selected && !direct);
  const detailTitle = selected && !direct && row.kind !== "work" && row.detail;
  const duration = row.kind === "worker" && row.state === "Running" ? elapsed(row.at, now) : null;
  const content = <>
    {scoped ? null : <BotFace botKey={row.bot} name={row.owner} size={24} />}
    <span className="home-line-body">
      {row.kind === "desk" ? <DeskTitle title={row.title} /> : <bdi dir="auto">{detailTitle ? label(row, now) : plainText(row.title)}</bdi>}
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
    {selected && !direct ? <Details row={row} now={now} open={open} onFind={onFind} /> : null}
  </div>;
}
