import { ChoiceMedia } from "./ChoiceMedia";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import type { ItemWrite, Reminder } from "@/lib/bots/calls";
import type { Alert, Item, Question } from "@/lib/bots/shapes";
import { headline, type BotRef, type ItemRow } from "@/lib/bots/waits";
import { choicesOf, clock, direction, MAX_ANSWER, MAX_QUESTION, offersDone, stacked } from "@/lib/bots/words";
import type { SwipeActionView } from "@/lib/swipe";
import { shortBotName } from "../bots";
import { useRowSwipe } from "../useRowSwipe";
import { LinkedText } from "./LinkedText";
import { BotFace } from "../BotFace";
import { useAnswerDraft } from "./Drafts";
import { QuestionForm } from "./QuestionForm";
import { replyDeadline } from "./reminder";
import { ReplyPreview } from "./ReplyPreview";

const LATER: SwipeActionView = { id: "snooze", label: "Later", icon: "Clock", removes: false };
const DONE: SwipeActionView = { id: "done", label: "Done", icon: "Check", removes: false };
const SEEN: SwipeActionView = { id: "done", label: "Seen", icon: "Check", removes: false };


export interface CardActions {
  busy: ItemWrite | undefined;
  error: string | undefined;
  run(action: ItemWrite, answer?: string, until?: Reminder): void;
  openThread(threadId: string, messageSeq?: number): void;
  openAsked(): void;
  openDesk?: () => void;
  undo?: () => void;
}

export interface CardFold { open: boolean; toggle(): void }

export function ItemCard({ row, now, hidden, fold, onReveal, actions, history }: {
  row: ItemRow; now: number; hidden: boolean; fold: CardFold | null; onReveal: () => void; actions: CardActions;
  history?: ReactNode;
}) {
  const { item, hold } = row;
  if (hold?.conflict) return <p className="rw-row" role="status">Changed elsewhere. Your action wasn’t applied.</p>;
  if (hold) return <Receipt item={hold.item} action={hold.action} botName={row.bot.name} hidden={hidden} now={now}
    actions={actions} reversible={!!hold.before} />;
  if (item.state === "withdrawn") return <ClosedRow item={item} botName={row.bot.name} hidden={hidden} onReveal={onReveal} actions={actions} />;
  if (fold && !fold.open) return <Peek item={item} bot={row.bot} now={now} hidden={hidden} onOpen={fold.toggle} actions={actions} />;
  return <OpenCard item={item} bot={row.bot} now={now} hidden={hidden} onFold={fold ? fold.toggle : null} onReveal={onReveal} actions={actions} history={hidden ? null : history} />;
}

function privateLabel(kind: Item["kind"]): string {
  return kind === "alert" ? "Private alert" : "Private question";
}

export function ItemSwipe({ item, hidden, actions, children }: {
  item: Item; hidden: boolean; actions: CardActions; children: ReactNode;
}) {
  return <Swipe className="home-select" {...swipeOf(item, hidden, actions)}>{children}</Swipe>;
}

function swipeOf(item: Item, hidden: boolean, actions: CardActions) {
  return {
    state: item.state,
    enabled: actions.busy === undefined && !hidden,
    restoreKey: `${item.id}:${item.state}`,
    right: offersDone(item) ? DONE : null,
    left: item.state === "later" ? null : LATER,
    onCommit: (action: SwipeActionView) => actions.run(action.id === "done" ? "seen" : "later"),
  };
}

