import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { useSdk, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import { deskRow } from "@/lib/bots/shapes";
import { activityWords, deskActivity, matches, normalize, reviewWords, type Timeline } from "@/lib/bots/home";
import type { BoardRow } from "../board";
import { BotFace } from "../BotFace";
import { ActivityLine } from "./Activity";
import { ReviewLine, type ReviewContext } from "./Review";

const archive = z.object({ desks: z.array(deskRow), notListed: z.number() });

function useDeskMatches(query: string, enabled: boolean) {
  const sdk = useSdk();
  const [results, set] = useState<{ query: string; data: z.infer<typeof archive> | null }>();
  const [attempt, retry] = useState({ query: "", count: 0 });
  const explicit = query === attempt.query;
  const tooLong = enabled && query.length > 200;
  const ready = enabled && !tooLong && (explicit || normalize(query).length >= 2);
  const current = results?.query === query && ready ? results.data : undefined;
  useEffect(() => {
    if (!ready) return;
    let valid = true;
    const timer = setTimeout(() => {
      sdk.plugins.callRpc({ pluginId: "desks", method: "sidebar", input: { search: query }, outputSchema: archive }).then(
        data => { if (valid) set({ query, data }); },
        () => { if (valid) set({ query, data: null }); },
      );
    }, explicit ? 0 : 350);
    return () => { valid = false; clearTimeout(timer); };
  }, [sdk, query, ready, explicit, attempt]);
  return {
    tooLong, pending: ready && current === undefined, failed: current === null,
    desks: current?.desks ?? [], incomplete: Boolean(current?.notListed),
    retry: enabled && !tooLong && (!ready || current === null)
      ? () => { set(undefined); retry(prev => ({ query, count: prev.count + 1 })); }
      : null,
  };
}

export function SearchResults({ timeline, query, context, owners, loose, loading, older, more, find }: {
  timeline: Timeline; query: string; context: ReviewContext; owners: readonly BoardRow[]; loose: readonly PluginSidebarThread[];
  loading: boolean; older: boolean; find: (id: string) => void; more?: () => void;
}) {
  const [selected, pick] = useState<string | null>(null);
  const [limit, setLimit] = useState(20);
  const terms = normalize(query).split(" ");
  const archive = useDeskMatches(query, older);
  useEffect(() => { setLimit(20); pick(null); }, [query]);
  const { now, nav } = context;
  const records = useMemo(() => ({
    bots: owners.map(({ bot }) => ({ bot, words: normalize(bot.name + " " + bot.key) })),
    items: [...timeline.now, ...timeline.saved].map(row => ({ row, words: reviewWords(row) })),
    activity: timeline.activity.map(row => ({ row, words: activityWords(row) })),
    threads: loose.map(thread => ({ thread, words: normalize(thread.displayTitle) })),
  }), [owners, timeline, loose]);
  const pending = new Set(records.items.map(({ row }) => row.id));
  const match = ({ words }: { words: string }) => matches(words, terms);
  const bots = records.bots.filter(match);
  const items = records.items.filter(match);
  const linked = new Set(items.flatMap(({ row }) => row.kind === "item" && row.job && !row.job.risk ? [row.job.id] : []));
  const activity = records.activity.filter(entry => !linked.has(entry.row.id) && match(entry));
  const covered = new Set(records.items.flatMap(({ row }) => row.kind === "thread" ? [row.threadId] : []));
  const threads = records.threads.filter(({ thread }) => !covered.has(thread.id)).filter(match);
  const handles = new Set([...items, ...activity].map(({ row }) => row.id));
  for (const { row } of items) if (row.kind === "item" && row.desk) handles.add("desk:" + row.desk.id);
  const archived = archive.desks.flatMap(desk => {
    const owner = owners.find(row => row.bot.key === desk.bot)?.bot;
    return owner && !owner.private && !handles.has("desk:" + desk.id) ? [deskActivity(desk, owner)] : [];
  });
  const count = bots.length + items.length + activity.length + threads.length + archived.length;
  const rest = Math.max(0, limit - bots.length - items.length);
  const checking = loading || archive.pending;
  return <section className="home-results rw-list" aria-label="Search results">
    <p className="home-status" role="status">{!count ? checking ? "Searching…" : archive.failed ? "No local matches." : "No matches here." : count === 1 ? "1 match" : count + " matches"}</p>
    {bots.map(({ bot }) => <button key={bot.key} type="button" className="home-line" onClick={() => nav.openThread(bot.current)}>
      <BotFace botKey={bot.key} name={bot.name} size={24} /><span className="home-line-body">{bot.name}<small>Open chat</small></span>
      <HugeiconsIcon icon={ArrowUpRight01Icon} aria-hidden="true" />
    </button>)}
    {items.slice(0, Math.max(0, limit - bots.length)).map(({ row }) => <ReviewLine key={row.id} row={row} context={context}
      open={selected === row.id} onPick={() => pick(row.id)} close={() => pick(null)} />)}
    {activity.slice(0, rest).map(({ row }) => <ActivityLine key={row.id} row={row} now={now}
      selected={selected === row.id} pick={pick} open={nav.openThread} onFind={row.link && pending.has(row.link) ? find : undefined} />)}
    {threads.slice(0, Math.max(0, rest - activity.length)).map(({ thread }) =>
      <button key={thread.id} type="button" className="home-line" onClick={() => nav.openThread(thread.id)}>
        <span className="home-line-body"><bdi dir="auto">{thread.displayTitle}</bdi><small>Other thread</small></span>
        <HugeiconsIcon icon={ArrowUpRight01Icon} aria-hidden="true" />
      </button>)}
    {archived.slice(0, Math.max(0, rest - activity.length - threads.length)).map(row => <ActivityLine key={row.id}
      row={row} open={nav.openThread} now={now} selected={false} pick={pick} />)}
    {count > 0 && archive.pending ? <p className="home-status" role="status">Checking older desks…</p> : null}
    {archive.incomplete ? <p className="home-status">More desks matched. Add another word.</p> : null}
    {archive.tooLong ? <p className="home-status">Use a shorter phrase to search older desks.</p> : null}
    {count > limit ? <button type="button" className="home-older" onClick={() => setLimit(limit + 20)}>Show more</button> : null}
    {more && count <= limit ? <button className="home-older" type="button" onClick={more}>Search older answers</button> : null}
    {archive.retry ? <button type="button" className="home-older" onClick={archive.retry}>
      {archive.failed ? "Retry older desks" : "Search older desks"}
    </button> : null}
  </section>;
}
