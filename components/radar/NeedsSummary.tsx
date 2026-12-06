import { SelectedPanel } from "./panel/PanelSelection";
import { answerRow } from "./answerRow";
import { memo, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type RefObject } from "react";
import { experimental_ThreadActionsMenu as ThreadActionsMenu, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { threadActionTarget } from "./threadActions";
import { needsYou, orderedBots, sortDesks, type BotTasksData } from "@/lib/botTasks";
import { Icon } from "@/components/ui/icon";
import { askOptions, deskNeedLine, since, stageTitle, taskAsk } from "./stage";
import { questionInPanel } from "./questions";
import { isWorkerAsk } from "@/lib/workerAnswer";
import { BotTaskFace, useDeskPress } from "./BotsView";
import { clauseCut, cutAtWord } from "./workText";
import { FitLines, fitWords } from "./FitLines";
import { askForms, choiceForms, choicePairs, isChoice, optionCuts, questionCuts, shortChoice, splitChoice } from "./choiceFit";
import { Isolated } from "./Isolated";
import { bringBack, type NotNowToast } from "@/lib/notNow";
import { fillOutcomes, subscribeFill, type FillOutcome } from "@/lib/composerFill";
import { capitalFirst, plainNote } from "./workText";
import { recommendedOption, withoutMarks } from "./recommend";
import { AnswerLabel, AskImpact, answerName } from "./AnswerLabel";

const OPEN_WHAT = 96;
const MAX_LINES = 4;

const MIN_CONTEXT = 18;
const OPEN_FORMS = [OPEN_WHAT, 84, 72, 60, 48, 40];
const BOX_ANSWERS = 3;
const PAIR_CHARS = 32;
const SENT_SHOWN_MS = 5 * 60_000;

export function boxAnswers(item: Pick<NeedItem, "kind" | "state" | "inPanel" | "options">): string[] {
  if (item.kind !== "ask" || item.state || item.inPanel) return [];
  const options = item.options ?? [];
  return options.length && options.length <= BOX_ANSWERS ? options.map(option => plainNote(option)) : [];
}

function liveOutcome(item: NeedItem, outcomes: ReadonlyMap<string, FillOutcome>, now: number): FillOutcome | null {
  const outcome = outcomes.get(item.id);
  if (!outcome || item.at !== undefined && outcome.at < item.at) return null;
  if (outcome.result === "sent" && now - outcome.at > SENT_SHOWN_MS) return null;
  return outcome;
}

function outsideBrackets(cut: string, whole: string): string {
  const open = cut.lastIndexOf("(");
  if (open < 0 || cut.indexOf(")", open) >= 0) return cut;
  const before = cut.slice(0, open).replace(/[\s,;:\-\u2013\u2014]+$/, "");
  if (before.length < 12) return cut;
  const asks = /\?\s*$/.test(whole.split(" · ")[0]!);
  return asks ? `${before}?` : `${before}\u2026`;
}

export function fitWhat(what: string, max: number): string {
  if (what.length <= max) return what;
  const at = what.indexOf(" · ");
  if (at < 0) return outsideBrackets(cutAtWord(what, max), what);
  const head = what.slice(0, at);
  const room = max - at - 3;
  const context = room >= MIN_CONTEXT ? clauseCut(what.slice(at + 3), room) : "";
  if (head.length > max) return outsideBrackets(cutAtWord(head, max), what);
  return context ? `${head} · ${context}` : head;
}

export function botMenuLabel(name: string, needs: boolean): string {
  return needs ? `What ${name} needs from you, tasks and settings` : `${name}: tasks, desks and settings`;
}

export function askedAgo(age: string): string {
  return age === "now" ? "asked just now" : `asked ${age} ago`;
}

export interface NeedItem {
  id: string;
  botKey: string;
  botName: string;
  what: string;
  kind: "ask" | "desk" | "thread";
  at?: number;
  since?: "asked" | "open";
  threadId: string;
  messageSeq?: number;
  thread?: PluginSidebarThread;
  state?: "answered" | "gone" | "later";
  notNowKey?: string;
  title?: string;
  inPanel?: boolean;
  worker?: boolean;
  options?: string[];
  askedAt?: number;
  consequence?: string;
  recommended?: string;
}

export const ONE_FORM = 120;

export function oneForm(what: string, title = "", count = 0): string {
  const head = what.split(" \u00b7 ")[0]!.trim();
  if (head.length <= ONE_FORM) return what;
  const forms = askForms(head, OPEN_FORMS, fitWhat, title, count);
  return forms.find(form => form.length <= ONE_FORM) ?? forms[forms.length - 1] ?? head;
}

export function oneForms(what: string, sizes: readonly number[], title = "", count = 0): string[] {
  const short = oneForm(what, title, count);
  return [...new Set([short, ...askForms(short, sizes, fitWhat, title, count)])];
}

export function needItems(data: BotTasksData): NeedItem[] {
  const items: NeedItem[] = [];
  for (const bot of orderedBots(data)) {
    for (const task of bot.tasks.filter(task => task.displayState === "needs")) {
      const title = stageTitle(task.title, task.outcome);
      const question = taskAsk(task);
      const place = askPlace(task, bot.coordinatorThreadId);
      const options = askOptions(task);
      const recommended = task.needs?.recommended ?? recommendedOption(options, task.needs?.question ?? "");
      const what = recommended ? withoutMarks(question) : question;
      items.push({ id: `ask:${task.id}`, botKey: bot.key, botName: bot.name, what: what || "Has a question for you", kind: "ask", title, ...(options.length ? { options } : {}),
        ...(task.needs?.consequence ? { consequence: task.needs.consequence } : {}), ...(recommended && options.includes(recommended) ? { recommended } : {}),
        ...askTime(task), ...place, ...(task.needs?.questionId ? { notNowKey: task.needs.questionId } : {}), ...(questionInPanel(task) ? { inPanel: true } : {}), ...(isWorkerAsk(task) ? { worker: true } : {}) });
    }
    for (const desk of sortDesks(bot.desks.filter(needsYou))) {
      items.push({ id: `desk:${desk.id}`, botKey: bot.key, botName: bot.name, what: deskNeedLine(desk), kind: "desk", at: desk.updatedAt, title: deskNeedLine(desk).replace(/\s+·.*$/, ""),
        threadId: desk.threadId ?? bot.coordinatorThreadId, ...(desk.question ? { notNowKey: desk.question.id } : {}) });
    }
  }
  return oldestFirst(items);
}

export function outsideItems(data: Pick<BotTasksData, "questions">, threads: ReadonlyMap<string, PluginSidebarThread>): NeedItem[] {
  return data.questions.filter(q => q.bot === null && q.state === "open").map(q => {
    const thread = threads.get(q.threadId);
    return { id: `thread:${q.id}`, botKey: "", botName: thread?.displayTitle ?? "A thread", what: q.question || "Answer needed", kind: "thread" as const, at: q.askedAt, since: "asked" as const,
      threadId: q.threadId, ...(thread ? { thread } : {}), notNowKey: q.id };
  });
}

export function oldestFirst<T extends { at?: number }>(items: readonly T[]): T[] {
  return items.map((item, index) => ({ item, index })).sort((a, b) => (a.item.at ?? Infinity) - (b.item.at ?? Infinity) || a.index - b.index).map(({ item }) => item);
}


export function askPlace(task: Pick<BotTasksData["bots"][number]["tasks"][number], "needs" | "conversationThreadId">, coordinatorThreadId: string): { threadId: string; messageSeq?: number } {
  const needs = task.needs;
  if (!needs) return { threadId: task.conversationThreadId ?? coordinatorThreadId };
  if (needs.messageSeq !== undefined) return { threadId: needs.threadId, messageSeq: needs.messageSeq };
  return { threadId: needs.threadId };
}

export function askTime(task: Pick<BotTasksData["bots"][number]["tasks"][number], "needs" | "observedAt" | "ageMs">): { at?: number; since?: "asked" | "open" } {
  if (task.needs?.askedAt !== undefined) return { at: task.needs.askedAt, since: "asked" };
  return task.observedAt !== undefined ? { at: task.observedAt - task.ageMs, since: "open" } : {};
}

function useHeld(live: NeedItem[], hold: boolean, rebase: number, parked: (key: string) => boolean = () => false, seen = false): { items: NeedItem[]; arrivals: NeedItem[] } {
  const [frozen, setFrozen] = useState<{ items: NeedItem[]; rebase: number } | null>(null);
  const kept = new Set(frozen?.items.map(item => item.id) ?? []);
  const arrivals = frozen ? live.filter(item => !kept.has(item.id) && !item.state) : [];
  const keep = hold || seen && frozen !== null && frozen.rebase === rebase && arrivals.length > 0;
  if (keep && (frozen === null || frozen.rebase !== rebase)) setFrozen({ items: live, rebase });
  if (!keep && frozen !== null) setFrozen(null);
  if (!keep || frozen === null) return { items: live, arrivals: [] };
  const now = new Map(live.map(item => [item.id, item]));
  return {
    items: frozen.items.map(item => now.get(item.id) ?? { ...item, state: item.notNowKey && parked(item.notNowKey) ? "later" as const : "gone" as const }),
    arrivals,
  };
}

export function arrivalForms(arrivals: readonly Pick<NeedItem, "botName" | "kind">[]): string[] {
  const names = [...new Set(arrivals.map(item => item.kind === "thread" ? "a thread" : item.botName.replace(/\s+Bot$/, "")))];
  const asks = arrivals.every(item => item.kind === "ask");
  const who = names[0]!;
  const lead = /^a /.test(who) ? capitalFirst(who) : who;
  if (arrivals.length === 1) return asks ? [`New question from ${who}`, `${lead} has a question`, `${lead} asks`] : [`${lead} needs you`];
  return asks ? [`${arrivals.length} new questions`, `${arrivals.length} new`] : [`${arrivals.length} new for you`, `${arrivals.length} new`];
}

function FitOne({ forms, className }: { forms: readonly string[]; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(0);
  const key = forms.join("\n");
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const style = getComputedStyle(box);
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const at = forms.findIndex(form => textWidth(form, font) <= box.clientWidth);
      setFit(at < 0 ? forms.length - 1 : at);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [key]);
  return <span className={className} role="status" ref={ref}>{forms[fit]}</span>;
}

const LOOSE = /^(?:and|or|but|nor|so|the|a|an|of|to|for|with|as|in|on|at|by|from|into|than|that|which|who|its|their|your|our|my|this|these|those|is|are|was|were|be|will|would|can|could|if|when|while|then|until|before|after)$/i;

function prefixCuts(text: string, choice: boolean): string[] {
  const words = text.replace(/\?\s*$/, "").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let n = words.length - 1; n >= 3; n--) {
    const last = words[n - 1]!.replace(/[^\p{L}\p{N}]/gu, "");
    if (!last || LOOSE.test(last)) continue;
    const head = words.slice(0, n).join(" ").replace(/[\s,;:\u00b7\u2013\u2014-]+$/, "");
    if (choice && !/\bor\s+\S/i.test(head)) continue;
    out.push(`${head}\u2026`);
  }
  return out;
}

