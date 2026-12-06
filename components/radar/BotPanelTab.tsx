import { DeskHistory } from "./DeskHistory";
import { useBotRoster } from "./useBotRoster";
import { DeskThreads } from "./DeskThreads";
import { Icon } from "@/components/ui/icon";
import { useThreadClaims } from "./useThreadClaims";
import { useVisibleSurface } from "@/lib/useVisibleSurface";
import { useEffect, useMemo, useState, useRef, type CSSProperties, type ReactNode } from "react";
import { showMessage } from "@/lib/messageLink";
import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { isClosed, isSameLocalDay, needsYou, sortDesks, type Attempt, type BotTaskRow, type BotTasksBot, type CanonicalDeskLink, type TaskUpdate } from "@/lib/botTasks";
import { refreshBotTasks, useBotTasks } from "./useBotTasks";
import { StaleLine } from "./StaleLine";
import { asOf } from "./BotsView";
import { applyNotNow, useNotNow } from "@/lib/notNow";
import { applyUpdatesSeen, markAllUpdatesSeen, markUpdateSeen, useUpdatesSeen } from "@/lib/updatesSeen";
import { UPDATE_KIND } from "./panel/status";
import { updateTarget } from "./panel/UpdatesSection";
import { useBotWorkers } from "./useDispatchWorkers";
import { ago } from "./elapsed";
import { workerNames } from "./workText";
import { StageFace } from "./StageFace";
import { awaitedPerson, deskNeedLine, rowLook, stageText, stageTitle, taskAsk, waitLine } from "./stage";
import { boxAnswers, isRecommended, needItems, oneForm, type NeedItem, type StaleNote } from "./NeedsSummary";
import { AnswerLabel, answerName } from "./AnswerLabel";
import { answerRow } from "./answerRow";
import { requestFill } from "@/lib/composerFill";
import { armAskStrip } from "@/lib/askStrip";
import { botStyle, shortBotName } from "./bots";

export const BOT_TAB = { id: "bot", context: { kind: "thread" as const }, availability: "fixed" as const };

export function useIsBotThread({ threadId }: { threadId: string }): boolean {
  return useBotRoster(true).some(bot => bot.current === threadId);
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function BotPanelTab({ threadId }: { threadId: string }) {
  const key = useBotRoster(true).find(bot => bot.current === threadId)?.key;
  const { data: raw, status } = useBotTasks(!!key, key);
  const later = useNotNow();
  const now = useNow();
  const [retrying, setRetrying] = useState(false);
  const seen = useUpdatesSeen(status === "ready" ? raw : null);
  const data = raw ? applyUpdatesSeen(applyNotNow(raw, later), seen) : raw;
  const bot = data?.bots.find(b => b.coordinatorThreadId === threadId);
  if (key && !data) return <p className="bot-panel-empty">{status === "loading" ? "Loading bot work…" : "Bot work is unavailable."}</p>;
  if (!bot) return <p className="bot-panel-empty">This chat is not a bot's.</p>;
  const stale = status === "error" && data ? { asOf: asOf(data.observedAt, now), retrying, onRetry: () => { setRetrying(true); void refreshBotTasks(key).finally(() => setRetrying(false)); } } : null;
  return <BotPanel key={bot.key} bot={bot} canonicalLinks={data?.canonicalLinks?.[bot.key]} here={threadId} stale={stale} />;
}

function statusWords(look: ReturnType<typeof rowLook>): string {
  if (look.kind === "ask") return "Needs you";
  if (look.pose === "blocked") return "Stuck";
  if (look.kind === "live") return look.helpers ? `Working · ${look.helpers} ${look.helpers === 1 ? "worker" : "workers"} running` : look.pose === "checking" ? "Checking a result" : "Working";
  if (look.pose === "offline") return "Machine off";
  if (look.badge === "wait") return "Waiting";
  return "Idle";
}

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "long" });
function doneDay(at: number, now: number): string {
  const day = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  return Math.round((day(now) - day(at)) / 86_400_000) === 1 ? "yesterday" : weekday.format(new Date(at));
}

function closedWord(task: BotTaskRow): string {
  return /^Closed by (?:Salem|you)\b/i.test(task.line) ? "Closed by you" : "Done";
}

function capitalize(text: string): string {
  return text ? text[0]!.toUpperCase() + text.slice(1) : text;
}


function waitWhen(task: BotTaskRow, now: number, botName: string): string {
  if (task.displayState === "offline") return "Its machine is off";
  if (task.displayState === "ready" || /^filed\.\s*not started/i.test(task.line)) return "Not started yet";
  const line = capitalize(waitLine(task, now, botName));
  const who = awaitedPerson(task);
  return who && !line.includes(who) ? `Waiting on ${who} · ${line[0]!.toLowerCase()}${line.slice(1)}` : line;
}

