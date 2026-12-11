import "./lib/scrollBoot";
// bb-plugin-radar-sidebar — a thread list you can read at a glance, for BB.
//
// Replaces the sidebar thread list (activity-grouped threads, nested families,
// loud attention states). BB owns app navigation; bot shortcuts live in the list.
import { ThreadPresence } from "./lib/ThreadPresence";
import { definePluginApp, experimental_lazy } from "@get-bb/plugin-sdk/app";
import { dropOldBotCaches, migrateLegacyPreferences } from "./components/storage";
import { RadarThreadList } from "./components/radar/RadarThreadList";
import { botWorkAction } from "./components/radar/BotWorkHeaderAction";
import { BOT_TAB, useIsBotThread } from "./components/radar/botTab";
import "./app.css";

const BotPanelTab = experimental_lazy(() =>
  import("./components/radar/BotPanelTab").then((module) => ({ default: module.BotPanelTab })),
);

// Runs before any slot renders, so preferences read below the rename are
// already carried forward from the `codex-sidebar:` era.
migrateLegacyPreferences();
dropOldBotCaches();

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({ id: "thread-presence", component: ThreadPresence });
  app.slots.experimental_threadAction(botWorkAction);
  app.slots.experimental_tab({ ...BOT_TAB, title: "Bot", icon: "Bot", layout: "flush", useVisible: useIsBotThread, component: BotPanelTab });
  app.slots.experimental_threadList({
    id: "radar",
    title: "Radar",
    description:
      "Activity-grouped threads, nested families, and loud attention states.",
    component: RadarThreadList,
  });

});
