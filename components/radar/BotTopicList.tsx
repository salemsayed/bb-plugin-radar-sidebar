import { useEffect, useState, type CSSProperties } from "react";
import { Icon } from "@/components/ui/icon";
import { archivedTopics, canArchive, openTopics, pastTopics, topicLabel, topicLine, topicTone, type BotTopicView } from "@/lib/botTopics";
import { ago, elapsed } from "./elapsed";
import { botStyle } from "./bots";
import { clearsLine } from "./taskLines";
import { recentlyReopened, type TopicActionState, type TopicActions } from "./topicActions";

export interface TopicRowProps {
  topic: BotTopicView;
  now: number;
  current: boolean;
  local: TopicActionState | null;
  onOpen: (topic: BotTopicView) => void;
  onArchive: (topic: BotTopicView) => void;
}

export function topicPill(topic: Pick<BotTopicView, "kind" | "state" | "wakeAt">, now: number): string {
  return topic.state === "waiting" && topic.wakeAt != null && topic.wakeAt > now ? `Until ${clearsLine(topic.wakeAt, now)}` : topicLabel(topic);
}

export function TopicRow({ topic, now, current, local, onOpen, onArchive }: TopicRowProps) {
  const label = topicPill(topic, now);
  const archiving = local?.action === "archive" && local.status === "pending";
  const failed = local?.action === "archive" && local.status === "failed";
  const line = failed ? "Couldn't archive. Try again." : topicLine(topic);
  const age = ago(topic.updatedAt, now);
  const title = topic.title || "Untitled topic";
  const archivable = canArchive(topic);
  return <div role="listitem" className="bot-topic" data-state={topic.state} data-kind={topic.kind} data-tone={topicTone(topic)}
    data-current={current || undefined} data-busy={archiving || undefined} data-failed={failed || undefined} data-archivable={archivable || undefined}>
    <button type="button" className="bot-topic-open" data-rove={`topic:${topic.threadId}`} aria-current={current ? "page" : undefined}
      aria-label={[title, label, line, `updated ${age}`].filter(Boolean).join(". ") + (topic.kind === "desk" ? ". Open its desk" : ". Open its chat")}
      title={title} onClick={() => onOpen(topic)}>
      <span className="bot-topic-dot" aria-hidden="true" />
      <span className="bot-topic-main">
        <span className="bot-topic-head">
          <span className="bot-topic-title"><bdi dir="auto">{title}</bdi></span>
          <span className="bot-topic-age" aria-hidden="true" title={age}>{elapsed(topic.updatedAt, now)}</span>
        </span>
        <span className="bot-topic-sub" aria-hidden="true">
          <span className="bot-topic-pill">{label}</span>
          {line ? <span className="bot-topic-line"><bdi dir="auto">{line}</bdi></span> : null}
        </span>
      </span>
    </button>
    {archivable ? <button type="button" className="bot-topic-archive" disabled={archiving} aria-busy={archiving || undefined}
      aria-label={archiving ? `Archiving ${title}` : `Archive ${title}`} title={archiving ? "Archiving…" : failed ? "Couldn't archive. Try again" : "Archive"}
      onClick={event => { event.stopPropagation(); onArchive(topic); }}>
      <Icon name={archiving ? "Loading" : "Archive"} aria-hidden="true" />
    </button> : null}
  </div>;
}

export interface ArchivedRowProps {
  topic: BotTopicView;
  now: number;
  current: boolean;
  local: TopicActionState | null;
  onOpen: (topic: BotTopicView) => void;
  onReopen: (topic: BotTopicView) => void;
}

export function ArchivedRow({ topic, now, current, local, onOpen, onReopen }: ArchivedRowProps) {
  const reopening = local?.action === "reopen" && local.status === "pending";
  const failed = local?.action === "reopen" && local.status === "failed";
  const title = topic.title || "Untitled topic";
  const when = `Archived ${ago(topic.archivedAt ?? topic.updatedAt, now)}`;
  const line = failed ? "Couldn't reopen. Try again." : when;
  return <div role="listitem" className="bot-topic" data-state="archived" data-kind={topic.kind} data-tone="quiet" data-archived=""
    data-current={current || undefined} data-busy={reopening || undefined} data-failed={failed || undefined}>
    <button type="button" className="bot-topic-open" data-rove={`archived:${topic.threadId}`} aria-current={current ? "page" : undefined}
      aria-label={`${title}. ${line}. Open its chat`} title={title} onClick={() => onOpen(topic)}>
      <span className="bot-topic-dot" aria-hidden="true" />
      <span className="bot-topic-main">
        <span className="bot-topic-head"><span className="bot-topic-title"><bdi dir="auto">{title}</bdi></span></span>
        <span className="bot-topic-sub" aria-hidden="true"><span className="bot-topic-line">{line}</span></span>
      </span>
    </button>
    <button type="button" className="bot-topic-reopen" disabled={reopening} aria-busy={reopening || undefined} aria-label={`Reopen ${title}`}
      onClick={event => { event.stopPropagation(); onReopen(topic); }}>{reopening ? "Reopening…" : "Reopen"}</button>
  </div>;
}

