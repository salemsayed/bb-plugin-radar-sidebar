import { useState } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { BOTS_PLUGIN, itemResult, type Item } from "@/lib/bots/shapes";
import { shortBotName } from "../bots";
import { LinkedText } from "./LinkedText";

export function ReplyPreview({ id, wait, open }: {
  id: string; wait: NonNullable<Item["replyWait"]>; open: (thread: string, seq?: number) => void;
}) {
  const sdk = useSdk();
  const [detail, show] = useState<"loading" | "failed" | { text: string }>();
  const expanded = typeof detail === "object";
  const toggle = async () => {
    if (expanded) return show(undefined);
    show("loading");
    try {
      const { item } = await sdk.plugins.callRpc({
        pluginId: BOTS_PLUGIN, method: "item.get", input: { id, fullReply: true }, outputSchema: itemResult,
      });
      const current = item.replyWait;
      if (current?.handoff !== wait.handoff || current.revision !== wait.revision || !current.excerpt || current.truncated) return show("failed");
      show({ text: current.excerpt });
    } catch { show("failed"); }
  };
  return <div className="rw-update">
    <b>{shortBotName(wait.name)} replied</b>
    {wait.truncated ? <button type="button" className="rw-link" aria-expanded={expanded} disabled={detail === "loading"} onClick={toggle}>
      {expanded ? "Show less" : detail === "loading" ? "Loading…" : detail === "failed" ? "Retry full reply" : "Full reply"}
    </button> : null}
    <p dir="auto"><LinkedText text={expanded ? detail.text : wait.excerpt ?? ""} preview={wait.truncated && !expanded} onOpen={open} /></p>
  </div>;
}