export function compactForms(what: string, title = "", count = 0): string[] {
  const head = what.split(" \u00b7 ")[0]!.trim();
  const parts = head.split(/(?<=[.!?])\s+(?=\S)/);
  const asked = parts.length > 1 ? [...parts].reverse().find(part => /\?\s*$/.test(part) && part.split(/\s+/).length >= 3) : undefined;
  const base = asked ?? head;
  const choice = isChoice(base, count);
  const lastOr = base.search(/,?\s+or\s+(?!.*\s+or\s)/i);
  const clauses = questionCuts(base).filter(cut => !choice || /\bor\s+\S/i.test(cut) && !(lastOr >= 0 && cut.length - 1 > lastOr && cut.length - 1 < base.replace(/\?\s*$/, "").length));
  return [...new Set([head, base, ...clauses, ...prefixCuts(base, choice), ...askForms(base, OPEN_FORMS, fitWhat, title, count), fitWhat(base, 40)])];
}

const TOPIC = /^[^:?.!]{3,40}:\s+(?=\S)/;
const MONEY = /(?:EGP|USD|EUR|SAR|AED|\$|€|£)\s?\d[\d,.]*|\d[\d,.]*\s?(?:EGP|USD|EUR|SAR|AED)\b/g;
const PAREN_MONEY = /\s*\((?=[^()]*\d)[^()]{1,40}\)\s*$/;

