import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { HugeiconsIcon } from "@hugeicons/react";
import { useCardTapGuard } from "../needs/useCardTapGuard";
import { SearchField, searchKeys } from "./SearchField";
import { Updates } from "./Updates";
import { useResolvedRepairs } from "./useResolvedRepairs";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import { homeTimeline } from "@/lib/bots/home";
import { useBotsLive, useWarningActions } from "@/lib/bots/live";
import { useDismissedWorkers } from "@/lib/bots/dismissedWarnings";
import { useWorkBoard } from "@/lib/bots/history";
import type { BoardRow } from "../board";
import { Review, ReviewLine, SyncStatus, type ReviewContext } from "./Review";
import { Saved } from "./Saved";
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
  const [destination, jump] = useState<{ saved: boolean; keyboard: boolean; returnTo?: string }>();
  const navigate = (saved: boolean, returnTo?: string) => jump({ saved, returnTo, keyboard: !!home.current?.querySelector(":focus-visible") });
  useLayoutEffect(() => {
    if (!destination) return;
    const target = (destination.saved ? saved : review).current;
    const line = destination.returnTo && target?.querySelector<HTMLButtonElement>(`[data-review="${CSS.escape(destination.returnTo)}"] .home-line`);
    if (line) {
      if (destination.keyboard) line.focus({ preventScroll: true });
      line.scrollIntoView({ block: "nearest" });
      return;
    }
    if (destination.keyboard) {
      const heading = target?.querySelector<HTMLElement>(".home-back, .home-position, h2[tabindex]");
      (heading ?? saved.current?.querySelector<HTMLButtonElement>(".home-later"))?.focus({ preventScroll: true });
    }
    target?.scrollIntoView({ block: "start" });
  }, [destination]);
  const [focus, setFocus] = useState<string | null>(null);
  const [parked, setParked] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const term = query.trim();
  const { queue } = useBotsLive();
  const { overview, board, historyBoard, loading, error, retry, more } = useWorkBoard(history || !!term);
  const resolved = useResolvedRepairs(rows, only);
  const dismissedWorkers = useDismissedWorkers();
  const warnings = useWarningActions();
  const timeline = useMemo(() => homeTimeline(live.waits, overview, board, queue.data, rows, now, only, resolved, dismissedWorkers),
    [live.waits, overview, board, queue.data, rows, now, only, resolved, dismissedWorkers]);
  const archive = useMemo(() => historyBoard && historyBoard !== board
    ? homeTimeline(live.waits, overview, historyBoard, queue.data, rows, now, only, resolved, dismissedWorkers) : timeline,
    [historyBoard, board, timeline, live.waits, overview, queue.data, rows, now, only, resolved, dismissedWorkers]);
  const [restored, onRestore] = useState<string | null>(null);
  const context = { live, now, nav: { ...nav, restored: onRestore } };
  const reviewingSaved = !!destination?.saved && timeline.saved.length > 0;
  useEffect(() => {
    if (!restored || !timeline.now.some(row => row.id === restored)) return;
    jump({ saved: false, keyboard: false });
    setFocus(restored);
    search(null);
    onRestore(null);
  }, [restored, timeline.now]);
  const find = (id: string) => {
    search(null);
    const isLater = timeline.saved.some(row => row.id === id);
    navigate(isLater);
    if (isLater) setParked(id);
    else setFocus(id);
  };
  const clear = () => { search(null); input.current?.focus(); };
  const healthy = live.ready && !live.stale && !queue.data?.incomplete;
  const contacts = <Fragment key="chats">{chats}</Fragment>;
  const field = { input, query, clear, picking, launch: () => { if (!query) search(""); } };
  const shell = (content: ReactNode) => <div ref={home} className="home" onClickCapture={guard} onKeyDown={only ? undefined : event => searchKeys(event, field)}>
    {!only ? <SearchField {...field} search={search} /> : null}
    <SyncStatus live={live} now={now} incomplete={queue.data?.incomplete} resume={term ? () => input.current?.focus() : undefined} />
    {content}
  </div>;
  if (!overview && !only && !rows.length) return shell(threads);
  return shell(<>
    {error ? <div className="home-status" role="status">{error}<button type="button" onClick={retry}>Retry</button></div> : null}
    {timeline.receipts.length ? <div className="rw-list home-receipts">
      {timeline.receipts.map(row => <ReviewLine key={row.id} context={context} row={row} open onPick={() => {}} />)}
    </div> : null}
    {term ? <SearchResults query={term} find={find} owners={rows} loose={loose} context={context} timeline={archive}
      loading={loading || !healthy} more={more} older={!!queue.data?.notListed} /> : null}
    <div className="home-main" hidden={!!term} data-picking={picking || undefined}
      onClick={picking ? event => { if ((event.target as Element).closest(".stage-chat")) search(null); } : undefined}>
      {picking ? contacts : null}
      <div ref={review} hidden={reviewingSaved} className="stage-waits" data-count={timeline.now.length}>
        {timeline.now.length ? <Review context={context} rows={timeline.now} focus={focus} onFocus={setFocus} onJump={find} />
          : healthy && !timeline.receipts.length && (!only || !timeline.activity.length && !timeline.saved.length) ? <p className="home-clear" role="status"><HugeiconsIcon icon={CheckmarkCircle02Icon} aria-hidden="true" />No decisions waiting</p> : null}
      </div>
      <div ref={saved} className="home-saved">
        <Saved context={context} rows={timeline.saved} open={reviewingSaved} waiting={timeline.now.length}
          focus={parked} onFocus={setParked} onJump={find} navigate={navigate} />
      </div>
      {picking ? null : contacts}
      <Updates timeline={timeline} activity={archive.activity} history={history} setHistory={setHistory} find={find} open={nav.openThread}
        loading={loading} error={!!error} now={now} more={more} only={!!only} warningActions={warnings} />
      {threads}
    </div>
  </>);
}
