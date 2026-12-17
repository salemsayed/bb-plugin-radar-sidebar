import { useSdk } from "@get-bb/plugin-sdk/app";
import { useEffect, useState } from "react";

type Choice = { id: string; label: string; attachment?: string };

function Preview({ choice, threadId }: { choice: Choice; threadId: string }) {
  const sdk = useSdk();
  const [attempt, retry] = useState(0);
  const [zoom, enlarge] = useState(false);
  const [url, show] = useState<string | null>(null);
  const path = choice.attachment;
  const video = /\.(mp4|mov|webm)$/i.test(path ?? "");
  useEffect(() => {
    if (!path || !attempt) return;
    const controller = new AbortController();
    const { signal } = controller;
    let src: string | undefined;
    show(null);
    void (async () => {
      const thread = await sdk.threads.get({ threadId, signal });
      const file = await sdk.projects.attachments.read({ projectId: thread.projectId, path, signal });
      if (signal.aborted) return;
      if (!(video ? /^video\/(mp4|quicktime|webm)$/i : /^image\/(png|jpeg|webp|gif)$/i).test(file.mimeType)) throw Error();
      src = URL.createObjectURL(new Blob([new Uint8Array(file.bytes)], { type: file.mimeType }));
      show(src);
    })().catch(() => { if (!signal.aborted) show(""); });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [sdk, path, attempt, threadId, video]);
  if (!path) return null;
  if (!url) return <button type="button" className="rw-option" disabled={!!attempt && url === null}
    onClick={() => retry(attempt + 1)}>
    {url === "" ? "Preview unavailable. Retry" : attempt ? "Loading…" : video ? "Play video" : "View picture"}
  </button>;
  if (video) return <video src={url} aria-label={choice.label} controls playsInline style={{ width: "100%" }} onError={() => show("")} />;
  return <div style={{ overflow: "auto", maxHeight: "55vh" }}>
    <button type="button" aria-label={(zoom ? "Shrink " : "Enlarge ") + choice.label} style={{ display: "block", width: zoom ? "220%" : "100%", cursor: zoom ? "zoom-out" : "zoom-in" }}
      onClick={() => enlarge(!zoom)}>
      <img alt={choice.label} src={url} style={{ width: "100%", maxWidth: "none" }} onError={() => show("")} />
    </button>
  </div>;
}

export function ChoiceMedia({ choices, threadId, busy, send, recommend }: {
  choices: Choice[]; threadId: string; busy: boolean; send: (label: string) => void; recommend: string | null;
}) {
  const [selected, select] = useState<string>();
  const current = choices.find(c => c.id === selected);
  return <div style={{ display: "grid", gap: 10, padding: "8px 0", gridTemplateColumns: "minmax(0, 1fr)" }}>
    {choices.map(c => <div key={c.id} style={{ display: "grid", gap: 4, minWidth: 0 }}>
      <button type="button" className="rw-option" disabled={busy} aria-pressed={selected === c.id}
        data-suggested={selected === c.id || undefined} onClick={() => select(c.id)}>
        <bdi dir="auto">{selected === c.id ? "✓ " : ""}{c.label}</bdi>
        {recommend === c.label ? <small>suggested</small> : null}
      </button>
      <Preview choice={c} threadId={threadId} />
    </div>)}
    <button type="button" className="rw-option" disabled={!current || busy} onClick={() => current && send(current.label)}>
      {current ? "Confirm " + current.label : "Choose an option"}
    </button>
  </div>;
}