type History = { status: "loading" } | { status: "error" } | { status: "ready"; topics: BotTopicView[] };

export function useTopicHistory(open: boolean, botKey: string, archivedCount: number, actions: Pick<TopicActions, "history" | "revision">): [History, () => void] {
  const [state, setState] = useState<History>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setState(previous => previous.status === "ready" ? previous : { status: "loading" });
    actions.history(botKey).then(
      topics => { if (live) setState({ status: "ready", topics: archivedTopics(topics) }); },
      () => { if (live) setState({ status: "error" }); },
    );
    return () => { live = false; };
  }, [open, botKey, archivedCount, actions.revision, attempt]);
  return [state, () => setAttempt(value => value + 1)];
}

export interface BotTopicListProps {
  bot: { key: string; name: string; archivedTopicsCount?: number };
  topics: readonly BotTopicView[];
  id?: string;
  activeThreadId: string | null;
  now: number;
  actions: TopicActions;
  onOpenTopic: (topic: BotTopicView) => void;
}

export function BotTopicList({ bot, topics, id, activeThreadId, now, actions, onOpenTopic }: BotTopicListProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const archived = bot.archivedTopicsCount ?? 0;
  const [history, retry] = useTopicHistory(historyOpen, bot.key, archived, actions);
  const shown = openTopics(topics);
  const historyId = id ? `${id}-history` : undefined;
  const reopen = (topic: BotTopicView) => { void actions.reopen(topic.threadId); };
  const archive = (topic: BotTopicView) => { void actions.archive(topic.threadId); };
  const reopened = (topic: BotTopicView) => recentlyReopened(actions.status(topic.threadId), now);
  const past = history.status === "ready" ? pastTopics(history.topics, topics, reopened) : [];
  if (!shown.length && !archived) return null;
  return <div className="bot-topics" id={id} role="group" aria-label={`${bot.name} topics`} style={{ "--bot-hue": botStyle(bot.key, bot.name).hue } as CSSProperties}>
    {shown.length ? <div className="bot-topics-list" role="list">
      {shown.map(topic => <TopicRow key={topic.threadId} topic={topic} now={now} current={activeThreadId === topic.threadId}
        local={actions.status(topic.threadId)} onOpen={onOpenTopic} onArchive={archive} />)}
    </div> : null}
    {archived > 0 ? <button type="button" className="bot-topics-history" data-rove={`history:${bot.key}`} aria-expanded={historyOpen} aria-controls={historyOpen ? historyId : undefined}
      aria-label={`${historyOpen ? "Hide" : "Show"} ${archived} archived ${archived === 1 ? "topic" : "topics"}`}
      onClick={() => setHistoryOpen(value => !value)}>
      <span>History ({archived})</span>
      <Icon name={historyOpen ? "ChevronDown" : "ChevronRight"} aria-hidden="true" />
    </button> : null}
    {historyOpen ? <div className="bot-topics-archive" id={historyId} aria-label={`${bot.name} archived topics`} role="region">
      {history.status === "loading" ? <p className="bot-topics-note" aria-busy="true">Loading history…</p>
        : history.status === "error" ? <p className="bot-topics-note" data-failed="">Couldn't load history. <button type="button" className="bot-topics-retry" onClick={retry}>Try again</button></p>
        : past.length === 0 ? <p className="bot-topics-note">No archived topics.</p>
        : <div role="list">
          {past.map(topic => <ArchivedRow key={topic.threadId} topic={topic} now={now} current={activeThreadId === topic.threadId}
            local={actions.status(topic.threadId)} onOpen={onOpenTopic} onReopen={reopen} />)}
        </div>}
    </div> : null}
  </div>;
}
