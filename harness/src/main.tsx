import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "../theme/bb.css";
import "../../app.css";
import "./harness.css";
import { experimental_useSidebarThreads } from "@get-bb/plugin-sdk/app";
import { BotPanelTab } from "@/components/radar/BotPanelTab";
import { BotsView } from "@/components/radar/BotsView";
import { RadarThreadList } from "@/components/radar/RadarThreadList";
import { RadarThreadsList } from "@/components/radar/RadarThreadsList";
import { NeedsYouLane } from "@/components/radar/needs/NeedsYouLane";
import { useBotRoster, useBotsLive, useWaits, waitingThreads } from "@/lib/bots/live";
import { BOTS, buildWorld, coordinator } from "./build";
import { Gallery } from "./Gallery";
import { NOW, freezeClock } from "./clock";
import { SCENARIOS, type Scenario } from "./scenarios";
import { currentWorld, setWorld } from "./world";

type View = "desktop" | "phone";
type Surface = "board" | "tab" | "lane" | "crew" | "switched";
const SURFACES: readonly Surface[] = ["board", "tab", "lane", "crew", "switched"];
const PHONE_MAX_WIDTH = 640;

function readParams() {
  const params = new URLSearchParams(location.search);
  const view = params.get("view");
  const surface = SURFACES.find(item => item === params.get("surface")) ?? "board";
  const width = Number(params.get("width"));
  const bots = Number(params.get("bots"));
  return {
    scenario: SCENARIOS.find(item => item.id === params.get("s")) ?? null,
    view: (view === "phone" || view === "desktop" ? view : window.innerWidth <= PHONE_MAX_WIDTH ? "phone" : "desktop") as View,
    dark: params.get("theme") === "dark",
    surface,
    sidebarWidth: Number.isFinite(width) && width > 0 ? width : null,
    bots: Number.isInteger(bots) && bots > 0 ? bots : null,
    active: params.get("active"),
    panel: params.get("panel") === "open",
    gallery: params.get("gallery"),
  };
}

function href(id: string, view: View, dark: boolean): string {
  return `?s=${id}&view=${view}${dark ? "&theme=dark" : ""}`;
}

function Index() {
  return <main className="harness-index">
    <h1>Radar Needs-you scenarios</h1>
    <p>Each scenario renders the real Bots sidebar against a fake bots and desks plugin. Clock frozen at Thu 12 Nov 2026, 13:40 Cairo.</p>
    <ol>{SCENARIOS.map(item => <li key={item.id}>
      <b>{item.title}</b>
      <span>{item.look}</span>
      <nav>
        <a href={href(item.id, "desktop", false)}>Desktop</a>
        <a href={href(item.id, "phone", false)}>Phone</a>
        <a href={href(item.id, "desktop", true)}>Desktop dark</a>
        <a href={href(item.id, "phone", true)}>Phone dark</a>
        <a href={`${href(item.id, "desktop", false)}&panel=open`}>Bot panel</a>
        <a href={`${href(item.id, "desktop", false)}&surface=tab`}>Bot tab</a>
        <a href={`${href(item.id, "desktop", false)}&surface=lane`}>Thread list lane</a>
        <a href={`${href(item.id, "desktop", false)}&surface=crew&width=320`}>Thread list</a>
      </nav>
    </li>)}</ol>
  </main>;
}

function announce(text: string): void {
  window.dispatchEvent(new CustomEvent("harness:action", { detail: text }));
}

const opening = (threadId: string, messageSeq?: number) => messageSeq === undefined ? `open ${threadId}` : `open ${threadId} at message ${messageSeq}`;

function Board({ view }: { view: View }) {
  const { active } = readParams();
  const { threads } = experimental_useSidebarThreads();
  const roster = useBotRoster(true);
  const { overview } = useBotsLive(true);
  const waiting = useMemo(() => waitingThreads(threads, roster), [threads, roster]);
  const live = useWaits({ threads: waiting, now: NOW });
  return <div className="radar-list-shell" data-radar-mode="bots"><div className={`radar-list radar-bots-list${view === "phone" ? " radar-list-compact" : ""}`}><div className="radar-list-body">
    <BotsView roster={roster} live={live} status={overview.status} activeThreadId={active ? coordinator(active) : null} isCompactViewport={view === "phone"} now={NOW}
      onOpen={(threadId, messageSeq) => announce(opening(threadId, messageSeq))} onShowThreads={() => announce("show all threads")} />
  </div></div></div>;
}

