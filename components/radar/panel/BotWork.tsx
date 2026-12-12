import { useMemo } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowUpRight01Icon from "@hugeicons/core-free-icons/ArrowUpRight01Icon";
import { useWaits } from "@/lib/bots/live";
import { openRoute } from "@/lib/bots/route";
import { deskHref } from "@/lib/bots/words";
import type { BoardRow } from "../board";
import { ago } from "../elapsed";
import { Home } from "../home/Home";

export function BotWork({ row, yours, here, now, onOpen, onExit }: {
  row: BoardRow;
  yours: readonly PluginSidebarThread[];
  here: string | null;
  now: number;
  onOpen: (threadId: string, messageSeq?: number) => void;
  onExit?: () => void;
}) {
  const { bot } = row;
  const live = useWaits({ bot: bot.key, now });
  const rows = useMemo(() => [row], [row]);
  const others = yours.filter(thread => thread.id !== here);
  return <Home live={live} now={now} rows={rows} only={bot.key} loose={others}
    nav={{ openThread: onOpen, openDesk: desk => { onExit?.(); openRoute(deskHref(desk.id)); } }}
    threads={others.length ? <section className="home-chats" aria-label="Started by you">
      <header className="home-head"><h2>Started by you</h2></header>
      {others.map(thread => <button key={thread.id} className="home-line" type="button" onClick={() => onOpen(thread.id)}>
        <span className="home-line-body">
          <bdi dir="auto">{bot.private ? "Private chat" : thread.displayTitle}</bdi>
          {thread.latestAttentionAt ? <small>Active {ago(thread.latestAttentionAt, now)}</small> : null}
        </span>
        <HugeiconsIcon icon={ArrowUpRight01Icon} aria-hidden="true" />
      </button>)}
    </section> : null} />;
}
