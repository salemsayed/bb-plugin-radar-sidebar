import { tasks } from "../build";
import { HOUR, MINUTE, ago, cairo } from "../clock";
import type { Scenario } from "./types";

const HELD = "Morning review: the completion checker held this result twice (missing proof for 2 requirements). Look again with fresh eyes: add proof only if there is new proof, ask Salem only if he alone can settle it, otherwise record the real wait. Do not repost the result to Salem.";
const FORM = "Payroll phase 1: ready\nRelease Release, keep old tables / Release with the drop / Not yet\nFinance questions Send to Sherif / I'll handle them";

export const live: Scenario[] = [
  {
    id: "live-copy",
    title: "Copy from the live bots",
    look: "A bot without desks: no desk history above its work. A two-question form reads as a headline and its field names. Unseen updates read as plain English with Jump and Seen clear of the text. Waiting rows say why and when. Chief only has a parked question, and its sidebar line says so.",
    sketch: {
      focus: "lab",
      bots: {
        lab: {
          lastReply: ago(6 * MINUTE),
          tasks: [
            tasks.needs({ bot: "lab", title: "Payroll phase 1" }, FORM, ago(25 * MINUTE)),
            tasks.waitingOnBot({ bot: "lab", title: "Hark notification sounds" }, HELD, cairo(1, "08:30")),
            tasks.waitingOnSomeone({ bot: "lab", title: "Payroll tables cleanup", outcome: "Old payroll tables are dropped once finance signs off" }, "Waiting for Sherif to confirm the old payroll tables can go", "Sherif", cairo(0, "16:00")),
            tasks.waitingOnBot({ bot: "lab", title: "Nightly backup size" }, "Compares the size after the 13:00 report run", cairo(0, "15:30")),
          ],
          updates: [
            { key: "task:ptask_live1", kind: "done", title: "Hark bots pilot", summary: "On the bot: Worker is building the Hark plugin and wiring lock-screen answers for every bot", threadId: "thr_work_live1", messageSeq: 41, moveCount: 2, updatedAt: ago(14 * MINUTE) },
            { key: "task:ptask_live2", kind: "done", title: "Radar sidebar 0.6.4 release", summary: "On you: Release is live and checked on both machines", threadId: "thr_work_live2", messageSeq: 77, moveCount: 3, updatedAt: ago(2 * HOUR) },
          ],
        },
        chief: {
          lastReply: ago(3 * HOUR),
          tasks: [tasks.notNow({ bot: "chief", title: "Quarterly vendor review" }, "Move the vendor review to January?", ago(5 * HOUR))],
        },
        home: {
          lastReply: ago(40 * MINUTE),
          tasks: [tasks.waitingOnBot({ bot: "home", title: "Water heater timer" }, "Checks the tank temperature after the 13:00 heating run", cairo(0, "15:30"))],
        },
      },
    },
  },
];
