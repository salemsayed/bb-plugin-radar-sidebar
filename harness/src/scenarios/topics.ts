import { tasks } from "../build";
import { DAY, HOUR, MINUTE, ago } from "../clock";
import type { BotTopicView } from "@/lib/botTopics";
import type { Scenario } from "./types";

function topic(fields: Pick<BotTopicView, "threadId" | "botKey" | "kind" | "title" | "state" | "statusLine"> & Partial<BotTopicView>): BotTopicView {
  return { createdAt: ago(DAY), updatedAt: ago(HOUR), ...fields };
}

export const topics: Scenario[] = [
  {
    id: "topics",
    title: "Bot topics inline",
    look: "A topic bot lists its open topics under its row, needs-you first, with an archive action on finished and waiting ones and a History footer. Other bots keep their usual row.",
    sketch: {
      focus: "erbareeq",
      bots: {
        erbareeq: {
          lastReply: ago(6 * MINUTE),
          topics: [
            topic({ threadId: "thr_topic_done", botKey: "erbareeq", kind: "task", title: "Renew warranty dates from stock-count QRs", state: "done", statusLine: "Deployed and verified on production", updatedAt: ago(3 * HOUR) }),
            topic({ threadId: "thr_topic_wait", botKey: "erbareeq", kind: "task", title: "Installer points for Ahmed Taha", state: "waiting", statusLine: "", waitReason: "Waiting for Ahmed's photo of the QR", updatedAt: ago(40 * MINUTE) }),
            topic({ threadId: "thr_topic_ask", botKey: "erbareeq", kind: "task", title: "Approve the March price list", state: "needs_you", statusLine: "Two prices changed since last month", updatedAt: ago(12 * MINUTE) }),
            topic({ threadId: "thr_topic_desk", botKey: "erbareeq", kind: "desk", title: "Feedback #38 · collapsible customers section", state: "active", statusLine: "Drafting the reply to Mona", updatedAt: ago(4 * MINUTE), deskId: "desk_38" }),
            topic({ threadId: "thr_topic_live", botKey: "erbareeq", kind: "task", title: "تحديث الضمان لعميل المعادي", state: "active", statusLine: "يراجع الفاتورة الآن", updatedAt: ago(2 * MINUTE) }),
            topic({ threadId: "thr_topic_alert", botKey: "erbareeq", kind: "alert", title: "Backup job did not run last night", state: "active", statusLine: "Checking the cron log", updatedAt: ago(25 * MINUTE) }),
          ],
          archivedTopics: [
            topic({ threadId: "thr_topic_old1", botKey: "erbareeq", kind: "task", title: "Fix the invoice PDF footer", state: "archived", statusLine: "Done", archivedAt: ago(2 * DAY) }),
            topic({ threadId: "thr_topic_old2", botKey: "erbareeq", kind: "desk", title: "Bricks #5875 · Installer points", state: "archived", statusLine: "Closed", archivedAt: ago(5 * DAY) }),
          ],
        },
        store: {
          lastReply: ago(2 * HOUR),
          topics: [],
          archivedTopics: [topic({ threadId: "thr_topic_store_old", botKey: "store", kind: "task", title: "Restock alert copy", state: "archived", statusLine: "Done", archivedAt: ago(3 * DAY) })],
          tasks: [tasks.done({ bot: "store", title: "Weekly check" }, ago(26 * HOUR))],
        },
      },
    },
  },
];