export function askedSentence(what: string): string {
  const head = what.split(" \u00b7 ")[0]!.trim();
  const parts = head.split(/(?<=[.!?])\s+(?=\S)/);
  const asked = parts.length > 1 ? [...parts].reverse().find(part => /\?\s*$/.test(part) && part.split(/\s+/).length >= 3) : undefined;
  const base = asked ?? head;
  const topic = TOPIC.exec(base);
  return topic ? capitalFirst(base.slice(topic[0].length)) : base;
}

export function keepsDecision(form: string, whole: string, count = 0): boolean {
  if (splitChoice(whole, count) && (!/,?\s+or\s+\S/i.test(form.replace(/\([^()]*\)/g, "")) || form.endsWith("\u2026"))) return false;
  return [...whole.matchAll(MONEY)].every(match => form.includes(match[0]));
}

export function linedForms(what: string, title = "", count = 0): string[] {
  const head = what.split(" \u00b7 ")[0]!.trim();
  const bare = askedSentence(what);
  const choice = splitChoice(bare, count);
  const shorter = choice ? choice.options.length === 2 ? choicePairs(bare, count) : choiceForms(bare, title, count) : askForms(bare, OPEN_FORMS, fitWhat, title, count);
  const forms = [head, bare, ...questionCuts(bare), ...shorter].filter(form => keepsDecision(form, bare, count));
  return [...new Set(forms.length ? forms : [bare])];
}

export function protectedCut(what: string, count: number, fits: (form: string) => boolean): string {
  const text = askedSentence(what);
  const mark = /\?\s*$/.test(text) ? "?" : "";
  const body = text.replace(/\?\s*$/, "");
  const choice = splitChoice(text, count);
  let lead = body;
  const tails: string[] = [];
  if (choice && choice.options.length === 2) {
    const at = body.search(/,?\s+or\s+(?!.*\s+or\s)/i);
    if (at > 0) { lead = body.slice(0, at); for (const cut of optionCuts(choice.options[1]!)) tails.push(`, or ${cut}${mark}`); }
  } else {
    const money = PAREN_MONEY.exec(body);
    if (money && MONEY.test(money[0])) { lead = body.slice(0, money.index); tails.push(`${money[0].trimEnd()}${mark}`); }
    MONEY.lastIndex = 0;
  }
  if (!tails.length) return fitWords(text, fits);
  const words = lead.split(/\s+/).filter(Boolean);
  for (const tail of tails) {
    for (let n = words.length - 1; n >= 2; n--) {
      if (LOOSE.test(words[n - 1]!.replace(/[^\p{L}\p{N}]/gu, ""))) continue;
      const form = `${words.slice(0, n).join(" ").replace(/[\s,;:\u00b7\u2013\u2014-]+$/, "")}\u2026${tail}`;
      if (fits(form)) return form;
    }
  }
  return `${words.slice(0, 2).join(" ")}\u2026${tails[tails.length - 1]}`;
}

