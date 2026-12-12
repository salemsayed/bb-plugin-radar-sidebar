import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { experimental_useSidebarThreads, useBbNavigate } from "@get-bb/plugin-sdk/app";
import { useBotRoster, useWaits } from "@/lib/bots/live";
import type { RosterBot } from "@/lib/bots/roster";
import { atMessage } from "./threadActions";
import { useThreadClaims } from "./useThreadClaims";
import { StageFace } from "./StageFace";
import { botStyle } from "./bots";
import { boardRows } from "./board";
import type { RowLook } from "./botLook";
import { AnswerDrafts } from "./needs/Drafts";
import { BotWork } from "./panel/BotWork";

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function BotPanelTab({ threadId }: { threadId: string }) {
  const roster = useBotRoster(true);
  const bot = roster.find(entry => entry.current === threadId);
  if (!bot) return <p className="bot-panel-empty">{roster.length ? "This chat is not a bot's." : "Loading bot work…"}</p>;
  return <BotPanel key={bot.key} bot={bot} here={threadId} />;
}

function statusWords(look: RowLook): string {
  if (look.kind === "ask") return look.line;
  if (look.kind === "live") return look.helpers ? `Working · ${look.helpers} ${look.helpers === 1 ? "worker" : "workers"} running` : look.line;
  return look.badge === "wait" ? look.line : "Idle";
}

function BotPanel({ bot, here }: { bot: RosterBot; here: string }) {
  const now = useNow();
  const claims = useThreadClaims();
  const navigate = useBbNavigate();
  const { threads } = experimental_useSidebarThreads();
  const live = useWaits({ bot: bot.key, now });
  const row = useMemo(() => boardRows({ roster: [bot], waits: live.waits, threads, now, activeThreadId: here })[0]!, [bot, live.waits, threads, now, here]);
  const look = row.look;
  const go = (id: string, messageSeq?: number) => { if (id !== here || messageSeq !== undefined) navigate.toThread(id, atMessage(messageSeq)); };
  return <div className="bot-panel" data-kind={look.kind} style={{ "--bot-hue": botStyle(bot.key, bot.name).hue } as CSSProperties}>
    <header className="bot-hero">
      <StageFace botKey={bot.key} name={bot.name} pose={look.pose} size={64} />
      <div className="bot-hero-copy">
        <h2>{bot.name}</h2>
        <p className="bot-status">{statusWords(look)}</p>
      </div>
    </header>
    <div className="bot-panel-body bot-work">
      <AnswerDrafts waits={live.waits}>
        <BotWork row={row} yours={claims.byBot[bot.key] ?? []} here={here} now={now} onOpen={go} />
      </AnswerDrafts>
    </div>
  </div>;
}
