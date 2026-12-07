import type { ReactNode } from "react";
import type { Group } from "./status";

export function Section({ group, title, aside, children }: { group: Group | "yours" | "topics"; title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="panel-section" data-group={group} aria-label={title}>
    <header className="panel-section-head"><h3>{title}</h3>{aside !== undefined ? <span>{aside}</span> : null}</header>
    {children}
  </section>;
}
