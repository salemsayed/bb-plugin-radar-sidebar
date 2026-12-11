import { useState } from "react";
import { useWorkBoard } from "@/lib/bots/live";
import { workRows, type WorkRow } from "@/lib/bots/work";
import { clock } from "@/lib/bots/words";
import type { BoardRow } from "./board";

const views = ["Inbox", "Live", "Results", "Team"] as const;
export type View = typeof views[number];

export function ViewSwitch({ view, choose, count }: { view: View; choose: (view: View) => void; count: number }) {
  return <nav className="work-switch" aria-label="Bot views">
    {views.map(name => <button key={name} type="button" aria-pressed={name === view} onClick={() => choose(name)}>
      {name}{name === "Inbox" && count > 0 ? <b>{count}</b> : null}
    </button>)}
  </nav>;
}

export function FollowThrough({ now, show }: { now: number; show: () => void }) {
  const { overview, board, error } = useWorkBoard();
  if (!overview) return null;
  const rows = workRows(overview, board, now).filter(row => !row.result);
  const attention = rows.filter(row => row.risk);
  if (!attention.length && !error) return null;
  return <button type="button" className="work-attention" onClick={show}>
    <span>{attention.length ? <><b>{attention.length} to follow up</b><span>{attention[0]!.owner} · {attention[0]!.state}</span></> : null}
    {error ? <span>{error}</span> : null}</span>
    <span aria-hidden="true">→</span>
  </button>;
}

export function WorkViews({ view, rows, now, open }: {
  view: "Live" | "Results"; rows: BoardRow[]; now: number; open: (id: string) => void;
}) {
  const [query, search] = useState("");
  const { overview, board, loading, error } = useWorkBoard(view === "Results");
  const entries = overview ? workRows(overview, board, now).filter(row => row.result === (view === "Results")) : [];
  if (view === "Live") {
    const tracked = new Set(entries.map(row => row.thread));
    for (const { bot, running, chatting } of rows) {
      for (const thread of running) {
        if (tracked.has(thread.id)) continue;
        entries.push({ id: thread.id, thread: thread.id, owner: bot.name, title: bot.private ? "Private worker" : thread.displayTitle,
          state: "Running", text: "", at: thread.experimental_statusChangedAt || thread.latestAttentionAt, result: false });
      }
      if (chatting && !tracked.has(bot.current)) entries.push({ id: bot.key, thread: bot.current, owner: bot.name, title: "Chat in progress",
        state: "Running", text: "", at: now, result: false });
    }
  }
  const term = query.trim().toLocaleLowerCase();
  const shown = entries.filter(row => [row.title, row.text, row.owner, row.state].join(" ").toLocaleLowerCase().includes(term));
  const risk = entries.filter(row => row.risk).length;
  return <section className="work-view" aria-label={view}>
    <input type="search" dir="auto" placeholder={view === "Live" ? "Find work or a bot" : "Find results and decisions"} aria-label="Find in this view" value={query} onChange={event => search(event.target.value)} />
    {error || loading ? <p role="status">{error ?? "Checking assignments…"}</p> : null}
    {risk ? <strong>{risk} to follow up</strong> : null}
    {!loading && !error && !shown.length ? <p>{term ? "No matches." : view === "Results" ? "No results yet." : "No active assignments."}</p> : null}
    {shown.map(row => <WorkEntry key={row.id} row={row} open={open} now={now} />)}
  </section>;
}

function WorkEntry({ row, open, now }: { row: WorkRow; open: (id: string) => void; now: number }) {
  return <button type="button" data-risk={row.risk || undefined} onClick={() => open(row.thread)}>
    <small><span>{row.owner}</span><time>{row.due ? "Due " + clock(row.due, now) : row.at !== now ? clock(row.at, now) : ""}</time></small>
    <b dir="auto">{row.title}</b>
    {row.text ? <span dir="auto">{row.text}</span> : null}
    <em>{row.state}</em>
  </button>;
}
