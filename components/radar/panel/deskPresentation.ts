import { deskTitle, type BotDesk, type DeskTone } from "@/lib/botTasks";
import { capitalFirst, plainNote } from "../workText";

export interface DeskParts { channel: string; person: string; subject: string }
export interface DeskLabel { words: string; tone: DeskTone }

const CHANNEL = /^(?:chat|whatsapp|dm|desk|email|ticket chat)$/i;
const TICKET_DESK = /^(Feedback|Bricks|Redemption|Support)\s*(#\d+)\s*(?:[·:]|-)\s*(.+)$/i;

function parsedParts(desk: Pick<BotDesk, "label" | "title">): DeskParts {
  const clean = plainNote(deskTitle(desk)).trim();
  const ticket = TICKET_DESK.exec(clean);
  if (ticket) {
    const kind = capitalFirst(ticket[1]!.toLowerCase());
    return { channel: `${kind} ${ticket[2]!}`, person: "", subject: capitalFirst(ticket[3]!.trim()) };
  }
  const parts = clean.split(/\s+·\s+/).map(part => part.trim()).filter(Boolean);
  const label = desk.label.trim();
  const named = parts.length > 1 && (CHANNEL.test(parts[0]!) || parts[0]!.toLowerCase() === label.toLowerCase());
  const channel = named ? parts.shift()! : label;
  const person = parts.length > 1 ? parts.shift()! : "";
  return { channel: /^whatsapp$/i.test(channel) ? "WhatsApp" : capitalFirst(channel), person, subject: capitalFirst(parts.join(" · ") || channel) };
}

export function deskParts(desk: Pick<BotDesk, "label" | "title" | "presentation">): DeskParts {
  const shown = desk.presentation;
  return shown ? { channel: shown.channel, person: shown.person, subject: shown.subject } : parsedParts(desk);
}

function fallbackLabel(desk: Pick<BotDesk, "status" | "waitingOn" | "question" | "pendingCount">): DeskLabel {
  if (desk.question?.state === "open") return { words: "Answer needed", tone: "ask" };
  if (desk.question?.state === "later") return { words: "Later", tone: "neutral" };
  const pending = desk.pendingCount ?? 0;
  if (pending > 0 || desk.status === "draft") return { words: pending > 1 ? `${pending} to approve` : "Reply ready", tone: "warn" };
  if (desk.status === "blocked") return { words: "Answer needed", tone: "ask" };
  if (desk.status === "working") return { words: "Working", tone: "info" };
  if (desk.status === "deferred") return { words: "Queued", tone: "neutral" };
  if (desk.status === "waiting") return { words: desk.waitingOn ? `Waiting on ${desk.waitingOn}` : "Waiting", tone: "neutral" };
  if (desk.status === "info") return { words: "For your info", tone: "neutral" };
  return { words: "Done", tone: "good" };
}

export function deskLabel(desk: Pick<BotDesk, "status" | "waitingOn" | "question" | "pendingCount" | "presentation">): DeskLabel {
  return desk.presentation ? { words: desk.presentation.status, tone: desk.presentation.tone } : fallbackLabel(desk);
}
