import { textParts, THREAD_LABEL } from "@/lib/bots/refs";

export function LinkedText({ text, onOpen, preview }: { text: string; preview?: boolean; onOpen: (threadId: string, messageSeq?: number) => void }) {
  return (
    <>
      {textParts(text).map((part, index) => {
        if (part.kind === "thread" && preview) return THREAD_LABEL;
        if (part.kind === "thread") return (
          <button key={index} type="button" className="rw-link" onClick={() => onOpen(part.thread, part.seq ?? undefined)}>{THREAD_LABEL}</button>
        );
        if (part.style === "bold") return <strong key={index}>{part.text}</strong>;
        if (part.style === "code") return <code key={index}>{part.text}</code>;
        return part.text;
      })}
    </>
  );
}
