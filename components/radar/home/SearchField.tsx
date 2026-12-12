import type { KeyboardEvent, RefObject } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Search01Icon from "@hugeicons/core-free-icons/Search01Icon";

type Field = {
  input: RefObject<HTMLInputElement | null>;
  query: string;
  clear: () => void;
  picking: boolean;
  launch: () => void;
};

export function searchKeys(event: KeyboardEvent<HTMLDivElement>, { input, query, clear, picking, launch }: Field) {
  const term = query.trim();
  if (event.nativeEvent.isComposing) return;
  const target = event.target as HTMLElement;
  const inSearch = target === input.current || target.matches(".home-line");
  const plain = !event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey;
  const inPicker = picking && (target === input.current || target.closest(".home-chats"));
  if (event.key === "Escape" && (inPicker || query && inSearch)) {
    event.preventDefault();
    event.stopPropagation();
    clear();
    return;
  }
  if (picking && target === input.current && event.key === "ArrowDown" && plain) {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.querySelector<HTMLElement>('.stage-chat[tabindex="0"]')?.focus();
    return;
  }
  if (term && plain && inSearch) {
    const results = [...event.currentTarget.querySelectorAll<HTMLElement>(".home-results .home-line")];
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      const next = results.indexOf(target) + (event.key === "ArrowUp" ? -1 : 1);
      (results[next] ?? input.current)?.focus();
    }
    if (event.key === "Enter" && target === input.current && !event.repeat && results.length) {
      event.preventDefault();
      event.stopPropagation();
      results[0]!.click();
    }
  }
  if (event.key === "/" && !event.altKey && !event.metaKey && !event.ctrlKey && !(event.target as Element).closest("input,textarea,[contenteditable]")) {
    event.preventDefault();
    launch();
    input.current?.focus();
  }
}

export function SearchField({ input, query, clear, picking, launch, search }: Field & { search: (value: string) => void }) {
  return <div className="home-search">
    <HugeiconsIcon icon={Search01Icon} aria-hidden="true" />
    <input ref={input} type="search" onClick={launch} autoComplete="off" dir="auto" aria-label="Search bots and work" aria-keyshortcuts="/"
      onPaste={event => {
        const text = event.clipboardData.getData("text/plain");
        if (!/[\r\n]/.test(text)) return;
        event.preventDefault();
        const field = event.currentTarget;
        const start = field.selectionStart ?? query.length;
        const pasted = text.replace(/\s+/gu, " ");
        const end = field.selectionEnd ?? start;
        field.setRangeText(pasted, start, end, "end");
        search(field.value);
      }}
      placeholder={picking ? "Type to search" : "Search bots and work"} value={query} onChange={event => search(event.target.value)} />
    {query || picking ? <button type="button" className="home-tool" aria-label={query ? "Clear search" : "Close search"} onClick={clear}><HugeiconsIcon icon={Cancel01Icon} aria-hidden="true" /></button> : null}
  </div>;
}
