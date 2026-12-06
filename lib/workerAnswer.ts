import { z } from "zod";
import type { useSdk } from "@get-bb/plugin-sdk/app";
import type { BotTaskRow } from "./botTasks";
import { WORKER_ASK_TAG } from "./questionRecords";

const CORE = "orchestrator-mode";
const answered = z.object({ id: z.string(), threadId: z.string() });

export const isWorkerAsk = (task: Pick<BotTaskRow, "tags">) => task.tags.includes(WORKER_ASK_TAG);

export function answerWorker(sdk: Pick<ReturnType<typeof useSdk>, "plugins">, questionId: string, text: string) {
  return sdk.plugins.callRpc({ pluginId: CORE, method: "needs_answer", input: { id: questionId, text }, outputSchema: answered });
}
