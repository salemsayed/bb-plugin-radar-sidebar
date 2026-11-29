import { experimental_useRpcQuery } from "@get-bb/plugin-sdk/app";
import type { OriginalOf } from "./workText";
import { z } from "zod";

const contract = {
  bot_request_originals: {
    input: z.object({}),
    output: z.object({ originals: z.array(z.object({ threadId: z.string(), seq: z.number(), text: z.string() })) }),
    tags: () => ["bots"],
  },
} as const;

export function useRequestOriginals() {
  const result = experimental_useRpcQuery({ pluginId: "orchestrator-mode", contract, method: "bot_request_originals", input: {} });
  return result.data?.originals;
}

export function originalLookup(asks: readonly { threadId: string; seq: number; text: string }[]): OriginalOf {
  return (threadId, seq, words) => {
    const same = asks.find(ask => ask.threadId === threadId && ask.seq === seq);
    if (same) return same.text;
    if (words.length < 16) return undefined;
    for (const ask of asks) {
      const at = ask.text.indexOf(words);
      if (at >= 0) return ask.text.slice(at);
    }
    return undefined;
  };
}
