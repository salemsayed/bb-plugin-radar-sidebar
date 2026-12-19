import type { TabCounts } from "@/lib/bots/shapes";

function labels({ salem, person, bot }: TabCounts) {
  return [`${salem} yours`, `${person} ${person === 1 ? "person" : "people"}`, `${bot} ${bot === 1 ? "bot" : "bots"}`];
}

export function tabSummary(counts: TabCounts) {
  return labels(counts).join(" · ");
}

export function TabCountLine({ counts, compact }: { counts: TabCounts; compact?: boolean }) {
  const [mine, people, bots] = compact ? [counts.salem, counts.person, counts.bot] : labels(counts);
  return <span className="radar-tab-counts" title={tabSummary(counts)} aria-hidden="true">
    <span data-mine={counts.salem > 0 || undefined}>{mine}</span>
    <span>{people}</span>
    <span>{bots}</span>
  </span>;
}