function ArrivalText({ what, title, answers }: { what: string; title?: string; answers: readonly string[] }) {
  const ref = useRef<HTMLSpanElement>(null);
  const key = answers.join("\n");
  const leads = answers.map(answer => /^(yes|no)\b/i.exec(answer.trim())?.[1]);
  const yesNo = answers.length === 2 && leads.every(Boolean) && new Set(leads.map(lead => lead!.toLowerCase())).size === 2 ? leads.map(lead => capitalFirst(lead!.toLowerCase())).join(" or ") : "";
  const tails = answers.length > 1 ? [answers.join(" / "), ...(yesNo ? [yesNo] : []), `${answers.length} answers`] : [];
  const [shown, setShown] = useState<{ text: string; tail: string }>({ text: what, tail: "" });
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const host = box.parentElement;
      if (!host || box.clientWidth <= 0) return;
      const lines = parseFloat(getComputedStyle(box).lineHeight) || 15;
      const probe = document.createElement("span");
      probe.className = box.className;
      probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;inset-inline-start:0;top:0;width:${box.clientWidth}px;display:block;overflow:visible;-webkit-line-clamp:none;line-clamp:none`;
      host.appendChild(probe);
      const fits = (form: string, tail = "") => {
        const parts: (Node | string)[] = [form];
        if (tail) { const more = document.createElement("span"); more.className = "stage-needs-arrival-answers"; more.textContent = ` \u00b7 ${tail}`; parts.push(more); }
        probe.replaceChildren(...parts);
        return probe.scrollHeight <= lines * 2 + 1;
      };
      let pick: { text: string; tail: string } | null = null;
      for (const form of compactForms(what, title, answers.length)) {
        const tail = tails.find(t => fits(form, t));
        if (tail !== undefined) { pick = { text: form, tail }; break; }
        if (fits(form)) { pick = { text: form, tail: "" }; break; }
      }
      setShown(pick ?? { text: fitWords(what, form => fits(form)), tail: "" });
      probe.remove();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [what, title, key]);
  return <span className="stage-needs-arrival-text" dir="auto" ref={ref}><Isolated text={shown.text} />{shown.tail ? <span className="stage-needs-arrival-answers">{" \u00b7 "}<Isolated text={shown.tail} /></span> : null}</span>;
}

function verticalKeys(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return false;
  const box = event.currentTarget.closest(".stage-needs");
  const items = Array.from(box?.querySelectorAll<HTMLElement>(".stage-needs-item") ?? []);
  const at = items.findIndex(item => item.closest("li")?.contains(event.target as Node));
  if (at < 0) return false;
  event.preventDefault();
  if (event.key === "ArrowDown") {
    const next = items[at + 1] ?? box?.closest(".stage")?.querySelector<HTMLElement>('.stage-bots .stage-chat[tabindex="0"], .stage-bots .stage-chat');
    next?.focus();
  } else {
    (items[at - 1] ?? box?.querySelector<HTMLElement>(".stage-needs-more"))?.focus();
  }
  return true;
}

function sideKeys(event: KeyboardEvent<HTMLElement>, onMenu: () => void) {
  const item = event.currentTarget.closest("li");
  if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) { event.preventDefault(); onMenu(); return; }
  if (verticalKeys(event)) return;
  const order = Array.from(item?.querySelectorAll<HTMLElement>(".stage-needs-item, .stage-needs-answer, .stage-needs-later, .stage-needs-menu") ?? []);
  const at = order.indexOf(event.target as HTMLElement);
  if (at < 0) return;
  const to = event.key === "ArrowRight" ? order[at + 1] : event.key === "ArrowLeft" ? order[at - 1] : undefined;
  if (to) { event.preventDefault(); to.focus(); }
}

export function notNowLabel(item: Pick<NeedItem, "botName" | "title" | "what"> & { options?: readonly string[] }): string {
  const whole = (item.what || item.title || "").replace(/\s+·.*$/, "");
  const count = item.options?.length ?? 0;
  const title = whole.length <= 56 ? whole : isChoice(whole, count) ? shortChoice(whole, 56, item.title, count) : clauseCut(whole, 56) || cutAtWord(whole, 56);
  return item.botName ? `${title} · ${item.botName}` : title;
}

function readHashSeq(): number | null {
  const match = /(?:^#|&)msg=(\d+)/.exec(location.hash);
  return match ? Number(match[1]) : null;
}

function subscribeHash(change: () => void) {
  window.addEventListener("popstate", change);
  window.addEventListener("hashchange", change);
  return () => { window.removeEventListener("popstate", change); window.removeEventListener("hashchange", change); };
}

function useHashSeq(): number | null {
  return useSyncExternalStore(subscribeHash, readHashSeq, () => null);
}

export interface StaleNote { asOf: string; retrying: boolean; onRetry: () => void }

export function NeedsSummary({ data, extra, hold, watching = false, seen = false, now, activeThreadId, checking = false, cold = false, stale, toast = null, onOpen, onMenu, onNotNow, onAnswer, parked }: {
  data: BotTasksData;
  activeThreadId: string | null;
  extra: readonly NeedItem[];
  hold: boolean;
  watching?: boolean;
  seen?: boolean;
  now: number;
  checking?: boolean;
  cold?: boolean;
  stale?: StaleNote | null;
  toast?: NotNowToast | null;
  onOpen: (threadId: string, messageSeq?: number, item?: NeedItem) => void;
  onMenu: (item: NeedItem, at: HTMLElement) => void;
  onNotNow?: (item: NeedItem) => void;
  onAnswer?: (item: NeedItem, label: string) => void;
  parked?: (key: string) => boolean;
}) {
  const inlineUndo = !useContext(SelectedPanel);
  const undo = inlineUndo ? toast : null;
  const outcomes = useSyncExternalStore(subscribeFill, fillOutcomes, fillOutcomes);
  const [all, setAll] = useState(false);
  const [rebase, setRebase] = useState(0);
  const [skip, setSkip] = useState<ReadonlySet<string>>(() => new Set());
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());
  const listRef = useRef<HTMLUListElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  const focusAt = useRef<number | null>(null);
  const restore = useRef<string | null>(null);
  const isParked = parked ?? (() => false);
  const frozen = (hold || watching) && !checking;
  if (!frozen && skip.size) setSkip(new Set());
  const fresh = needItems(data);
  const held = useHeld(oldestFirst([...fresh, ...extra]), frozen, rebase, parked, seen && !checking);
  const arrivals = held.arrivals;
  const items = held.items.filter(item => !(skip.has(item.id) && item.notNowKey && isParked(item.notNowKey)))
    .map(item => !item.state && liveOutcome(item, outcomes, now)?.result === "sent" ? { ...item, state: "answered" as const } : item);
  const reveal = () => setRebase(value => value + 1);
  const faces = new Map(data.bots.map(bot => [bot.key, bot]));
  const waiting = checking && cold ? 0 : items.filter(item => !item.state).length + arrivals.length;
  const more = checking && cold ? 0 : items.length - 1 + arrivals.length;
  const open = all && items.length > 1;
  if (!open && unfolded.size) setUnfolded(new Set());
  const shown = open ? items : items.slice(0, 1);
  const hidden = [...items.slice(1), ...arrivals];
  const hiddenBots = [...new Map(hidden.map(item => [item.botKey || `thread:${item.threadId}`, item])).values()];
  const hashSeq = useHashSeq();
  const inThread = activeThreadId ? items.filter(item => item.threadId === activeThreadId) : [];
  const currentId = (inThread.find(item => item.messageSeq !== undefined && item.messageSeq === hashSeq) ?? inThread[0])?.id;
  const hiddenNames = hiddenBots.map(item => item.botName);
  const collapse = open && !arrivals.length;
  const allNew = arrivals.length > 0 && arrivals.length === hidden.length;
  const moreLabel = `Show ${more} ${allNew ? "new" : "more"}${hiddenNames.length ? ` from ${hiddenNames.join(" and ")}` : ""}`;
  const moreText = allNew ? `${more} new` : `${more} more`;
  const pillText = stale && items.length > 0 && !(open && arrivals.length) ? collapse ? "" : `+${more}` : collapse ? "Show less" : open ? `${arrivals.length} new` : moreText;
  const pillLabel = collapse ? "Show less" : open ? `Show ${arrivals.length} new from ${[...new Set(arrivals.map(item => item.botName))].join(" and ")}` : moreLabel;
  const state = checking && (cold || !items.length) ? "checking" : !items.length ? (arrivals.length ? "arrived" : "empty") : waiting ? "waiting" : "settled";
  useLayoutEffect(() => {
    const back = restore.current;
    if (back && items.some(item => item.id === back && !item.state && !(item.notNowKey && isParked(item.notNowKey)))) {
      restore.current = null;
      const active = document.activeElement;
      if (!active || active === document.body || listRef.current?.contains(active) || active === headRef.current) {
        const index = shown.findIndex(item => item.id === back);
        listRef.current?.querySelectorAll<HTMLElement>(".stage-needs-item")[index]?.focus();
      }
      return;
    }
    const at = focusAt.current;
    if (at === null) return;
    focusAt.current = null;
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLElement>(".stage-needs-item:not([data-state])") ?? []);
    (buttons[Math.min(at, buttons.length - 1)] ?? headRef.current)?.focus();
  });
  const shownKey = open ? shown.map(item => item.id).join("|") : "";
  const [lineMap, setLineMap] = useState<Readonly<Record<string, number>>>({});
  const frozenLines = unfolded.size > 0;
  useLayoutEffect(() => {
    const list = listRef.current;
    const box = list?.closest<HTMLElement>(".stage-needs");
    if (!open || !list || !box || frozenLines) return;
    let scroller: HTMLElement | null = box.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return;
    const area = scroller;
    const decide = () => {
      const rows = Array.from(list.querySelectorAll<HTMLElement>(":scope > li"));
      const slot = box.closest<HTMLElement>(".stage-needs-slot") ?? box;
      const sb = area.getBoundingClientRect(), bb = box.getBoundingClientRect(), lb = list.getBoundingClientRect(), slotBox = slot.getBoundingClientRect();
      const top = sb.top - area.scrollTop;
      const end = Math.max(...Array.from(area.children).flatMap(child => child.contains(box) ? Array.from(child.children) : [child]).map(child => child.getBoundingClientRect().bottom - top + (Number.parseFloat(getComputedStyle(child).marginBottom) || 0))) + (Number.parseFloat(getComputedStyle(area).paddingBottom) || 0);
      const room = area.clientHeight - (end - (slotBox.bottom - top)) - (lb.top - top) - (bb.bottom - lb.bottom);
      const gap = Number.parseFloat(getComputedStyle(list).rowGap) || 0;
      const coarse = matchMedia("(pointer: coarse)").matches;
      const plan = rows.map(row => {
        const height = row.getBoundingClientRect().height;
        const text = row.querySelector<HTMLElement>(".stage-needs-what");
        const item = row.querySelector<HTMLElement>(".stage-needs-item");
        if (!row.hasAttribute("data-lined") || !text || !item) return { id: row.dataset.need ?? "", low: height, need: 0, tall: (_: number) => height, whole: 0 };
        const step = Number.parseFloat(getComputedStyle(text).lineHeight) || 16;
        const floor = Number.parseFloat(getComputedStyle(item).minHeight) || 0;
        const tall = (lines: number) => Math.max(floor, (coarse ? lines >= 3 ? 8 : 12 : 10) + lines * step);
        const used = Math.round(text.getBoundingClientRect().height / step);
        const need = text.hasAttribute("data-short") ? MAX_LINES : Math.min(used, MAX_LINES);
        return { id: row.dataset.need ?? "", low: tall(Math.min(2, Math.max(1, need))), need, tall, whole: Number(text.dataset.whole) || 0 };
      });
      let spare = room + 1 - (plan.reduce((sum, row) => sum + row.low + gap, 0) - gap);
      const next: Record<string, number> = {};
      for (const row of plan) if (row.id) next[row.id] = 2;
      const order = [...plan].filter(row => row.id && row.need > 2).sort((a, b) => a.whole - b.whole);
      for (let lines = 3; lines <= MAX_LINES; lines++) {
        for (const row of order) {
          if (row.need < lines || next[row.id] !== lines - 1) continue;
          const gain = row.tall(lines) - row.tall(lines - 1);
          if (gain <= spare) { next[row.id] = lines; spare -= gain; }
        }
      }
      setLineMap(prev => Object.keys(next).length === Object.keys(prev).length && Object.entries(next).every(([id, n]) => prev[id] === n) ? prev : next);
    };
    decide();
    const observer = new ResizeObserver(decide);
    observer.observe(area);
    if (box.parentElement && box.parentElement !== area) observer.observe(box.parentElement);
    for (const child of Array.from(area.children)) if (!child.contains(box)) observer.observe(child);
    const settle = [setTimeout(decide, 350), setTimeout(decide, 900)];
    return () => { observer.disconnect(); settle.forEach(clearTimeout); };
  }, [open, shownKey, frozenLines]);
  const title = state === "empty" || state === "checking" ? "Needs you" : waiting ? "Needs you" : "Nothing left for you";
  const notNowFrom = (item: NeedItem, index: number, keyboard: boolean) => {
    if (!onNotNow) return;
    if (keyboard || inlineUndo) setSkip(prev => new Set(prev).add(item.id));
    if (keyboard) { focusAt.current = index; restore.current = item.id; }
    onNotNow(item);
  };
  const staleShown = stale && items.length > 0 ? stale : null;
  const undoRow = undo && !items.some(item => item.notNowKey === undo.key && !item.state) ? <UndoLine undo={undo} /> : null;
  if ((state === "empty" || state === "checking") && undoRow) {
    return <section className="stage-needs" data-state="empty" data-slim="" aria-label="Moved to Later">
      <h2 className="stage-needs-title stage-needs-line" ref={headRef} tabIndex={-1}>{undoRow}</h2>
    </section>;
  }
  if (state === "arrived") {
    const forms = arrivalForms(arrivals);
    const text = forms[0]!;
    const names = [...new Set(arrivals.map(item => item.botName))].join(" and ");
    const single = arrivals.length === 1 ? arrivals[0]! : null;
    const lead = single ? single.kind === "thread" ? single.botName : single.botName.replace(/\s+Bot$/, "") : "";
    return <section className="stage-needs" data-state="arrived" data-slim="" aria-label={`Needs you: ${arrivals.length}`}>
      <h2 className="stage-needs-title stage-needs-line" ref={headRef} tabIndex={-1}>
        <button type="button" className="stage-needs-arrival" title={single ? `${lead}: ${single.what}` : undefined}
          aria-label={single ? `${lead}: ${single.what.replace(/[.\s]+$/, "")}.${boxAnswers(single).length > 1 ? ` ${boxAnswers(single).length} answers.` : ""} Show` : `${text} from ${names}: show them`}
          onClick={() => { focusAt.current = 0; reveal(); }}>
          {single && faces.get(single.botKey) ? <BotTaskFace bot={faces.get(single.botKey)!} size={16} /> : <span className="stage-needs-dot" aria-hidden="true" />}
          {single ? <ArrivalText what={single.what} title={single.title} answers={boxAnswers(single)} /> : <FitOne className="stage-needs-line-text" forms={forms} />}
          <span className="stage-needs-more-pill" data-icon-only={single ? "" : undefined} aria-hidden="true">{single ? null : <span>Show</span>}<Icon name="ChevronDown" aria-hidden="true" /></span>
        </button>
      </h2>
    </section>;
  }
  if (state === "empty" || state === "checking") {
    const offline = stale && !checking ? stale : null;
    return <section className="stage-needs" data-state={offline ? "offline" : state} data-slim="" aria-label={offline ? "Needs you: bots can't be reached" : state === "checking" ? "Needs you: checking" : "Nothing needs you"}>
      <h2 className="stage-needs-title stage-needs-line" ref={headRef} tabIndex={-1}>
        <Icon name={offline ? "AlertCircle" : state === "checking" ? "Clock" : "Check"} aria-hidden="true" className="stage-needs-line-icon" />
        {offline ? <StaleText stale={offline} /> : <span className="stage-needs-line-text" role="status">{state === "checking" ? "Checking for new questions\u2026" : "Nothing needs you"}</span>}
        {offline ? <RetryButton stale={offline} at="line" /> : null}
      </h2>
    </section>;
  }
  return <section className="stage-needs" data-state={state} data-open={open || undefined} data-stale={staleShown ? "" : undefined}
    aria-label={waiting ? `Needs you: ${waiting}` : "Nothing needs you"}>
    <h2 className="stage-needs-title" ref={headRef} tabIndex={-1}>
      {staleShown ? <Icon name="AlertCircle" aria-hidden="true" className="stage-needs-stale-icon" /> : <span className="stage-needs-dot" aria-hidden="true" />}
      {staleShown ? <StaleText stale={staleShown} /> : <span className="stage-needs-heading">{title}</span>}
      {more > 0 ? <button type="button" className="stage-needs-more" aria-expanded={collapse} aria-label={pillLabel} title={pillLabel}
        onClick={() => { if (arrivals.length) { reveal(); setAll(true); } else setAll(value => !value); }}>
        <span className="stage-needs-more-pill" data-icon-only={pillText ? undefined : ""}>{pillText ? <span>{pillText}</span> : null}<Icon name="ChevronDown" aria-hidden="true" /></span>
      </button> : null}
      {staleShown ? <RetryButton stale={staleShown} at="head" /> : null}
      {waiting && !staleShown && (collapse || more === 0) ? <span className="stage-needs-count" title={`${waiting} waiting for you`} aria-hidden="true">{waiting}</span> : null}
    </h2>
    <ul ref={listRef}>
      {undoRow ? <li className="stage-needs-undo">{undoRow}</li> : null}
      {shown.map((item, index) => <NeedRow key={item.id} item={item} bot={faces.get(item.botKey)} now={now} current={item.id === currentId} offline={!!staleShown} outcome={liveOutcome(item, outcomes, now)}
        lined={open && !unfolded.has(item.id)} lines={lineMap[item.id] ?? 3}
        folded={open && index > 0 && item.id !== currentId && !unfolded.has(item.id) && !!onAnswer && boxAnswers(item).length > 0}
        onUnfold={() => setUnfolded(prev => new Set(prev).add(item.id))}
        onOpen={onOpen} onMenu={onMenu} onNotNow={onNotNow && !staleShown ? keyboard => notNowFrom(item, index, keyboard) : undefined} onAnswer={onAnswer ? label => onAnswer(item, label) : undefined} />)}
    </ul>
  </section>;
}

function RetryButton({ stale, at }: { stale: StaleNote; at: "head" | "line" }) {
  return <button type="button" className="stage-needs-retry" data-at={at} disabled={stale.retrying} aria-label={stale.retrying ? "Trying to reach the bots" : `Retry: bots can't be reached, showing what we had at ${stale.asOf}`} onClick={stale.onRetry}>{at === "head" ? <Icon name="RotateCcw" aria-hidden="true" className="stage-needs-retry-icon" /> : null}<span className="stage-needs-retry-text">{stale.retrying ? "Trying…" : "Retry"}</span></button>;
}

