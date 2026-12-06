import type { TaskUpdate } from "@/lib/botTasks";
import { markAllUpdatesSeen, markUpdateSeen } from "@/lib/updatesSeen";
import { ago } from "../elapsed";
import { Isolated } from "../Isolated";
import type { Navigate, Park } from "./AskCard";
import { Section } from "./Section";
import { GROUP_TITLE, UPDATE_KIND } from "./status";
import { StatusMark } from "./StatusMark";

export function updateTarget(update: Pick<TaskUpdate, "key">): "desk" | "thread" {
  return update.key.startsWith("desk:") ? "desk" : "thread";
}

function UpdateRow({ update, botKey, now, onJump, onPark }: { update: TaskUpdate; botKey: string; now: number; onJump: (update: TaskUpdate) => void; onPark: Park }) {
  const { mark, words } = UPDATE_KIND[update.kind];
  const title = update.title || words;
  const moves = update.moveCount > 1 ? `${update.moveCount} moves` : "";
  const age = ago(update.updatedAt, now);
  const tail = [moves, age].filter(Boolean).join(" · ");
  return <li className="panel-row panel-update" data-item={`update:${update.key}`} data-mark={mark} data-acts="update">
    <div className="panel-row-main panel-update-main">
      <StatusMark mark={mark} />
      <span className="panel-row-copy">
        <b className="panel-row-title" dir="auto"><span className="panel-row-fit panel-row-plain"><Isolated text={title} /></span></b>
        <span className="panel-update-line">
          <span className="panel-row-words">{words}</span>
          {update.summary ? <span className="panel-update-summary">{"\u00a0· "}<Isolated text={update.summary} /></span> : null}
          <span className="panel-update-tail">{`\u00a0· ${tail}`}</span>
        </span>
      </span>
    </div>
    <span className="panel-row-acts">
      <button type="button" className="radar-not-now panel-update-act" aria-label={`Jump to ${title}`} title="Open where this happened and mark it seen" onClick={() => onJump(update)}><span className="radar-not-now-pill">Jump</span></button>
      <button type="button" className="radar-not-now panel-update-act" aria-label={`Mark ${title} seen`} title="Hide this update" onClick={event => onPark(event.currentTarget, async () => { await markUpdateSeen(botKey, update); })}><span className="radar-not-now-pill">Seen</span></button>
    </span>
  </li>;
}

export function UpdatesSection({ botKey, updates, now, onNavigate, onOpenDesk, onPark }: { botKey: string; updates: readonly TaskUpdate[]; now: number; onNavigate: Navigate; onOpenDesk: Navigate; onPark: Park }) {
  if (!updates.length) return null;
  const jump = (update: TaskUpdate) => {
    void markUpdateSeen(botKey, update);
    (updateTarget(update) === "desk" ? onOpenDesk : onNavigate)(update.threadId, update.messageSeq);
  };
  const markAll = <button type="button" className="panel-mark-all" aria-label={`Mark all ${updates.length} updates seen`} onClick={event => onPark(event.currentTarget, async () => { await markAllUpdatesSeen(botKey, updates); })}>Mark all seen</button>;
  return <Section group="updates" title={GROUP_TITLE.updates} aside={markAll}>
    <ul className="panel-rows">{updates.map(update => <UpdateRow key={update.key} update={update} botKey={botKey} now={now} onJump={jump} onPark={onPark} />)}</ul>
  </Section>;
}
