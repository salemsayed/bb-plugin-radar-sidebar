import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { ASLEEP_AFTER_MS, DONE_FOR_MS, facePose } from "../components/radar/board";
import type { RowLook } from "../components/radar/botLook";
import { BotFace, characterFor, waitPose } from "../components/radar/BotFace";
import { stageCharacter, type StagePose } from "../components/radar/StageFace";
import { CHARACTER_FILES } from "../components/radar/crew/characterFiles";
import { CHARACTER_CLIPS, characterClip, characterFile, characterRest, characterStill, hasCharacter, type CharacterPose } from "../components/radar/crew/characters";
import { spriteFrames } from "../components/radar/crew/motion";

const now = 100 * 24 * 60 * 60 * 1000;
const calm: RowLook = { pose: "idle", line: "Idle, nothing waiting", extra: "", tone: "quiet", kind: "calm", badge: null, time: "", helpers: 0 };
type Chat = PluginSidebarThread;
const activity = { workflows: 0, backgroundAgents: 0, backgroundCommands: 0, planMode: 0 };
const chat = (over: Partial<Chat> = {}): Chat => ({ status: "idle", queuedWork: "none", hasPendingInteraction: false, latestAttentionAt: now - 60_000, activity, ...over } as Chat);
const face = (look: Partial<RowLook> = {}, over: { chat?: Chat; finishedAgo?: number; desksOnly?: boolean } = {}) => facePose({
  look: { ...calm, ...look },
  chat: over.chat ?? chat(),
  previous: over.finishedAgo === undefined ? [] : [{ status: "idle", queuedWork: "none", updatedAt: now - over.finishedAgo } as PluginSidebarThread],
  desksOnly: over.desksOnly ?? false,
  now,
});

test("the Radar face follows the BB Bots state table", () => {
  assert.equal(face(), "idle");
  assert.equal(face({ pose: "working", kind: "live" }), "working");
  assert.equal(face({ helpers: 2 }), "working");
  assert.equal(face({ pose: "asking", kind: "ask" }), "asking");
  assert.equal(face({ pose: "asking", kind: "ask", helpers: 1 }), "asking");
  assert.equal(face({ pose: "asking", kind: "ask" }, { desksOnly: true }), "desk");
  assert.equal(face({ pose: "asking", kind: "ask", helpers: 1 }, { desksOnly: true }), "working");
  assert.equal(face({}, { chat: chat({ status: "error" }) }), "blocked");
  assert.equal(face({ pose: "asking", kind: "ask" }, { chat: chat({ queuedWork: "failed" }) }), "blocked");
  assert.equal(face({ pose: "waiting" }), "waiting");
  assert.equal(face({}, { chat: chat({ queuedWork: "waiting" }) }), "waiting");
  assert.equal(face({ pose: "done" }), "done");
  assert.equal(face({}, { finishedAgo: 0 }), "done");
  assert.equal(face({}, { finishedAgo: DONE_FOR_MS - 1 }), "done");
  assert.equal(face({}, { finishedAgo: DONE_FOR_MS }), "idle");
  assert.equal(face({}, { chat: chat({ latestAttentionAt: now - ASLEEP_AFTER_MS - 1 }) }), "asleep");
  assert.equal(face({}, { chat: chat({ latestAttentionAt: now - ASLEEP_AFTER_MS + 1 }) }), "idle");
  assert.equal(face({ pose: "asking", kind: "ask" }, { desksOnly: true, chat: chat({ latestAttentionAt: 1 }) }), "desk");
});

test("every stage pose and rail state has a character pose with art", () => {
  const stage: Record<StagePose, CharacterPose> = { idle: "idle", working: "working", asking: "asking", desk: "desk", unread: "idle", waiting: "waiting", checking: "working", blocked: "stuck", offline: "offline", asleep: "asleep", done: "done" };
  for (const [pose, character] of Object.entries(stage)) assert.equal(stageCharacter(pose as StagePose), character, pose);
  assert.equal(characterFor(undefined), "idle");
  assert.equal(characterFor("failed"), "stuck");
  assert.equal(characterFor("working"), "working");
  assert.equal(characterFor("rollover"), "working");
  assert.equal(characterFor("needs-you"), "asking");
  assert.equal(characterFor("decision"), "asking");
  assert.equal(characterFor("unavailable"), "offline");
  for (const state of ["updates", "unread", "idle"] as const) assert.equal(characterFor(state), "idle");
});

