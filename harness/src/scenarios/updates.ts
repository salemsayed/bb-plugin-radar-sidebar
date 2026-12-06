import { coordinator, tasks } from "../build";
import { HOUR, MINUTE, ago } from "../clock";
import type { Scenario } from "./types";

export const updates: Scenario[] = [
  {
    id: "unseen-updates",
    title: "Unseen updates, nothing asked",
    look: "The sidebar row carries a muted updates pill; the panel lists them under Needs you with Jump and Seen, and the tally counts them.",
    sketch: {
      focus: "erbareeq",
      bots: {
        erbareeq: {
          lastReply: ago(20 * MINUTE),
          tasks: [tasks.working({ bot: "erbareeq", title: "Supplier price sheet" }, "Comparing the March sheet")],
          updates: [
            { key: "task:ptask_u1", kind: "done", title: "Invoice for Ahmed", summary: "Sent the corrected invoice and logged it in the ledger", threadId: "thr_work_u1", messageSeq: 88, moveCount: 3, updatedAt: ago(12 * MINUTE) },
            { key: "desk:wa-mona", kind: "desk", title: "WhatsApp · Mona", summary: "Mona confirmed the Thursday delivery window", threadId: "thr_desk_mona", moveCount: 1, updatedAt: ago(40 * MINUTE) },
            { key: "task:ptask_u3", kind: "blocked", title: "Customs papers for container 14", summary: "The broker needs the packing list in Arabic before Sunday", threadId: "thr_work_u3", moveCount: 2, updatedAt: ago(2 * HOUR) },
            { key: "task:ptask_u4", kind: "stopped", title: "Old CRM export", summary: "", threadId: "thr_work_u4", moveCount: 1, updatedAt: ago(5 * HOUR) },
          ],
        },
        store: {
          lastReply: ago(HOUR),
          updates: [{ key: "task:ptask_s1", kind: "waiting", title: "Shipping rates table", summary: "Waiting for the courier's new rates", threadId: "thr_work_s1", moveCount: 1, updatedAt: ago(30 * MINUTE) }],
        },
      },
    },
  },
  {
    id: "updates-behind-ask",
    title: "Updates behind an open question",
    look: "The bot asks something: its row shows the amber question, not the updates pill. The panel still lists the updates under Needs you.",
    sketch: {
      focus: "bricks",
      bots: {
        bricks: {
          lastReply: ago(10 * MINUTE),
          tasks: [tasks.needs({ bot: "bricks", title: "Warranty reset for ticket 812" }, "Reset the warranty date to today?", ago(10 * MINUTE), { options: ["Yes, reset it", "No, keep it"] })],
          updates: [
            { key: "task:ptask_b1", kind: "done", title: "Installer points for Karim", summary: "Credited 400 points", threadId: "thr_work_b1", moveCount: 1, updatedAt: ago(25 * MINUTE) },
            { key: "task:ptask_b2", kind: "done", title: "Seminar gifts list", summary: "", threadId: coordinator("bricks"), moveCount: 4, updatedAt: ago(3 * HOUR) },
          ],
        },
      },
    },
  },
];
