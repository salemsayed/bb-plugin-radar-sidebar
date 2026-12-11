import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { z } from "zod";
import { Icon } from "@/components/ui/icon";
import { needsRpcContract } from "@/lib/needs";
import { ReminderTimePicker } from "./ReminderTimePicker";
import { needsChanged } from "@/lib/needsClient";

const paramsSchema = z.object({ messageId: z.string(), text: z.string() });
export function RemindMePanel({ threadId, params }: { threadId: string; params: unknown }) {
  const rpc = useRpc<typeof needsRpcContract>();
  const parsed = paramsSchema.safeParse(params);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  if (!parsed.success || !parsed.data.text) return <p>Select a message’s Remind me action to choose a time.</p>;
  const { messageId, text } = parsed.data;
  return <section className="radar-remind-panel" aria-label="Remind me">
    <header className="radar-remind-head"><span className="radar-remind-icon"><Icon name="Clock" aria-hidden="true" /></span><h3>Remind me</h3></header>
    <blockquote className="radar-remind-quote" dir="auto">{text}</blockquote>
    {saved ? <p className="radar-remind-saved" role="status"><Icon name="CircleCheck" aria-hidden="true" />Reminder set.</p> : <ReminderTimePicker now={now} busy={busy} onChoose={until => {
      if (busy) return;
      setBusy(true); setError(null);
      void rpc.call("crew_remind", { threadId, messageId, text, until }).then(() => {
        setSaved(true); needsChanged();
      }).catch(() => setError("Couldn’t set the reminder. Try again.")).finally(() => setBusy(false));
    }} />}
    {error ? <p role="alert">{error}</p> : null}
  </section>;
}
