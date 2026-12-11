import { Fragment } from "react";
import type { Tally } from "./panelModel";
import { GROUP_TITLE, type Group } from "./status";

export function PanelTally({ tally, onJump }: { tally: readonly Tally[]; onJump: (group: Group) => void }) {
  const lead = tally.some(part => part.group === "needs") ? null : <span className="panel-tally-lead">Nothing needs you. </span>;
  return <p className="panel-tally">{lead}{tally.map((part, i) => <Fragment key={part.group}>
    <button type="button" className="panel-tally-part" data-group={part.group} title={`Jump to ${GROUP_TITLE[part.group]}`} onClick={() => onJump(part.group)}><b>{part.count}</b> {part.label}</button>{i < tally.length - 1 ? ", " : ""}
  </Fragment>)}</p>;
}
