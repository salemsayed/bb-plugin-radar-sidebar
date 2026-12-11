import assert from "node:assert/strict";
import { test } from "node:test";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { RosterBot } from "../lib/bots/roster";
import { botDeskProjectId } from "../components/radar/botScope";

const bot = { deskThreadIds: ["thr_desk_1", "thr_desk_2"] } as RosterBot;
const thread = (id: string, projectId: string) => ({ id, projectId }) as PluginSidebarThread;

test("the desks under a bot name the one project they share", () => {
  assert.equal(botDeskProjectId(bot, [thread("thr_desk_1", "proj_desks"), thread("thr_worker", "proj_home"), thread("thr_desk_2", "proj_desks")]), "proj_desks");
});

test("workers alone, or desks spread over two projects, name no desks project", () => {
  assert.equal(botDeskProjectId(bot, [thread("thr_worker", "proj_home")]), null);
  assert.equal(botDeskProjectId(bot, [thread("thr_desk_1", "proj_desks"), thread("thr_desk_2", "proj_other")]), null);
});