function UndoLine({ undo }: { undo: NotNowToast }) {
  return <span className="stage-needs-undo-line" role="status" aria-live="polite">
    <Icon name={undo.error ? "AlertCircle" : undo.note ? "CircleCheck" : "Clock"} aria-hidden="true" className="stage-needs-line-icon" />
    <span className="stage-needs-line-text" title={undo.error ?? `${undo.note ?? "Moved to Later"}: ${undo.label}`}>{undo.error ?? undo.note ?? "Moved to Later"}<span className="stage-needs-sr">{undo.error ? "" : `: ${undo.label}`}</span></span>
    {undo.error || undo.note ? null : <button type="button" className="stage-needs-undo-button" disabled={undo.busy} aria-label={`Undo: bring back ${undo.label}`} onClick={() => void bringBack(undo.key, undo.label)}>Undo</button>}
  </span>;
}

function StaleText({ stale }: { stale: StaleNote }) {
  const ref = useRef<HTMLSpanElement>(null);
  const forms = [`Can't refresh · showing ${stale.asOf}`, `Can't refresh · ${stale.asOf}`, "Can't refresh"];
  const [fit, setFit] = useState(0);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => {
      const style = getComputedStyle(box);
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const at = forms.findIndex(form => textWidth(form, font) <= box.clientWidth);
      setFit(at < 0 ? forms.length - 1 : at);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [stale.asOf]);
  return <span className="stage-needs-stale-text" role="alert" ref={ref} title={`Can't refresh the bots. Showing what we had at ${stale.asOf}`}>{forms[fit]}</span>;
}

