import { textParts, THREAD_LABEL } from "@/lib/bots/refs";

export function LinkedText({ text, onOpen }: { text: string; onOpen: (threadId: string, messageSeq?: number) => void }) {
  return (
    <>
      {textParts(text).map((part, index) => {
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
