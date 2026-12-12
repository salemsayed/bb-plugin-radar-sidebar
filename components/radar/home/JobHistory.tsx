import { useEffect, useState } from "react";
import { z } from "zod";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { historyEntry, type WorkRow } from "@/lib/bots/work";
import { useBotsLive } from "@/lib/bots/live";
import { clock } from "@/lib/bots/words";
import { shortBotName } from "../bots";
import { LinkedText } from "../needs/LinkedText";
import type { WaitsNavigation } from "../needs/WaitsList";
import { Exchange } from "./Exchange";

type Open = WaitsNavigation["openThread"];

export function Revisions({ row, now, open, immediate = false }: { row: WorkRow; now: number; open: Open; immediate?: boolean }) {
  const sdk = useSdk();
  const { overview } = useBotsLive();
  const [attempt, load] = useState(immediate ? 1 : 0);
  const [entries, set] = useState<z.infer<typeof historyEntry>[] | null>();
  useEffect(() => {
    if (!attempt || !row.revision || row.revision <= 1 || row.hidden) return;
    let valid = true;
    const { bot, id, revision } = row;
    sdk.plugins.callRpc({
      pluginId: "bots", method: "work.revisions", input: { bot, id }, outputSchema: z.array(historyEntry),
    }).then(result => {
      if (!valid) return;
      const prior = result.filter(entry => entry.bot === bot && entry.id === id && entry.revision <= revision).reverse();
      set(prior);
    }, () => { if (valid) set(null); });
    return () => { valid = false; };
  }, [sdk, row.bot, row.id, row.revision, row.hidden, attempt]);
  if (!row.revision || row.revision <= 1 || row.hidden) return null;
  if (!entries) {
    const busy = attempt > 0 && entries === undefined;
    return <button type="button" className="home-older" disabled={busy} onClick={() => { set(undefined); load(n => n + 1); }}>
      {busy ? "Loading updates…" : entries === null ? "Retry earlier updates" : "Earlier updates"}
    </button>;
  }
  if (!entries.length) return <p className="home-status">No earlier updates available.</p>;
  return <ol className="home-log">
    {entries.map((entry, i) => {
      const newer = entries[i - 1];
      const changed = entry.revision !== row.revision &&
        (entry.note !== (newer ? newer.note : row.detail) || entry.evidence !== (newer ? newer.evidence : row.evidence));
      const replies = entry.replies?.filter(reply =>
        (!reply.responderKey || overview.data?.bots.some(bot => bot.key === reply.responderKey && !bot.private)) &&
        !row.related?.some(visible => visible.id === reply.id));
      if (!changed && !replies?.length) return null;
      return <li key={entry.revision}>
        {replies?.map(reply => <Related key={reply.id} open={open} row={{
          id: reply.id, kind: "decision", result: true, bot: row.bot, owner: row.owner, responder: reply.responder ?? undefined,
          state: "Answered", at: reply.at, thread: reply.thread, title: reply.request, detail: reply.request, text: reply.answer,
        }} />)}
        {changed ? <>
          <small>{entry.phase} · {clock(entry.at, now)}</small>
          <p dir="auto">{entry.note}</p>
          {entry.evidence ? <p dir="auto">{entry.evidence}</p> : null}
        </> : null}
      </li>;
    })}
  </ol>;
}

export function JobHistory({ row, now, open }: { row: WorkRow; now: number; open: Open }) {
  const original = row.original;
  const handoff = row.related?.find(entry => entry.kind === "handoff" || entry.responder);
  return <section className="home-detail home-job" aria-label="Job history">
    <div className="home-log">
      <div>
        <small><bdi dir="auto">{row.title}</bdi> · {row.due ? "Due " + clock(row.due, now) : clock(row.at, now)}</small>
        {row.detail ? <p dir="auto"><LinkedText text={row.detail} onOpen={open} /></p> : null}
        {row.evidence ? <p dir="auto"><b>Checked </b><LinkedText text={row.evidence} onOpen={open} /></p> : null}
      </div>
      {handoff?.detail && handoff.detail !== row.detail ? <div>
        <small>Asked {shortBotName(handoff.responder ?? handoff.owner)}</small>
        <p dir="auto">{handoff.detail}</p>
      </div> : null}
    </div>
    <Revisions key={row.revision} row={row} now={now} open={open} immediate />
    <div className="home-links">
      {original ? <button type="button" onClick={() => open(original.thread, original.seq)}>Original request</button> : null}
      {handoff?.kind === "handoff" ? <button type="button" onClick={() => open(handoff.thread)}>Open {shortBotName(handoff.owner)}</button> : null}
    </div>
  </section>;
}

export function Related({ row, open }: { row: WorkRow; open: Open }) {
  const [expanded, toggle] = useState(false);
  const who = row.responder ? shortBotName(row.responder) : row.kind === "handoff" ? "Asked " + shortBotName(row.owner) : "You";
  const detail = row.text && row.kind === "decision" ? row.text : row.title;
  return <div className="home-related">
    <button type="button" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
      <b>{expanded ? "Show less" : who}</b> {expanded ? null : <bdi dir="auto">{detail}</bdi>}
    </button>
    {expanded && (row.kind === "decision" ? <Exchange row={row} open={open} /> : <>
      <p dir="auto">{row.detail}</p>
      <div className="home-links"><button type="button" onClick={() => open(row.thread)}>Open chat</button></div>
    </>)}
  </div>;
}