function Swipe({ right, left, enabled, restoreKey, onCommit, children, className, state }: {
  right: SwipeActionView | null; left: SwipeActionView | null; enabled: boolean; restoreKey: string;
  onCommit: (action: SwipeActionView) => void; children: ReactNode; className: string; state?: string;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const reveal = useRowSwipe({ rowRef, enabled, right, left, restoreKey, onCommit: action => onCommit(action) });
  return <div ref={rowRef} className={className} data-state={state}>
    {reveal?.action ? <div className={`radar-swipe-underlay rw-underlay rw-underlay-${reveal.side}`}>
      <button type="button" disabled={!enabled} onClick={() => reveal.action && onCommit(reveal.action)}>{reveal.action.label}</button>
    </div> : null}
    {children}
  </div>;
}

function Source({ item, bot, hidden, now, actions, onFold, children }: { item: Item; bot: BotRef; hidden: boolean; now: number; actions: CardActions; onFold: (() => void) | null; children?: ReactNode }) {
  const elsewhere = item.asker !== bot.chat;
  const verb = item.kind === "alert" ? "tells you" : "asks";
  return <header className="rw-source">
    <BotFace botKey={bot.key} name={bot.name} pose={item.kind === "alert" ? "idle" : "asking"} size={20} />
    <span className="rw-who">
      <b>{`${shortBotName(bot.name)} ${verb}`}</b>
      {elsewhere && !hidden ? <>
        {" for "}
        <button type="button" className="rw-link" onClick={() => actions.openThread(item.asker)}>{item.askerTitle ?? "a different chat"}</button>
      </> : null}
      <time className="rw-time" dateTime={new Date(item.openedAt).toISOString()}>{clock(item.openedAt, now)}</time>
    </span>
    {children}
    {onFold ? <button type="button" className="rw-fold" aria-expanded={true} aria-label="Show less" title="Show less" onClick={onFold}>
      <Icon name="ChevronDown" aria-hidden="true" />
    </button> : null}
  </header>;
}

function laterText(item: Item, bot: BotRef, now: number): string {
  return `${shortBotName(bot.name)} · ${item.laterUntil !== null ? `back ${clock(item.laterUntil, now)}` : "Later"}`;
}

function Peek({ item, bot, now, hidden, onOpen, actions }: { item: Item; bot: BotRef; now: number; hidden: boolean; onOpen: () => void; actions: CardActions }) {
  const alert = item.kind === "alert";
  const tick = offersDone(item) && !hidden;
  return <Swipe className="rw-peek" {...swipeOf(item, hidden, actions)}>
    <button type="button" className="rw-peek-open" aria-expanded={false} onClick={onOpen}>
      <span className="rw-dot" aria-hidden="true" />
      <span className="rw-row-text">
        <span className="rw-row-title">{hidden ? privateLabel(item.kind) : <bdi dir="auto">{headline(item)}</bdi>}</span>
        <span className="rw-row-state">
          {item.state === "later" ? replyDeadline(item, now, hidden) ?? laterText(item, bot, now) : <>
            {alert ? "Tells you" : "Asks you"}
            {" · "}
            <time dateTime={new Date(item.openedAt).toISOString()}>{clock(item.openedAt, now)}</time>
          </>}
        </span>
      </span>
      {tick ? null : <Icon name="ChevronDown" aria-hidden="true" />}
    </button>
    {tick ? <button type="button" className="rw-tick" aria-label={`Done: ${headline(item, 60)}`} title="Done"
      disabled={actions.busy !== undefined} aria-busy={actions.busy === "seen" || undefined} onClick={() => actions.run("seen")}>
      <span className="rw-tick-ring"><Check /></span>
    </button> : null}
    {actions.error ? <span className="rw-note" role="alert">{actions.error}</span> : null}
  </Swipe>;
}

function Hidden({ kind, onReveal }: { kind: Item["kind"]; onReveal: () => void }) {
  return <div className="rw-hidden">
    <span>{privateLabel(kind)}</span>
    <button type="button" className="rw-link" onClick={onReveal}>Show</button>
  </div>;
}

function OpenCard({ item, bot, now, hidden, onFold, onReveal, actions, history }: {
  item: Item; bot: BotRef; now: number; hidden: boolean; onFold: (() => void) | null; onReveal: () => void; actions: CardActions;
  history?: ReactNode;
}) {
  const [expanded, expand] = useState(false);
  return <Swipe className="rw-card" {...swipeOf(item, hidden, actions)}>
    <Source item={item} bot={bot} hidden={hidden} now={now} actions={actions} onFold={onFold}>
      {history ? <button className="rw-link rw-history" type="button" aria-expanded={expanded} onClick={() => expand(!expanded)}>Job history</button> : null}
    </Source>
    {expanded ? history : null}
    {hidden ? <Hidden kind={item.kind} onReveal={onReveal} />
      : item.kind === "question" ? <OpenQuestion key={JSON.stringify([item.id, item.body])} item={item} actions={actions} now={now} />
      : item.kind === "alert" ? <OpenAlert item={item} actions={actions} />
      : <p className="rw-question" dir="auto">{headline(item)}</p>}
    {actions.error ? <p className="rw-note" role="alert">{actions.error}</p> : null}
  </Swipe>;
}

export function Dismiss({ actions }: { actions: CardActions }) {
  return <button type="button" className="rw-link" disabled={actions.busy !== undefined} onClick={() => actions.run("dismiss")}>Dismiss</button>;
}

function Foot({ item, actions }: { item: Item; actions: CardActions }) {
  const busy = actions.busy !== undefined;
  const wait = item.replyWait;
  const [choosing, choose] = useState(false);
  const [date, setDate] = useState("");
  const until = Date.parse(date);
  return <>
    {choosing ? <div className="rw-schedule">
      {wait && (wait.status === "offered" || wait.status === "elapsed") ? (
        <button type="button" className="rw-link rw-on-reply" disabled={busy}
          onClick={() => actions.run("later", undefined, { onReply: wait.handoff })}>
          When {shortBotName(wait.name)} replies
          <small>Back tomorrow at 9 Cairo if there’s no reply.</small>
        </button>
      ) : null}
      <button type="button" className="rw-link" disabled={busy} onClick={() => actions.run("later")}>Tomorrow at 9 Cairo</button>
      <button type="button" className="rw-link" disabled={busy} onClick={() => actions.run("later", undefined, Date.now() + 7 * 86400000)}>In a week</button>
      <button type="button" className="rw-link" disabled={busy} onClick={() => actions.run("later", undefined, null)}>Park without reminder</button>
      <label>Local time<input type="datetime-local" value={date} onChange={event => setDate(event.target.value)} /></label>
      <button type="button" className="rw-link" disabled={busy || !(until > Date.now())} onClick={() => actions.run("later", undefined, until)}>Set time</button>
    </div> : null}
    <footer className="rw-foot">
    <button type="button" className="rw-link" aria-expanded={choosing} disabled={busy} onClick={() => choose(!choosing)}>{choosing ? "Cancel" : item.state === "later" ? "Reschedule" : "Later"}</button>
    {item.state === "later" ? <button type="button" className="rw-link" disabled={busy} onClick={() => actions.run("reopen")}>Bring back</button> : null}
    {item.kind === "question" && !choosing ? <Dismiss actions={actions} /> : null}
    {actions.openDesk ? <button type="button" className="rw-link rw-quiet" onClick={actions.openDesk}>Open desk</button> : null}
    <button type="button" className={actions.openDesk ? "rw-link" : "rw-link rw-quiet"} onClick={actions.openAsked}>Open chat</button>
  </footer></>;
}

function OpenQuestion({ item, actions, now }: { item: Question; actions: CardActions; now: number }) {
  const { body, replyWait } = item;
  const updated = replyWait?.status === "answered" || replyWait?.status === "withdrawn";
  const name = replyWait && shortBotName(replyWait.name);
  const { text, fields, update } = useAnswerDraft(item);
  const busy = actions.busy !== undefined;
  const form = body.fields.length > 0;
  const editor = useRef<HTMLTextAreaElement>(null);
  const length = text.trim().length;
  useLayoutEffect(() => {
    const field = editor.current;
    if (!field || CSS.supports("field-sizing", "content")) return;
    field.style.height = "auto";
    field.style.height = (field.scrollHeight + 2) + "px";
  }, [text]);
  const choices = form ? [] : choicesOf(body.options, body.recommend);
  const talk = item.clarify;
  const asked = talk?.entries.at(-1);
  const pending = useRef(text);
  pending.current = text;
  useEffect(() => {
    if (asked?.by === "salem" && asked.text === pending.current.trim()) update({ text: "" });
  }, [asked?.at]);
  const typed = (event: FormEvent) => {
    event.preventDefault();
    if (!busy && length && length <= MAX_ANSWER) actions.run("answer", text);
  };
  const ask = () => {
    if (!busy && length && length <= MAX_QUESTION) actions.run("clarify", text);
  };
  return <>
    <div className="rw-body" dir="auto">
      <p className="rw-question"><LinkedText text={body.question} onOpen={actions.openThread} /></p>
      {replyWait?.status === "answered" ? (
        <ReplyPreview key={replyWait.revision} id={item.id} wait={replyWait} open={actions.openThread} />
      ) : replyWait?.status === "withdrawn" ? (
        <p className="rw-update">The request to {name} was withdrawn.</p>
      ) : replyWait?.status === "elapsed" ? (
        <p className="rw-update">Still waiting for {name}.</p>
      ) : replyWait?.status === "armed" ? (
        <p className="rw-update">{replyDeadline(item, now)}</p>
      ) : null}
      {updated && (body.why || body.recommend) ? (
        <details className="rw-why">
          <summary>{body.recommend ? "Original suggestion" : "Original context"}</summary>
          {body.recommend ? <bdi dir="auto"><b>{body.recommend}</b> </bdi> : null}
          {body.why ? <LinkedText text={body.why} onOpen={actions.openThread} /> : null}
        </details>
      ) : body.why ? <p className="rw-why"><LinkedText text={body.why} onOpen={actions.openThread} /></p> : null}
    </div>
    {form ? <QuestionForm values={fields} onChange={values => update({ fields: values })} fields={body.fields} dir={direction(body.question)} busy={busy} sending={actions.busy === "answer"} onSend={answer => actions.run("answer", answer)} /> : null}
    {body.choices ? <ChoiceMedia key={item.id + item.contentRevision} choices={body.choices} threadId={item.asker}
      busy={busy} send={label => actions.run("answer", label)} recommend={updated ? null : body.recommend} /> : choices.length > 0 ? <div className="rw-options" dir={direction(body.question)} data-stacked={stacked(choices) || undefined}>
      {choices.map(option => <button key={option} type="button" className="rw-option" data-suggested={!updated && option === body.recommend || undefined}
        disabled={busy} aria-busy={actions.busy === "answer" || undefined} onClick={() => actions.run("answer", option)}>
        <bdi dir="auto">{option}</bdi>
        {!updated && option === body.recommend ? <small>suggested</small> : null}
      </button>)}
    </div> : null}
    {talk && talk.entries.length > 0 ? <Clarifications talk={talk} open={actions.openThread} /> : null}
    <form className="rw-type" onSubmit={typed}>
      <textarea className="rw-input" ref={editor} dir="auto" rows={1} value={text} disabled={busy}
        placeholder={(form || choices.length > 0 ? "Or type an answer" : "Type an answer") + (talk ? " or a question" : "")} aria-label="Your answer"
        aria-invalid={length > MAX_ANSWER || undefined}
        onChange={event => update({ text: event.target.value })}
        onKeyDown={event => {
          if (talk || event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.preventDefault();
          if (!event.repeat) event.currentTarget.form?.requestSubmit();
        }} />
      {talk && length ? <button type="button" className="rw-send" data-quiet disabled={busy || length > MAX_QUESTION}
        aria-busy={actions.busy === "clarify" || undefined} onClick={ask}>{actions.busy === "clarify" ? "Asking" : "Ask about this"}</button> : null}
      {length || !form && !choices.length ? <button type="submit" className="rw-send" disabled={busy || !length || length > MAX_ANSWER}>{talk ? "Answer" : "Send"}</button> : null}
    </form>
    {talk && length > MAX_QUESTION && length <= MAX_ANSWER ? <span className="rw-note">A question can be {MAX_QUESTION} characters at most.</span> : null}
    {length > MAX_ANSWER ? <span className="rw-note" role="alert">Shorten your answer by {length - MAX_ANSWER} characters.</span> : null}
    <Foot item={item} actions={actions} />
  </>;
}

function Clarifications({ talk, open }: { talk: NonNullable<Question["clarify"]>; open: CardActions["openThread"] }) {
  const name = shortBotName(talk.name);
  return <ol className="rw-talk" aria-label={`Questions to ${name}`}>
    {talk.entries.map((entry, index) => <li key={index} className="rw-update" data-by={entry.by}>
      <b>{entry.by === "salem" ? "You asked" : entry.revised ? `${name} replied and updated the choices` : `${name} replied`}</b>
      <p dir="auto"><LinkedText text={entry.text} onOpen={open} /></p>
    </li>)}
    {talk.waiting ? <li className="rw-note" role="status">Waiting for {name}. Your choice stays open.</li> : null}
  </ol>;
}

function OpenAlert({ item, actions }: { item: Alert; actions: CardActions }) {
  const { body } = item;
  const busy = actions.busy !== undefined;
  return <>
    <div className="rw-body" dir="auto">
      <p className="rw-question"><LinkedText text={body.title} onOpen={actions.openThread} /></p>
      {body.text ? <p className="rw-why"><LinkedText text={body.text} onOpen={actions.openThread} /></p> : null}
    </div>
    {offersDone(item) || body.link ? <div className="rw-options">
      {offersDone(item) ? <button type="button" className="rw-option" data-suggested disabled={busy} aria-busy={actions.busy === "seen" || undefined} onClick={() => actions.run("seen")}>Done</button> : null}
      {body.link ? <a className="rw-option" href={body.link} target="_blank" rel="noreferrer">Open</a> : null}
    </div> : null}
    <Foot item={item} actions={actions} />
  </>;
}

function Check() {
  return <svg className="rw-check" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>;
}

export function receiptText(item: Item, action: Exclude<ItemWrite, "reopen">, now: number, hidden = false): string {
  if (action === "later") return replyDeadline(item, now, hidden) ?? (item.laterUntil !== null ? `Later, back ${clock(item.laterUntil, now)}` : "Later");
  if (action === "dismiss") return "Dismissed";
  if (action === "seen") return item.state === "withdrawn" ? "Seen" : "Done";
  return item.answer ? `You answered: ${item.answer}` : "You answered";
}

function Receipt({ item, action, botName, hidden, now, actions, reversible }: { actions: CardActions; reversible: boolean; item: Item; action: Exclude<ItemWrite, "reopen">; botName: string; hidden: boolean; now: number }) {
  const later = action === "later";
  const text = hidden && action === "answer" ? "Answered" : receiptText(item, action, now, hidden);
  return <div className="rw-row" data-state={item.state} role="status" aria-label={`${botName}: ${text}`}>
    {later ? <span className="rw-dot" aria-hidden="true" /> : <Check />}
    <span className="rw-row-text">
      <span className="rw-row-title">{hidden ? privateLabel(item.kind) : <bdi dir="auto">{headline(item)}</bdi>}</span>
      <span className="rw-row-state"><bdi dir="auto">{text}</bdi></span>
    </span>
    {action === "dismiss" && actions.undo ? <button type="button" className="rw-link" disabled={!!actions.busy} onClick={actions.undo}>Reopen</button> : null}
    {later && actions.undo && reversible ? <button type="button" className="rw-link" disabled={!!actions.busy} onClick={actions.undo}>Undo</button> : null}
    {actions.error ? <span className="rw-note" role="alert">{actions.error}</span> : null}
    {!later && item.closedAt !== null ? <time className="rw-time">{clock(item.closedAt, now)}</time> : null}
  </div>;
}

function ClosedRow({ item, botName, hidden, onReveal, actions }: { item: Item; botName: string; hidden: boolean; onReveal: () => void; actions: CardActions }) {
  const busy = actions.busy !== undefined;
  return <Swipe className="rw-row" state="withdrawn" enabled={!busy} restoreKey={`${item.id}:${item.state}`} right={SEEN} left={null}
    onCommit={() => actions.run("seen")}>
    <span className="rw-dot" aria-hidden="true" />
    <span className="rw-row-text">
      {hidden ? <span>Private question</span> : <span className="rw-row-title"><bdi dir="auto">{headline(item)}</bdi></span>}
      <span className="rw-row-state">
        {`Closed by ${botName}`}
        {item.answer && !hidden ? <>{": "}<bdi dir="auto">{item.answer}</bdi></> : null}
      </span>
    </span>
    <span className="rw-row-actions">
      {hidden ? <button type="button" className="rw-link" onClick={onReveal}>Show</button> : null}
      <button type="button" className="rw-link" disabled={busy} onClick={() => actions.run("reopen")}>Reopen</button>
      <button type="button" className="rw-link" disabled={busy} onClick={() => actions.run("seen")}>Seen</button>
    </span>
    {actions.error ? <span className="rw-note" role="alert">{actions.error}</span> : null}
  </Swipe>;
}
