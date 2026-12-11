import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { useBotsLive, useWaits } from "@/lib/bots/live";
import type { RosterBot } from "@/lib/bots/roster";
import { openRoute, plainClick } from "@/lib/bots/route";
import type { DeskRow } from "@/lib/bots/shapes";
import { deskNeedsYou } from "@/lib/bots/waits";
import { deskHref, plural } from "@/lib/bots/words";
import { ago, elapsed } from "../elapsed";
import { WaitsList } from "../needs/WaitsList";

const DESK_STATE: Record<string, string> = {
  "needs-you": "Needs you",
  "in-work": "In work",
  waits: "Waiting",
  fyi: "For your information",
};

export function runningSince(thread: PluginSidebarThread): number {
  return thread.experimental_statusChangedAt || thread.createdAt;
}

export function runningFor(thread: PluginSidebarThread, now: number): string {
  const age = elapsed(runningSince(thread), now);
  return age === "now" ? "Just started" : `Running for ${age}`;
}

function Row({ title, meta, live, href, onOpen }: { title: string; meta: string; live?: boolean; href?: string; onOpen: () => void }) {
  const body = <>
    <span className="bot-item-title">{live ? <i className="bot-live-dot" aria-hidden="true" /> : null}<bdi dir="auto">{title}</bdi></span>
    <span className="bot-item-meta">{meta}</span>
    <span className="bot-item-go" aria-hidden="true"><Icon name="ArrowUpRight" aria-hidden="true" /></span>
  </>;
  return <div role="listitem" className="bot-item-wrap">
    {href
      ? <a className="bot-item bot-item-opens" href={href} onClick={event => { if (!plainClick(event)) return; event.preventDefault(); onOpen(); }}>{body}</a>
      : <button type="button" className="bot-item bot-item-opens" onClick={onOpen}>{body}</button>}
  </div>;
}

export function BotWork({ bot, running, chatting, yours, here, now, onOpen }: {
  bot: RosterBot;
  running: readonly PluginSidebarThread[];
  chatting: boolean;
  yours: readonly PluginSidebarThread[];
  here: string | null;
  now: number;
  onOpen: (threadId: string, messageSeq?: number) => void;
}) {
  const live = useWaits({ bot: bot.key, now });
  const { queue } = useBotsLive();
  const owes = live.waits.tally.get(bot.key)?.owes ?? 0;
  const desks = (queue.data?.desks ?? []).filter(desk => desk.bot === bot.key && desk.label in DESK_STATE && !deskNeedsYou(desk))
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const openDesk = (desk: DeskRow) => openRoute(deskHref(desk.id));
  const asks = live.waits.count > 0 || live.waits.later.length > 0;
  const name = bot.name;
  return <>
    {asks || live.stale ? <section aria-label="Needs you" className="bot-work-needs">
      <WaitsList live={live} now={now} nav={{ openThread: onOpen, openDesk }} groupHeads={false} threadRows={false} laterStartsOpen={live.waits.count === 0} />
    </section> : null}
    {owes ? <p className="bot-quiet bot-work-owes">{`${plural(owes, "handoff", "handoffs")} from other bots ${owes === 1 ? "waits" : "wait"} on ${name}.`}</p> : null}
    <section aria-label="Now">
      <h3>Now</h3>
      {running.length ? <div role="list">
        {running.map(thread => <Row key={thread.id} live title={thread.displayTitle} meta={runningFor(thread, now)} onOpen={() => onOpen(thread.id)} />)}
      </div> : <p className="bot-quiet">{chatting ? `${name} is replying in its chat.` : "Nothing running right now."}</p>}
    </section>
    {desks.length ? <section aria-label="Desks">
      <h3>Desks</h3>
      <div role="list">
        {desks.map(desk => <Row key={desk.id} title={desk.title} meta={`${DESK_STATE[desk.label]} · ${ago(desk.updatedAt, now)}`} href={deskHref(desk.id)} onOpen={() => openDesk(desk)} />)}
      </div>
    </section> : null}
    {yours.length ? <section aria-label="Started by you">
      <h3>Started by you</h3>
      <div role="list">
        {yours.filter(thread => thread.id !== here).map(thread => <Row key={thread.id} title={thread.displayTitle} meta={thread.latestAttentionAt ? `Your chat · active ${ago(thread.latestAttentionAt, now)}` : "Your chat"} onOpen={() => onOpen(thread.id)} />)}
      </div>
    </section> : null}
  </>;
}
