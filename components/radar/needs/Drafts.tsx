import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Waits } from "@/lib/bots/waits";
import type { Question } from "@/lib/bots/shapes";

type Draft = { text: string; fields: Readonly<Record<string, string>> };
type Stored = { signature: string; draft: Draft };
const blank: Draft = { text: "", fields: {} };

function draftStore() {
  const values = new Map<string, Stored>();
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    read(id: string, signature: string) {
      const row = values.get(id);
      return row?.signature === signature ? row.draft : blank;
    },
    write(id: string, signature: string, draft: Draft) {
      values.set(id, { signature, draft });
      for (const listener of listeners) listener();
    },
    keep(waits: Waits) {
      if (!values.size) return;
      const pending = new Set(waits.later.map(row => row.id));
      for (const group of waits.groups) {
        for (const row of group.rows) {
          if (row.kind === "item" && (row.item.state === "open" || row.item.state === "later")) pending.add(row.id);
        }
      }
      for (const id of values.keys()) if (!pending.has(id)) values.delete(id);
    },
  };
}

const Drafts = createContext<ReturnType<typeof draftStore> | null>(null);

export function AnswerDrafts({ waits, children }: { waits: Waits; children: ReactNode }) {
  const parent = useContext(Drafts);
  const [store] = useState(() => parent ?? draftStore());
  useEffect(() => { if (!parent) store.keep(waits); }, [waits, store, parent]);
  return <Drafts.Provider value={store}>{children}</Drafts.Provider>;
}

export const draftSignature = (item: Question) =>
  JSON.stringify([item.bot, item.openedAt, item.body.fields.length ? item.body.fields : item.body]);

export function useAnswerDraft(item: Question) {
  const shared = useContext(Drafts);
  const [local] = useState(() => shared ?? draftStore());
  const store = shared ?? local;
  const signature = draftSignature(item);
  const read = () => store.read(item.id, signature);
  const draft = useSyncExternalStore(store.subscribe, read, () => blank);
  const update = (patch: Partial<Draft>) => store.write(item.id, signature, { ...read(), ...patch });
  return { ...draft, update };
}
