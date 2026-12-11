import { textParts, THREAD_LABEL } from "@/lib/bots/refs";

export function LinkedText({ text, onOpen }: { text: string; onOpen: (threadId: string, messageSeq?: number) => void }) {
  return <>{textParts(text).map((part, index) => part.kind === "text" ? part.text
    : <button key={index} type="button" className="rw-link" onClick={() => onOpen(part.thread, part.seq ?? undefined)}>{THREAD_LABEL}</button>)}</>;
}