let measureCanvas: HTMLCanvasElement | null = null;

function textWidth(text: string, font: string): number {
  measureCanvas ??= document.createElement("canvas");
  const context = measureCanvas.getContext("2d");
  if (!context) return text.length * 6;
  context.font = font;
  return Math.ceil(context.measureText(text).width);
}

export function isRecommended(item: Pick<NeedItem, "recommended">, label: string): boolean {
  return !!item.recommended && plainNote(item.recommended) === label;
}

export function ageLabel(age: string, _since?: "asked" | "open"): string {
  return askedAgo(age);
}

function AgeFit({ forms, className }: { forms: readonly string[]; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState(0);
  const key = forms.join("\n");
  useLayoutEffect(() => {
    const node = ref.current;
    const row = node?.closest<HTMLElement>(".stage-needs-who");
    if (!node || !row) return;
    const measure = () => {
      const style = getComputedStyle(row);
      const name = row.querySelector<HTMLElement>("b");
      const gap = Number.parseFloat(style.columnGap) || 0;
      const room = row.clientWidth - (Number.parseFloat(style.paddingInlineEnd) || 0) - (Number.parseFloat(style.paddingInlineStart) || 0) - (name?.getBoundingClientRect().width ?? 0) - gap;
      const own = getComputedStyle(node);
      const font = `${own.fontWeight} ${own.fontSize} ${own.fontFamily}`;
      const at = forms.findIndex(form => textWidth(form, font) <= room);
      setFit(at < 0 ? forms.length : at);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [key]);
  return <span ref={ref} className={className}>{forms[fit] ?? ""}</span>;
}

const NeedQuestion = memo(function NeedQuestion({ what, title, count, lined, lines, name, age }: {
  what: string; title?: string; count: number; lined: boolean; lines: number; name: string; age: string;
}) {
  return <FitLines className="stage-needs-what" forms={lined ? linedForms(what, title, count) : oneForms(what, OPEN_FORMS, title, count)}
    room={lined ? lines : 0}
    fallback={lined ? fits => protectedCut(what, count, fits) : undefined}
    lead={lined ? <span className="stage-needs-lined-who" data-text={name} aria-hidden="true" /> : undefined}
    trail={lined ? <span className="stage-needs-lined-age" data-text={age} data-trail="" aria-hidden="true" /> : undefined} />;
});

function NeedRow({ item, bot, now, current, offline, outcome, lined = false, lines = 3, folded: foldedAsked = false, onUnfold, onOpen, onMenu, onNotNow, onAnswer }: {
  item: NeedItem;
  lined?: boolean;
  lines?: number;
  folded?: boolean;
  onUnfold?: () => void;
  bot: BotTasksData["bots"][number] | undefined;
  now: number;
  current: boolean;
  offline: boolean;
  outcome: FillOutcome | null;
  onOpen: (threadId: string, messageSeq?: number, item?: NeedItem) => void;
  onMenu: (item: NeedItem, at: HTMLElement) => void;
  onNotNow?: (keyboard: boolean) => void;
  onAnswer?: (label: string) => void;
}) {
  const press = useDeskPress();
  const folded = foldedAsked && !lined;
  const [inside, setInside] = useState(false);
  const itemRef = useRef<HTMLButtonElement>(null);
  const what = item.what;
  const age = item.state ? "" : item.at !== undefined ? since(item.at, now) : "";
  const ageText = age ? age === "now" ? "just now" : `${age} ago` : "";
  const ageForms = ageText ? [ageText] : [];
  const shortName = item.kind === "thread" ? item.botName : item.botName.replace(/\s+Bot$/, "");
  const menuLabel = item.kind === "thread" ? `Actions for ${item.botName}` : botMenuLabel(item.botName, true);
  const asked = age ? askedAgo(age) : "";
  const showMenu = (li: HTMLElement) => {
    if (item.kind === "thread") li.querySelector<HTMLElement>(".stage-needs-menu")?.click(); else onMenu(item, li);
  };
  const parkable = !!item.notNowKey && !item.state;
  const canPark = (!!onNotNow || offline) && parkable && !lined;
  const sentAs = item.state === "answered" && outcome?.result === "sent" ? outcome.text : "";
  const answers = onAnswer && !folded && !lined ? boxAnswers(item) : [];
  const spent = !!item.state && !sentAs && !lined ? onAnswer ? boxAnswers({ ...item, state: undefined }) : [] : [];
  const keepPark = !!item.state && !sentAs && !!item.notNowKey && !lined;
  const sending = outcome?.result === "sending";
  const note = outcome?.result === "draft" ? "Your draft is in the message box: send or clear it first" : outcome?.result === "failed" ? "Not sent. Try again" : sending ? "Sending\u2026" : "";
  const headStatus = item.state === "later" ? <span className="stage-needs-later-mark"><Icon name="Clock" aria-hidden="true" />Later</span>
    : item.state && !sentAs ? <span className="stage-needs-later-mark"><Icon name="Check" aria-hidden="true" className="stage-needs-done" />{item.state === "answered" ? "Answered" : "Done"}</span>
    : sentAs ? null
    : ageForms.length ? <AgeFit className="stage-needs-age" forms={ageForms} /> : null;
  const hint = lined ? boxAnswers(item).length ? "Show its answers here" : "Show it here" : folded ? "Show its answers" : item.inPanel ? "Show the question" : answers.length ? "Open the chat" : item.options?.length ? "Open: its answers show above the message box" : "Open";
  const parkTool = canPark ? <button type="button" className="stage-needs-later radar-not-now" tabIndex={inside ? 0 : -1} aria-disabled={offline || undefined}
      aria-label={offline ? `Later is unavailable while the bots can't be reached: ${notNowLabel(item)}` : `Move to Later: ${notNowLabel(item)}`} title={offline ? "Later is unavailable while the bots can't be reached" : "Move this question to Later"}
      onPointerDown={event => event.stopPropagation()}
      onClick={event => {
        event.stopPropagation();
        if (offline || !onNotNow) return;
        const keyboard = event.detail === 0;
        if (!keyboard) itemRef.current?.focus({ preventScroll: true });
        onNotNow(keyboard);
      }}><span className="radar-not-now-pill">Later</span></button>
    : keepPark ? <span className="stage-needs-later radar-not-now" data-spent="" aria-hidden="true"><span className="radar-not-now-pill">Later</span></span> : null;
  const threadMenu = item.kind === "thread" && item.thread ? <ThreadActionsMenu thread={threadActionTarget(item.thread)} side="bottom" align="end" sideOffset={4}
      trigger={props => <button {...props} type="button" className="stage-needs-menu" tabIndex={inside ? 0 : -1} aria-label={menuLabel} title="Actions"
        onClick={event => { props.onClick?.(event); event.stopPropagation(); }}>
        <Icon name="MoreHorizontal" aria-hidden="true" />
      </button>} /> : null;
  const count = item.options?.length ?? 0;
  return <li data-need={item.id} data-lined={lined || undefined} data-lines={lined ? lines : undefined} data-current={current || undefined} data-state={item.state} data-folded={folded || undefined} data-park={parkTool ? "" : undefined} data-menu={threadMenu ? "" : undefined} {...press}
    onFocus={() => setInside(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInside(false); }}
    onContextMenu={event => {
      press.onContextMenu(event);
      if (event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      showMenu(event.currentTarget);
    }}
    onKeyDown={event => sideKeys(event, () => showMenu(event.currentTarget))}>
    <button type="button" ref={itemRef} className="stage-needs-item" data-lined={lined || undefined} data-kind={item.kind} data-state={item.state} title={`${item.botName}: ${what}`}
      aria-current={current ? "page" : undefined}
      aria-label={`${item.botName}: ${what.replace(/[.\s]+$/, "")}${item.consequence && !item.state ? `. ${item.consequence.replace(/[.\s]+$/, "")}` : ""}${item.state === "gone" ? ", done" : item.state === "later" ? ", moved to Later" : sentAs ? `, you sent ${sentAs}` : ""}${asked ? `, ${asked}` : ""}. ${hint}${answers.length ? `. Answers: ${answers.join(" or ")}` : ""}${canPark ? ". Right arrow to move to Later" : ""}`} aria-keyshortcuts={canPark ? "ArrowRight" : undefined}
      aria-haspopup={item.inPanel && !folded && !lined ? "dialog" : undefined} aria-expanded={folded || lined ? false : undefined}
      onClick={event => { if (folded || lined) onUnfold?.(); else if (item.inPanel) onMenu(item, event.currentTarget.closest("li") ?? event.currentTarget); else onOpen(item.threadId, item.messageSeq, item); }}>
      {bot ? <BotTaskFace bot={bot} size={16} /> : <Icon name="MessageSquare" aria-hidden="true" className="stage-needs-thread-icon" />}
      <span className="stage-needs-copy">
        <span className="stage-needs-who"><b>{shortName}</b><span className="stage-needs-status" aria-hidden="true">{headStatus}</span></span>
        <NeedQuestion what={what} title={item.title} count={count} lined={lined} lines={lines} name={shortName}
          age={item.state === "later" ? "Later" : item.state ? item.state === "answered" ? "Answered" : "Done" : ageText} />
        {!folded && !lined && !item.state ? <AskImpact className="stage-needs-impact" text={item.consequence} /> : null}
        {folded ? <span className="stage-needs-unfold" aria-hidden="true">{`${boxAnswers(item).length} answers`}<Icon name="ChevronDown" aria-hidden="true" /></span> : null}
      </span>
    </button>
    {lined || !(parkTool || threadMenu) ? null : <span className="stage-needs-tools">{parkTool}{threadMenu}</span>}
    {sentAs && !lined ? <p className="stage-needs-sent" aria-hidden="true"><Icon name="Check" aria-hidden="true" className="stage-needs-done" /><span>Sent: <Isolated text={`\u201c${sentAs}\u201d`} /></span></p> : null}
    {answers.length && !sentAs || spent.length || note ? <div className="stage-needs-foot" onClick={event => { if (!(event.target instanceof Element && event.target.closest("button"))) itemRef.current?.click(); }}>
      {answers.length && !sentAs ? <div className="stage-needs-answers radar-answers" role="group" aria-label={`Answers to: ${what}`} data-count={answers.length} ref={answerRow}>
        {answers.map(label => <button key={label} type="button" className="stage-needs-answer radar-answer" disabled={sending} aria-disabled={offline || undefined}
          aria-label={offline ? `${answerName(label, isRecommended(item, label))} can't be sent while the bots can't be reached` : item.worker ? `Send ${answerName(label, isRecommended(item, label))} to the ${item.botName} worker that asked` : `Send ${answerName(label, isRecommended(item, label))} to ${item.botName}: opens the chat and sends it`}
          title={offline ? "Can't send while the bots can't be reached" : "Opens the chat and sends this reply"}
          onPointerDown={event => event.stopPropagation()}
          onClick={event => { event.stopPropagation(); if (!offline) onAnswer!(label); }}><AnswerLabel label={label} all={answers} recommended={isRecommended(item, label)} /></button>)}
      </div> : null}
      {spent.length ? <div className="stage-needs-answers radar-answers" aria-hidden="true">{spent.map(label => <button key={label} type="button" className="stage-needs-answer radar-answer" data-spent="" disabled tabIndex={-1}><AnswerLabel label={label} all={spent} /></button>)}</div> : null}
      {note ? <span className="stage-needs-off" role="status">{note}</span> : null}
    </div> : null}
  </li>;
}
