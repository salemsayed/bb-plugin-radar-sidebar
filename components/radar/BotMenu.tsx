import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { menuPlacement, type MenuPlacement } from "./menuPlacement";
import { experimental_Icon as HostIcon, experimental_useThreadActions as useThreadActions, type PluginThreadActionEntry, type PluginThreadActionTarget } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";

const HIDDEN = new Set(["bb--core/pin", "bb--core/rename", "bb--core/regenerateTitle", "bb--core/archive", "bb--core/delete", "bb--core/parentNotifications"]);

export function botMenuEntries(entries: readonly PluginThreadActionEntry[]): PluginThreadActionEntry[] {
  return entries.filter(entry => !HIDDEN.has(entry.key) && entry.group !== "lifecycle" && entry.action.variant !== "destructive");
}

export function BotMenu({ thread, botName, sheet = false, onShowThreads, onClose }: {
  thread: PluginThreadActionTarget;
  botName: string;
  sheet?: boolean;
  onShowThreads: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dismiss = useCallback(() => setOpen(false), []);
  const close = () => { dismiss(); trigger.current?.focus(); };
  return <div className="bot-menu" ref={root}>
    <button ref={trigger} type="button" className="dispatch-more" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? listId : undefined}
      onClick={() => setOpen(value => !value)}>
      <Icon name="MoreHorizontal" aria-hidden="true" />More
    </button>
    {open && <BotMenuList thread={thread} botName={botName} sheet={sheet} listId={listId} root={root} trigger={trigger}
      close={close} dismiss={dismiss} showThreads={() => { setOpen(false); onShowThreads(); onClose(); }} />}
  </div>;
}

function BotMenuList({ thread, botName, sheet, listId, root, trigger, close, dismiss, showThreads }: {
  thread: PluginThreadActionTarget; botName: string; sheet: boolean; listId: string;
  root: RefObject<HTMLDivElement | null>; trigger: RefObject<HTMLButtonElement | null>;
  close: () => void; dismiss: () => void; showThreads: () => void;
}) {
  const [choicesFor, setChoicesFor] = useState<string | null>(null);
  const entries = botMenuEntries(useThreadActions(thread));
  const list = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  useLayoutEffect(() => {
    if (sheet) { setPlacement(null); return; }
    const box = trigger.current?.getBoundingClientRect();
    if (box && list.current) setPlacement(menuPlacement({ top: box.top, bottom: box.bottom, viewport: window.innerHeight, height: list.current.scrollHeight }));
  }, [sheet, entries.length, choicesFor, trigger]);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>("[role=menuitem], [role=menuitemradio]")?.focus();
    const onDown = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) dismiss(); };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [root, dismiss]);
  const items = (): HTMLElement[] => Array.from(root.current?.querySelectorAll<HTMLElement>("[role=menuitem], [role=menuitemradio]") ?? []);
  const move = (step: number) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    list[(at + step + list.length) % list.length]?.focus();
  };
  let group = "";
  return <>
    {sheet ? <div className="bot-menu-scrim" aria-hidden="true" onClick={close} /> : null}
    <div id={listId} ref={list} className="bot-menu-list" role="menu" aria-label={`More for ${botName}`} data-sheet={sheet || undefined} data-up={placement?.up || undefined} style={placement ? { maxHeight: placement.maxHeight } : undefined}
      onKeyDown={event => {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
        if (event.key === "ArrowDown") { event.preventDefault(); move(1); }
        if (event.key === "ArrowUp") { event.preventDefault(); move(-1); }
        if (event.key === "Tab") dismiss();
      }}>
      {sheet ? <p className="bot-menu-title" aria-hidden="true">{botName}</p> : null}
      {entries.map(entry => {
        const separator = group !== "" && entry.group !== group;
        group = entry.group;
        const { action } = entry;
        const expanded = choicesFor === entry.key;
        return <div key={entry.key} role="none">
          {separator ? <div className="bot-menu-separator" role="separator" /> : null}
          <button type="button" role="menuitem" className="bot-menu-item" disabled={action.disabled} aria-expanded={action.choices ? expanded : undefined}
            onClick={() => {
              if (action.choices) { setChoicesFor(expanded ? null : entry.key); return; }
              close();
              void action.run();
            }}>
            <HostIcon name={action.icon} aria-hidden="true" className="bot-menu-icon" />
            <span className="bot-menu-label">{action.label}{action.detail ? <small>{action.detail}</small> : null}</span>
            {action.choices ? <Icon name="ChevronRight" aria-hidden="true" className="bot-menu-chevron" data-open={expanded || undefined} /> : null}
          </button>
          {action.choices && expanded ? <div role="group" aria-label={action.choices.heading ?? action.label} className="bot-menu-choices">
            {action.choices.items.map(choice => <button key={choice.id} type="button" role="menuitemradio" aria-checked={!!choice.selected} disabled={choice.disabled} className="bot-menu-item bot-menu-choice"
              onClick={() => { close(); void action.run(choice.id); }}>
              <span className="bot-menu-check bot-menu-icon" aria-hidden="true">{choice.selected ? <Icon name="Check" /> : null}</span>
              <span className="bot-menu-label">{choice.label}</span>
            </button>)}
            {action.choices.hint ? <p className="bot-menu-hint">{action.choices.hint}</p> : null}
          </div> : null}
        </div>;
      })}
      {entries.length ? <div className="bot-menu-separator" role="separator" /> : null}
      <button type="button" role="menuitem" className="bot-menu-item" onClick={showThreads}>
        <Icon name="ListView" aria-hidden="true" className="bot-menu-icon" />
        <span className="bot-menu-label">Show all threads<small>Lists threads in the sidebar</small></span>
      </button>
    </div>
  </>;
}
