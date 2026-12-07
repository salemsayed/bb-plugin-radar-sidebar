import { useState } from "react";
import { experimental_useRpcQuery } from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import { matchesSearch } from "@/lib/arabicSearch";
import type { BotTasksBot, CanonicalDeskLink } from "@/lib/botTasks";

const contract = {
  bot_desk_history: {
    input: z.object({ bot: z.string() }),
    output: z.object({ threads: z.array(z.object({
      threadId: z.string(), title: z.string(), archived: z.boolean(), updatedAt: z.number(),
    })) }),
  },
};

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function usesDesks(bot: Pick<BotTasksBot, "desks" | "updates">, canonicalLinks?: readonly CanonicalDeskLink[]): boolean {
  return bot.desks.length > 0 || (canonicalLinks?.length ?? 0) > 0 || bot.updates.some(update => update.key.startsWith("desk:"));
}

export function matchingThreads<T extends { title: string }>(rows: readonly T[], query: string): T[] {
  return rows.filter(row => matchesSearch([row.title], query));
}

function HistoryRows({ bot, onOpen }: { bot: string; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const { data, error, refetch } = experimental_useRpcQuery({
    pluginId: "orchestrator-mode", method: "bot_desk_history", contract, input: { bot },
  });
  const matches = data && matchingThreads(data.threads, query);
  return <>
    <input type="search" dir="auto" aria-label="Search desk threads" placeholder="Search desk threads" value={query} onChange={event => setQuery(event.target.value)} />
    {error && <p role="status">Couldn’t load desk threads. <button type="button" onClick={() => void refetch()}>Try again</button></p>}
    {!data && !error && <p role="status">Loading desk threads…</p>}
    {matches?.length === 0 && <p role="status">{query.trim() ? "No matching desk threads." : "No desk threads yet."}</p>}
    {matches?.map(row => <button type="button" className="radar-desk-row" key={row.threadId} onClick={() => onOpen(row.threadId)}>
      <span className="radar-desk-copy"><b dir="auto">{row.title}</b><small>{date.format(row.updatedAt)}{row.archived ? " · Archived" : ""}</small></span>
    </button>)}
  </>;
}

export function DeskHistory({ bot, onOpen }: { bot: string; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  return <details className="desk-history radar-desks-done" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>All desk threads</summary>
    {open && <HistoryRows key={bot} bot={bot} onOpen={onOpen} />}
  </details>;
}
