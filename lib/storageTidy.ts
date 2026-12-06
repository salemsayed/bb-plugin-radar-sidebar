import type { BbPluginApi } from "@get-bb/plugin-sdk";

type Database = ReturnType<BbPluginApi["storage"]["database"]>;

export const RETIRED_TABLES = [
  "crew_control",
  "crew_cursors",
  "crew_events",
  "crew_outbox",
  "crew_pilot_entries",
  "crew_pilot_state",
  "crew_requests",
  "crew_reviews",
  "crew_source_history",
  "crew_sources",
  "crew_work",
  "radar_answers",
  "radar_ask_places",
  "presence_display_points",
  "presence_view_confirmations",
] as const;

const TIDY_DELAY_MS = 15_000;
const RECLAIM_MIN_PAGES = 2048;
const RECLAIM_MIN_SHARE = 0.25;

export function tidyStorage(db: Database, steps: readonly (() => void)[]) {
  for (const step of steps) step();
  for (const table of RETIRED_TABLES) db.exec(`DROP TABLE IF EXISTS "${table}"`);
  const free = db.pragma("freelist_count", { simple: true }) as number;
  const pages = db.pragma("page_count", { simple: true }) as number;
  if (free < RECLAIM_MIN_PAGES || free < pages * RECLAIM_MIN_SHARE) return { reclaimed: 0 };
  db.exec("VACUUM");
  db.pragma("wal_checkpoint(TRUNCATE)");
  return { reclaimed: pages - (db.pragma("page_count", { simple: true }) as number) };
}

export function scheduleStorageTidy(bb: BbPluginApi, steps: readonly (() => void)[]) {
  const timer = setTimeout(() => {
    try {
      const { reclaimed } = tidyStorage(bb.storage.database(), steps);
      if (reclaimed) bb.log.info(`storage tidy reclaimed ${reclaimed} pages`);
    } catch (error) {
      bb.log.warn(`storage tidy failed: ${String(error)}`);
    }
  }, TIDY_DELAY_MS);
  timer.unref?.();
  bb.onDispose(() => clearTimeout(timer));
}
