import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCardTapGuard } from "../needs/useCardTapGuard";
import { SearchField, searchKeys } from "./SearchField";
import { Updates } from "./Updates";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import { homeTimeline } from "@/lib/bots/home";
import { useBotsLive } from "@/lib/bots/live";
import { useWorkBoard } from "@/lib/bots/history";
import type { BoardRow } from "../board";
import { LaterToggle, Review, ReviewLine, SyncStatus, type ReviewContext } from "./Review";
import { SearchResults } from "./Search";

export function Home({ live, now, nav, rows, loose, chats, threads, only }: ReviewContext & {
  rows: readonly BoardRow[]; loose: readonly PluginSidebarThread[]; chats?: ReactNode; threads?: ReactNode; only?: string;
}) {
  const guard = useCardTapGuard();
  const [value, search] = useState<string | null>(null);
  const query = value ?? "";
  const picking = value !== null && !query.trim() && !!chats;
  const input = useRef<HTMLInputElement>(null);
  const home = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (value !== null) home.current?.scrollIntoView({ block: "start" });
  }, [value]);
  const review = useRef<HTMLDivElement>(null);
  const saved = useRef<HTMLDivElement>(null);
  const [later, setLater] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [parked, setParked] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const term = query.trim();
  const { queue } = useBotsLive();
  const { overview, board, loading, error, retry, more } = useWorkBoard(history || !!term);
  const timeline = useMemo(() => homeTimeline(live.waits, overview, board, queue.data, rows, now, only), [live.waits, overview, board, queue.data, rows, now, only]);
  const [restored, onRestore] = useState<string | null>(null);
  const context = { live, now, nav: { ...nav, restored: onRestore } };
  const reviewingSaved = later && timeline.saved.length > 0;
  useEffect(() => {
    if (!restored || !timeline.now.some(row => row.id === restored)) return;
    setLater(false);
    setFocus(restored);
    search(null);
    onRestore(null);
    requestAnimationFrame(() => review.current?.scrollIntoView({ block: "nearest" }));
  }, [restored, timeline.now]);
  const find = (id: string) => {
    search(null);
    const isLater = timeline.saved.some(row => row.id === id);
    if (isLater) { setLater(true); setParked(id); }
    else { setLater(false); setFocus(id); }
    requestAnimationFrame(() => (isLater ? saved : review).current?.scrollIntoView({ block: "start" }));
  };
  const clear = () => { search(null); input.current?.focus(); };
  const healthy = live.ready && !live.stale && !queue.data?.incomplete;
  const contacts = <Fragment key="chats">{chats}</Fragment>;
  const field = { input, query, clear, picking, launch: () => { if (!query) search(""); } };
  return <div ref={home} className="home" onClickCapture={guard} onKeyDown={only ? undefined : event => searchKeys(event, field)}>
    {!only ? <SearchField {...field} search={search} /> : null}
    <SyncStatus live={live} now={now} incomplete={queue.data?.incomplete} />
    {error ? <div className="home-status" role="status">{error}<button type="button" onClick={retry}>Retry</button></div> : null}
    {timeline.receipts.length ? <div className="rw-list home-receipts">
      {timeline.receipts.map(row => <ReviewLine key={row.id} context={context} row={row} open onPick={() => {}} />)}
    </div> : null}
    {term ? <SearchResults query={term} find={find} owners={rows} loose={loose} context={context} timeline={timeline}
      loading={loading || !healthy} more={more} older={!!queue.data?.notListed} /> : null}
    <div className="home-main" hidden={!!term} data-picking={picking || undefined}
      onClick={picking ? event => { if ((event.target as Element).closest(".stage-chat")) search(null); } : undefined}>
      {picking ? contacts : null}
      <div ref={review} hidden={reviewingSaved} className="stage-waits" data-count={timeline.now.length}>
        {timeline.now.length ? <Review context={context} rows={timeline.now} focus={focus} onFocus={setFocus} onJump={find} />
          : healthy && !timeline.receipts.length && (!only || !timeline.activity.length && !timeline.saved.length) ? <p className="home-clear" role="status"><HugeiconsIcon icon={CheckmarkCircle02Icon} aria-hidden="true" />No decisions waiting</p> : null}
      </div>
      <div ref={saved} className="home-saved">
        <LaterToggle rows={timeline.saved} now={now} open={reviewingSaved} waiting={timeline.now.length} toggle={() => {
          setLater(!reviewingSaved);
          requestAnimationFrame(() => (reviewingSaved ? review : saved).current?.scrollIntoView({ block: "nearest" }));
        }} />
        {reviewingSaved ? <Review context={context} rows={timeline.saved} saved focus={parked} onFocus={setParked} onJump={find} /> : null}
      </div>
      {picking ? null : contacts}
      <Updates timeline={timeline} history={history} setHistory={setHistory} find={find} open={nav.openThread}
        loading={loading} error={!!error} now={now} more={more} only={!!only} />
      {threads}
    </div>
  </div>;
}