test("character files match the copied art and only those paths are served", () => {
  const dir = "assets/characters";
  assert.deepEqual(Object.keys(CHARACTER_FILES).sort(), readdirSync(dir).sort());
  for (const [bot, files] of Object.entries(CHARACTER_FILES)) {
    assert.ok(hasCharacter(bot));
    for (const pose of Object.keys(CHARACTER_CLIPS) as CharacterPose[]) {
      assert.ok(files[`${pose}-still`], `${bot} ${pose} still`);
      assert.ok(characterStill(bot, pose).includes(`h=${files[`${pose}-still`]}`));
      if (pose === "offline") assert.equal(characterClip(bot, pose), null);
      else assert.equal(characterClip(bot, pose)?.rows, Math.ceil(CHARACTER_CLIPS[pose].frames / CHARACTER_CLIPS[pose].cols));
    }
    for (const name of Object.keys(files)) {
      assert.deepEqual(characterFile(`${bot}/${name}.webp`), { bot, name });
      assert.equal(readFileSync(join(dir, bot, `${name}.webp`)).toString("ascii", 8, 12), "WEBP");
    }
  }
  assert.equal(hasCharacter("atlas"), false);
  for (const path of ["../server.ts", "lab/../../server.ts", "lab/idle.png", "lab/idle", "atlas/idle.webp", "lab/offline.webp", "/lab/idle.webp", "lab/idle.webp?x", ""])
    assert.equal(characterFile(path), null, path);
});

test("sprite frames hold each cell and wrap to the first", () => {
  const clip = { sheet: "s", frames: 24, cols: 6, rows: 4, fps: 15 };
  const frames = spriteFrames(clip, 1600);
  assert.equal(frames.length, 25);
  assert.deepEqual(frames[0], { backgroundPosition: "0% 0%", offset: 0, easing: "step-end" });
  assert.equal(frames[5]!.backgroundPosition, "100% 0%");
  assert.equal(frames[6]!.backgroundPosition, "0% 33.33333333333333%");
  assert.equal(frames[23]!.backgroundPosition, "100% 100%");
  assert.deepEqual(frames[24], { backgroundPosition: "0% 0%", offset: 1 });
});

test("only idle and asleep faces rest with their own clip; working loops, the rest play on change", () => {
  for (const bot of Object.keys(CHARACTER_FILES)) {
    for (const pose of ["idle", "asleep"] as const) {
      const rest = characterRest(bot, pose);
      assert.ok(rest?.sheet.includes(encodeURIComponent(`${bot}/${pose}.webp`)), `${bot} ${pose}`);
      assert.equal(rest?.every, undefined, "a rest plays once at its own speed");
    }
    for (const pose of ["working", "asking", "desk", "done", "stuck", "waiting", "offline"] as const) assert.equal(characterRest(bot, pose), null, `${bot} ${pose}`);
  }
  assert.equal(characterRest("atlas", "idle"), null);
});

test("every bot with art draws its character still at every size, unknown bots keep the vector face", () => {
  const draw = (botKey: string, size: number | string, extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(BotFace, { botKey, name: botKey, size, ...extra }));
  for (const bot of Object.keys(CHARACTER_FILES)) {
    for (const size of [12, 16, 20, 21, 22, 24, 40, "100%"]) {
      const html = draw(bot, size);
      assert.match(html, /<span class="bot-mascot bot-character"[^>]*><img class="crew-still"[^>]*\/><span class="crew-sprite"><\/span><\/span>$/, `${bot} at ${size}`);
      assert.doesNotMatch(html, /<svg/, `${bot} at ${size}`);
      assert.ok(html.includes(`f=${encodeURIComponent(`${bot}/idle-still.webp`)}`), `${bot} at ${size}`);
    }
    assert.ok(draw(bot, 20, { pose: "asking" }).includes(encodeURIComponent(`${bot}/asking-still.webp`)));
    assert.ok(draw(bot, 16, { state: "failed" }).includes(encodeURIComponent(`${bot}/stuck-still.webp`)));
  }
  assert.match(draw("atlas", 16), /^<svg /);
  assert.match(draw("atlas", 40), /^<svg /);
});

test("a Needs-you group face asks for questions, sits at its desk for desk-only rows", () => {
  const bot = { key: "accounts" } as never;
  const item = (kind: "question" | "alert") => ({ kind: "item", id: kind, bot, item: { kind }, hold: null }) as never;
  const desk = { kind: "desk", id: "d", bot, desk: {} } as never;
  assert.equal(waitPose([item("question")]), "asking");
  assert.equal(waitPose([desk, item("question")]), "asking");
  assert.equal(waitPose([desk, item("alert")]), "desk");
  assert.equal(waitPose([item("alert")]), "idle");
});
