import { useEffect, useState } from "react";
import { z } from "zod";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { useReveal } from "./useReveal";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import { assignment, type WorkRow } from "@/lib/bots/work";
import { plainText } from "@/lib/bots/refs";
import { deskHref, clock } from "@/lib/bots/words";
import { openRoute, plainClick } from "@/lib/bots/route";
import { elapsed } from "../elapsed";
import { BotFace } from "../BotFace";
import { shortBotName } from "../bots";
import { LinkedText } from "../needs/LinkedText";
import { DeskTitle } from "../needs/DeskTitle";
import type { WaitsNavigation } from "../needs/WaitsList";

const reply = z.object({
  thread: z.string(), seq: z.number(), kind: z.enum(["answer", "reply"]), excerpt: z.string().nullable(),
}).nullable();

type Open = WaitsNavigation["openThread"];

function Reply({ row, open }: { row: WorkRow; open: Open }) {
  const sdk = useSdk();
  const [place, set] = useState<z.infer<typeof reply> | undefined>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let valid = true;
    set(undefined);
    fail(false);
    sdk.plugins.callRpc({ pluginId: "bots", method: "item.reply", input: { id: row.id }, outputSchema: reply }).then(result => {
      if (valid) set(result);
    }, () => {
      if (valid) { set(null); fail(true); }
    });
    return () => { valid = false; };
  }, [sdk, row.id, row.state, attempt]);
  return <>
    {place?.excerpt ? <div className="home-excerpt">
      <b>Reply from {shortBotName(row.owner)}</b>
      <p dir="auto"><LinkedText text={place.excerpt} onOpen={open} /></p>
    </div> : null}
    <div className="home-links">
      {place === undefined ? <span role="status">Finding the reply…</span> : null}
      {failed ? <button type="button" onClick={() => retry(n => n + 1)}>Retry reply lookup</button> : null}
      <button type="button" onClick={() => open(place?.thread ?? row.thread, place?.seq)}>
        {place ? place.kind === "reply" ? "Open reply" : "Open answer" : "Open chat"}
      </button>
    </div>
  </>;
}

function Revisions({ row, now }: { row: WorkRow; now: number }) {
  const sdk = useSdk();
  const [entries, set] = useState<z.infer<typeof assignment>[]>();
  const [busy, setBusy] = useState(false);
  const [failed, fail] = useState(false);
  const load = async () => {
    setBusy(true);
    try {
      const result = await sdk.plugins.callRpc({
        pluginId: "bots", method: "work.revisions", input: { bot: row.bot, id: row.id }, outputSchema: z.array(assignment),
      });
      set(result.filter(entry => entry.bot === row.bot && entry.id === row.id && entry.revision < row.revision!).reverse());
    } catch { fail(true); }
    finally { setBusy(false); }
  };
  if (!entries) return <button type="button" className="home-older" disabled={busy} onClick={() => void load()}>
    {busy ? "Loading updates…" : failed ? "Retry earlier updates" : "Earlier updates"}
  </button>;
  if (!entries.length) return <p className="home-status">No earlier updates available.</p>;
  return <ol className="home-log">
    {entries.map(entry => <li key={entry.revision}>
      <small>{entry.phase} · {clock(entry.at, now)}</small>
      <p dir="auto">{entry.note}</p>
      {entry.evidence ? <p dir="auto">{entry.evidence}</p> : null}
    </li>)}
  </ol>;
}

function Details({ row, now, open, onFind }: { row: WorkRow; now: number; open: Open; onFind?: (id: string) => void }) {
  const showReply = row.kind === "decision" && row.receipt && !row.hidden;
  return <div className="home-detail">
    {row.detail ? <p dir="auto"><LinkedText text={row.detail} onOpen={open} /></p> : null}
    {row.text && row.kind !== "work" ? <p dir="auto" className="home-answer">
      {row.kind === "decision" && row.receipt ? <b>{row.responder ? shortBotName(row.responder) + " answered " : "You answered "}</b> : null}
      <LinkedText text={row.text} onOpen={open} />
    </p> : null}
    {row.evidence ? <p dir="auto" className="home-proof"><b>Checked </b><LinkedText text={row.evidence} onOpen={open} /></p> : null}
    {row.kind === "work" && row.revision && row.revision > 1 ? <Revisions key={row.revision} row={row} now={now} /> : null}
    {showReply ? <Reply row={row} open={open} /> : <div className="home-links">
      {row.link && onFind ? <button type="button" onClick={() => onFind(row.link!)}>Show related item</button> : null}
      {row.original ? <button type="button" onClick={() => open(row.original!.thread, row.original!.seq)}>Original request</button> : null}
      {row.source ? <button type="button" onClick={() => open(row.source!)}>Open request</button> : null}
      <button type="button" onClick={() => open(row.thread)}>{row.kind === "handoff" ? "Open " + shortBotName(row.owner) : "Open chat"}</button>
    </div>}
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
  const time = row.due ? "Due " + clock(row.due, now) : row.at === now ? "" : row.kind === "worker" && row.state === "Running" ? elapsed(row.at, now) : clock(row.at, now);
  const content = <>
    {scoped ? null : <BotFace botKey={row.bot} name={row.owner} size={24} />}
    <span className="home-line-body">
      {row.kind === "desk" ? <DeskTitle title={row.title} /> : <bdi dir="auto">{detailTitle ? label(row, now) : plainText(row.title)}</bdi>}
      <small>{scoped ? null : <b>{shortBotName(row.owner)}</b>}{detailTitle ? null : <span>{label(row, now)}</span>}{time ? <time>{time}</time> : null}</small>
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