function busyWords(task: BotTaskRow, botName: string): string {
  if (task.displayState === "checking") return "Checking the result";
  if (task.displayState === "queued") return "Queued, starts soon";
  if (task.displayState === "working") return `${botName} is working on it`;
  return stageText(task.line) || "Stuck";
}

function Row({ title, meta, detail, impact, target, messageSeq, here, done, live, ask, after, onOpen, onContinue }: {
  title: string; meta: string; detail?: string; impact?: string; target: string | null; messageSeq?: number; here: string; done?: boolean; live?: boolean; ask?: boolean; after?: ReactNode;
  onOpen: (id: string, messageSeq?: number) => void; onContinue?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const opens = !!target && (target !== here || messageSeq !== undefined);
  const more = !opens && (!!detail || !!onContinue);
  const cls = ["bot-item", done ? "bot-item-done" : "", ask ? "bot-item-ask" : "", opens ? "bot-item-opens" : ""].filter(Boolean).join(" ");
  const body = <>
    <span className="bot-item-title">{live ? <i className="bot-live-dot" aria-hidden="true" /> : null}<span dir="auto">{title}</span></span>
    {impact ? <span className="bot-item-impact" dir="auto">{impact}</span> : null}
    <span className={ask ? "bot-item-meta bot-item-kicker" : "bot-item-meta"} dir="auto">{meta}</span>
    {opens || more ? <span className="bot-item-go" aria-hidden="true"><Icon name={opens ? "ArrowUpRight" : open ? "ChevronUp" : "ChevronDown"} aria-hidden="true" /></span> : null}
  </>;
  if (!opens && !more) return after ? <div className="bot-item-wrap" role="listitem" data-ask={ask || undefined}><div className={cls}>{body}</div>{after}</div> : <div className={cls} role="listitem">{body}</div>;
  return <div className="bot-item-wrap" role="listitem" data-open={open || undefined} data-ask={ask && after ? "" : undefined}>
    <button type="button" className={cls} aria-label={`${title}.${impact ? ` ${impact}` : ""} ${meta}.${opens ? " Open its chat" : open ? " Hide details" : " Show details"}`} aria-expanded={opens ? undefined : open}
      onClick={() => opens ? onOpen(target!, messageSeq) : setOpen(value => !value)}>{body}</button>
    {after}
    {open ? <div className="bot-item-more">
      {detail ? <p dir="auto">{detail}</p> : null}
      {onContinue ? <button type="button" className="bot-item-continue" onClick={onContinue}>Continue in chat</button> : null}
    </div> : null}
  </div>;
}

function BotPanel({ bot, canonicalLinks, here, stale }: { bot: BotTasksBot; canonicalLinks?: readonly CanonicalDeskLink[]; here: string; stale: StaleNote | null }) {
  const now = useNow();
  const claims = useThreadClaims();
  const navigate = useBbNavigate();
  const one = useMemo(() => ({ bots: [bot], questions: [], notFiled: [], observedAt: 0 }), [bot]);
  const root = useRef<HTMLDivElement>(null);
  const visible = useVisibleSurface(root);
  const snapshot = useBotWorkers(one, visible);
  const running = (snapshot.byBot[bot.key] ?? []).filter(a => a.threadId !== bot.coordinatorThreadId);
  const look = rowLook(bot, { running: running.length, runningTitle: running[0]?.title, chatting: snapshot.chat.has(bot.key), unread: false, now });
  const open = bot.tasks.filter(t => !isClosed(t.displayState));
  const asks = open.filter(t => t.displayState === "needs");
  const deskAsks = sortDesks(bot.desks.filter(needsYou));
  const linkedDeskIds = new Set((canonicalLinks ?? []).map(link => link.deskId));
  const panelDesks = bot.desks.filter(d => !needsYou(d) && !linkedDeskIds.has(d.id));
  const names = workerNames(running, attempt => stageTitle(bot.tasks.find(t => (snapshot.byTask[t.id] ?? []).some(a => a.threadId === attempt.threadId))?.title || "Worker"));
  const titleOf = (attempt: Attempt) => names.get(attempt.threadId) ?? "Worker";
  const known = snapshot.known.has(bot.key);
  const busyTasks = open.filter(t => (t.displayState === "working" || t.displayState === "queued" || t.displayState === "retrying" || t.displayState === "overdue" || t.displayState === "checking") && !(snapshot.byTask[t.id] ?? []).some(a => a.state === "running"));
  const askTitles = new Set(asks.map(t => stageTitle(t.title).toLowerCase()));
  const waiting = open.filter(t => (t.displayState === "waiting" || t.displayState === "ready" || t.displayState === "offline") && !askTitles.has(stageTitle(t.title).toLowerCase()))
    .sort((a, b) => (a.wakeAt ?? Infinity) - (b.wakeAt ?? Infinity));
  const closed = bot.tasks.filter(t => t.displayState === "done" && t.completedAt !== undefined).sort((a, b) => b.completedAt! - a.completedAt!);
  const done = closed.filter(t => isSameLocalDay(t.completedAt!, now));
  const awaited = [...new Set(waiting.map(awaitedPerson))];
  const headerWords = statusWords(look) === "Waiting" && awaited.length === 1 && awaited[0] && waiting.every(t => t.waitFor === "someone else") ? `Waiting on ${awaited[0]}` : statusWords(look);
  const earlier = closed.filter(t => !isSameLocalDay(t.completedAt!, now) && now - t.completedAt! < 7 * 86_400_000).slice(0, Math.max(3, 6 - done.length));
  const go = (id: string, messageSeq?: number) => {
    if (id !== here) navigate.toThread(id);
    if (messageSeq !== undefined) showMessage(id, messageSeq);
  };
  const openDeskOrThread = (id: string, messageSeq?: number) => {
    const detail = { threadId: id, handled: false };
    window.dispatchEvent(new CustomEvent("bb:orchestrator-mode:open-desk", { detail }));
    if (detail.handled) return;
    go(id, messageSeq);
  };
  const shortName = shortBotName(bot.name);
  const cont = (task: BotTaskRow) => () => window.dispatchEvent(new CustomEvent("bb:orchestrator-mode:continue-task", { detail: { threadId: bot.coordinatorThreadId, taskId: task.id, label: stageTitle(task.title).slice(0, 80) } }));
  const lineOf = (task: BotTaskRow) => {
    const text = stageText(task.line).replace(/^(?:waiting (?:for|on) [^:]{1,40}|with the bot|working|queued|checking):\s*/i, "").replace(/\s*·\s*(?:wakes|next check)\b.*$/i, "").replace(/^\w/, c => c.toUpperCase());
    return text && text.toLowerCase() !== stageTitle(task.title).toLowerCase() ? text : "";
  };
  const hue = botStyle(bot.key, bot.name).hue;
  const updates = [...bot.updates].sort((a, b) => b.updatedAt - a.updatedAt);
  const jumpTo = (update: TaskUpdate) => (id: string, messageSeq?: number) => {
    void markUpdateSeen(bot.key, update);
    (updateTarget(update) === "desk" ? openDeskOrThread : go)(id, messageSeq);
  };
  const updateMeta = (update: TaskUpdate) => [UPDATE_KIND[update.kind].words, update.summary, update.moveCount > 1 ? `${update.moveCount} moves` : "", ago(update.updatedAt, now)].filter(Boolean).join(" \u00b7 ");
  const askItems = new Map(needItems(one).map(item => [item.id, item]));
  const answer = (item: NeedItem, label: string) => {
    armAskStrip({ key: item.id, questionId: item.notNowKey, threadId: item.threadId, messageSeq: item.messageSeq, question: item.what, title: item.title, options: item.options ?? [], botName: item.botName, askedAt: item.at, ...(item.consequence ? { consequence: item.consequence } : {}), ...(item.recommended ? { recommended: item.recommended } : {}) });
    requestFill(item.threadId, label, boxAnswers(item), true, item.id);
    go(item.threadId, item.messageSeq);
  };
  const answersFor = (task: BotTaskRow) => {
    const item = askItems.get(`ask:${task.id}`);
    const labels = item ? boxAnswers(item) : [];
    if (!item || !labels.length) return undefined;
    return <div className="bot-item-answers radar-answers" role="group" aria-label={`Answers to: ${item.what}`} data-count={labels.length} ref={answerRow}>
      {labels.map(label => <button key={label} type="button" className="bot-item-answer radar-answer" aria-label={`Send ${answerName(label, isRecommended(item, label))} to ${item.botName}`} title="Sends this reply in the chat"
        onClick={() => answer(item, label)}><AnswerLabel label={label} all={labels} recommended={isRecommended(item, label)} /></button>)}
    </div>;
  };
  return <div ref={root} className="bot-panel" data-kind={look.kind} style={{ "--bot-hue": hue } as CSSProperties}>
    <header className="bot-hero">
      <StageFace botKey={bot.key} name={bot.name} pose={look.pose === "idle" && look.badge === "wait" ? "waiting" : look.pose} size={64} />
      <div className="bot-hero-copy">
        <h2>{bot.name}</h2>
        <p className="bot-status">{known || look.kind !== "live" ? headerWords : "\u00a0"}</p>
      </div>
    </header>
    <div className="bot-panel-body">
      {stale ? <StaleLine stale={stale} className="bot-panel-stale" /> : null}
      {asks.length || deskAsks.length ? <section aria-label="Needs you">
        <h3>Needs you</h3>
        <div role="list">
          {asks.map(t => <Row key={t.id} ask title={oneForm(taskAsk(t), stageTitle(t.title), t.needs?.options?.length ?? 0)} meta={t.needs?.askedAt !== undefined ? `${stageTitle(t.title)} \u00b7 asked ${ago(t.needs.askedAt, now)}` : stageTitle(t.title)} impact={t.needs?.consequence ?? ""} messageSeq={t.needs?.messageSeq} target={t.needs?.threadId ?? t.conversationThreadId ?? null} here={here} onOpen={go} after={answersFor(t)} />)}
          {deskAsks.map(d => <Row key={`desk:${d.id}`} ask title={deskNeedLine(d)} meta={`${d.label} \u00b7 ${ago(d.updatedAt, now)}`} target={d.threadId ?? null} here={here} onOpen={openDeskOrThread} />)}
        </div>
      </section> : null}
      {updates.length ? <section aria-label="Unseen updates">
        <header className="bot-updates-head">
          <h3>Unseen updates</h3>
          <button type="button" className="bot-updates-all" aria-label={`Mark all ${updates.length} updates seen`} onClick={() => { void markAllUpdatesSeen(bot.key, updates); }}>Mark all seen</button>
        </header>
        <div role="list">
          {updates.map(u => <Row key={u.key} title={u.title || UPDATE_KIND[u.kind].words} meta={updateMeta(u)} target={u.threadId} messageSeq={u.messageSeq} here={here} onOpen={jumpTo(u)}
            after={<div className="bot-update-acts"><button type="button" className="bot-item-continue" aria-label={`Mark ${u.title || UPDATE_KIND[u.kind].words} seen`} onClick={() => { void markUpdateSeen(bot.key, u); }}>Seen</button></div>} />)}
        </div>
      </section> : null}
      <section aria-label="Now">
        <h3>Now</h3>
        {!known && (busyTasks.length || look.kind === "live") ? <p className="bot-quiet" aria-busy="true">{"\u00a0"}</p> : running.length || busyTasks.length ? <div role="list">
          {running.map(a => <Row key={a.threadId} live title={titleOf(a)} meta={a.startedAt != null ? `Started ${ago(a.startedAt, now)}` : "Worker"} target={a.threadId} here={here} onOpen={go} />)}
          {busyTasks.map(t => <Row key={t.id} title={stageTitle(t.title)} meta={busyWords(t, shortName)} detail={lineOf(t)} target={t.conversationThreadId ?? null} here={here} onOpen={go} onContinue={cont(t)} />)}
        </div> : <p className="bot-quiet">{snapshot.chat.has(bot.key) ? `${shortName} is replying in this chat.` : "Nothing running right now."}</p>}
      </section>
      {waiting.length ? <section aria-label="Waiting">
        <h3>Waiting</h3>
        <div role="list">{waiting.map(t => <Row key={t.id} title={stageTitle(t.title)} meta={waitWhen(t, now, bot.name)} detail={lineOf(t)} target={t.conversationThreadId ?? null} here={here} onOpen={go} onContinue={cont(t)} />)}</div>
      </section> : null}
      <DeskHistory key={bot.key} bot={bot.key} onOpen={openDeskOrThread} />
      <DeskThreads desks={panelDesks} now={now} onOpen={openDeskOrThread} />
      {(claims.byBot[bot.key] ?? []).length ? <section aria-label="Started by you">
        <h3>Started by you</h3>
        <div role="list">{(claims.byBot[bot.key] ?? []).map(thread => <Row key={thread.id} title={thread.displayTitle} meta={thread.latestAttentionAt ? `Your chat · active ${ago(thread.latestAttentionAt, now)}` : "Your chat"} target={thread.id} here={here} onOpen={go} />)}</div>
      </section> : null}
      {done.length ? <section aria-label="Done today">
        <h3>Done today</h3>
        <div role="list">
          {done.map(t => <Row key={t.id} done title={stageTitle(t.title)} meta={`${closedWord(t)} ${ago(t.completedAt!, now)}`} detail={t.outcome ? stageText(t.outcome) : ""} target={t.conversationThreadId ?? null} here={here} onOpen={go} />)}
        </div>
      </section> : null}
      {earlier.length ? <section aria-label="Earlier this week">
        <h3>Earlier this week</h3>
        <div role="list">
          {earlier.map(t => <Row key={t.id} done title={stageTitle(t.title)} meta={`${closedWord(t)} ${doneDay(t.completedAt!, now)}`} detail={t.outcome ? stageText(t.outcome) : ""} target={t.conversationThreadId ?? null} here={here} onOpen={go} />)}
        </div>
      </section> : null}
    </div>
  </div>;
}
