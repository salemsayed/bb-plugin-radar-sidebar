import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { useSdk } from "@get-bb/plugin-sdk/app";
import type { WorkRow } from "@/lib/bots/work";
import { shortBotName } from "../bots";
import { LinkedText } from "../needs/LinkedText";
import type { WaitsNavigation } from "../needs/WaitsList";

const reply = z.object({
  thread: z.string(), seq: z.number(), kind: z.enum(["answer", "reply"]), excerpt: z.string().nullable(),
}).nullable();

type Open = WaitsNavigation["openThread"];

type Size = { height: number; controls: number; line: number };

function useExchangeSize({ detail, text }: WorkRow, place: z.infer<typeof reply> | undefined) {
  const root = useRef<HTMLDivElement>(null);
  const [natural, measure] = useState<Size | null>(null);
  const [available, resize] = useState(0);
  const [expanded, expand] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const card = root.current?.parentElement;
    if (!card) return;
    const frame = card.closest<HTMLElement>(".radar-list-body");
    const search = card.closest(".home")?.querySelector<HTMLElement>(".home-search");
    const matches = card.closest(".home-results")?.querySelector<HTMLElement>(".home-status");
    let width = 0;
    const fit = () => {
      if (!card.clientWidth) return;
      if (width !== card.clientWidth) {
        width = card.clientWidth;
        measure(null);
      }
      const header = (search?.offsetHeight ?? 0) + (matches ? matches.offsetHeight + 4 : 0);
      resize((frame?.clientHeight || window.innerHeight) - header - 16);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(card);
    if (frame) observer.observe(frame);
    return () => observer.disconnect();
  }, [detail, text, place]);
  useLayoutEffect(() => {
    const body = root.current;
    const card = body?.parentElement;
    if (!body || !card || natural || !available || !card.offsetHeight) return;
    const height = card.offsetHeight;
    const paragraphs = [...body.querySelectorAll("p")];
    const controls = height - paragraphs.reduce((sum, p) => sum + p.clientHeight, 0);
    measure({ height, controls, line: parseFloat(getComputedStyle(body).lineHeight) });
  }, [natural, available]);
  useLayoutEffect(() => {
    if (expanded !== null) root.current?.parentElement?.scrollIntoView({ block: "start" });
  }, [expanded]);
  const long = !!natural && natural.height > available;
  const compact = long && !expanded;
  const limit = (share: number) => {
    if (!compact || !natural) return undefined;
    const lines = Math.floor((available - natural.controls) / (4 * natural.line));
    return { WebkitLineClamp: Math.min(5, Math.max(1, lines)) * share };
  };
  return { root, long, compact, limit, toggle: () => expand(!expanded) };
}

export function Exchange({ row, open }: { row: WorkRow; open: Open }) {
  const sdk = useSdk();
  const [place, set] = useState<z.infer<typeof reply> | undefined>();
  const { root, long, compact, limit, toggle } = useExchangeSize(row, place);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let valid = true;
    set(undefined);
    fail(false);
    sdk.plugins.callRpc({ pluginId: "bots", method: "item.reply", input: { id: row.id }, outputSchema: reply }).then(result => {
      if (valid) set(result);
    }, () => {
      if (valid) { set(null); fail(true); }
    });
    return () => { valid = false; };
  }, [sdk, row.id, row.state, attempt]);
  return <div ref={root} className="home-detail" data-summary={compact || undefined}>
    {row.detail ? <p dir="auto" style={limit(1)}><LinkedText text={row.detail} onOpen={open} preview={compact} /></p> : null}
    {row.text ? <p dir="auto" className="home-answer" style={limit(1)}>
      <b>{row.responder ? shortBotName(row.responder) + " answered " : "You answered "}</b>
      <LinkedText text={row.text} onOpen={open} preview={compact} />
    </p> : null}
    {place?.excerpt ? <div className="home-excerpt">
      <b>Reply from {shortBotName(row.owner)}</b>
      <p dir="auto" style={limit(2)}><LinkedText text={place.excerpt} onOpen={open} preview={compact} /></p>
    </div> : null}
    <div className="home-links">
      {place === undefined ? <span role="status">Finding the reply…</span> : null}
      {failed ? <button type="button" onClick={() => retry(n => n + 1)}>Retry reply lookup</button> : null}
      <button type="button" onClick={() => open(place?.thread ?? row.thread, place?.seq)}>
        {place ? place.kind === "reply" ? "Open reply" : "Open answer" : "Open chat"}
      </button>
      {long ? <button type="button" className="home-expand" aria-expanded={!compact} onClick={toggle}>
        {compact ? "Expand" : "Show less"}
      </button> : null}
    </div>
  </div>;
}