function Lane() {
  const live = useWaits({ now: NOW });
  const [open, setOpen] = useState(true);
  return <div className="radar-list"><div className="radar-list-body">
    <NeedsYouLane live={live} now={NOW} nav={{ openThread: (id, messageSeq) => announce(opening(id, messageSeq)), openDesk: desk => announce(`open desk ${desk.id}`) }} waitingCount={0} open={open} onToggle={() => setOpen(value => !value)} />
  </div></div>;
}

function Crew({ view }: { view: View }) {
  return <RadarThreadsList activeThreadId={null} activeProjectId={null} experimental_scrollElement={document.body} isCompactViewport={view === "phone"} onNavigate={() => announce("navigate")} />;
}

function useReady(scenario: Scenario, panel: boolean) {
  const { overview, queue } = useBotsLive(true);
  useEffect(() => {
    if (overview.status === "loading" || queue.status === "loading") return;
    let cancelled = false;
    const settle = () => {
      if (cancelled) return;
      if (panel && !document.querySelector(".dispatch-panel")) {
        document.querySelector<HTMLElement>(`.stage-row[data-bot="${scenario.sketch.focus}"] .stage-more`)?.click();
        setTimeout(settle, 60);
        return;
      }
      void document.fonts.ready.then(() => requestAnimationFrame(() => { document.documentElement.dataset.harnessReady = "true"; }));
    };
    const timer = setTimeout(settle, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [overview.status, queue.status, scenario, panel]);
}

function Stage({ scenario, view, surface, panel, sidebarWidth }: { scenario: Scenario; view: View; surface: Surface; panel: boolean; sidebarWidth: number | null }) {
  useReady(scenario, panel);
  const [log, setLog] = useState<string[]>([]);
  useEffect(() => {
    const onAction = (event: Event) => setLog(lines => [...lines.slice(-4), String((event as CustomEvent<string>).detail)]);
    window.addEventListener("harness:action", onAction);
    return () => window.removeEventListener("harness:action", onAction);
  }, []);
  if (surface === "tab") return <div className="harness-app" data-view={view} data-bb-plugin="radar-sidebar">
    <section className="harness-tab"><BotPanelTab threadId={coordinator(scenario.sketch.focus)} /></section>
  </div>;
  if (surface === "lane") return <div className="harness-app" data-view={view} data-bb-plugin="radar-sidebar">
    <aside className="harness-sidebar"><Lane /></aside>
  </div>;
  if (surface === "switched") return <div className="harness-app" data-view={view} data-bb-plugin="radar-sidebar">
    <aside className="harness-sidebar" style={sidebarWidth ? { width: sidebarWidth } : undefined}>
      <RadarThreadList activeThreadId={null} activeProjectId={null} experimental_scrollElement={document.body}
        isCompactViewport={view === "phone"} onNavigate={() => announce("navigate")} />
    </aside>
  </div>;
  if (surface === "crew") return <div className="harness-app" data-view={view} data-bb-plugin="radar-sidebar">
    <aside className="harness-sidebar" style={sidebarWidth ? { width: sidebarWidth } : undefined}><Crew view={view} /></aside>
  </div>;
  return <div className="harness-app" data-view={view} data-bb-plugin="radar-sidebar">
    {view === "desktop" ? <div className="harness-rail" aria-hidden="true" /> : null}
    <aside className="harness-sidebar" style={sidebarWidth ? { width: sidebarWidth } : undefined}><Board view={view} /></aside>
    {view === "desktop" ? <section className="harness-main">
      <a href="?">All scenarios</a>
      <h1>{scenario.title}</h1>
      <p>{scenario.look}</p>
      <p className="harness-bot">{BOTS.find(bot => bot.key === scenario.sketch.focus)?.name} · {scenario.id}</p>
      {log.length ? <ul className="harness-log">{log.map((line, i) => <li key={i}>{line}</li>)}</ul> : null}
    </section> : null}
  </div>;
}

function App() {
  const { scenario, view, dark, surface, panel, gallery, sidebarWidth } = readParams();
  document.documentElement.classList.toggle("dark", dark);
  if (gallery) return <Gallery part={gallery} />;
  if (!scenario) return <Index />;
  return <Stage scenario={scenario} view={view} surface={surface} panel={panel} sidebarWidth={sidebarWidth} />;
}

freezeClock();
try { localStorage.clear(); } catch { void 0; }
const chosen = readParams().scenario;
if (chosen) {
  const mock = buildWorld(chosen.sketch, readParams().bots);
  const snapshot = (window as Window & { harnessSnapshot?: Partial<typeof mock> }).harnessSnapshot;
  setWorld({ ...mock, ...snapshot, calls: [] });
}
Object.assign(window, { harnessCalls: () => currentWorld().calls, harnessWorld: currentWorld });
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
