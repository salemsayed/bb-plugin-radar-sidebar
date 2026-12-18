import { useMemo, useRef } from "react";
import { crewBody, crewCrop, crewPaper, crewPupils, crewShape, type CrewDetail, type CrewLook } from "./crew/art";
import { characterRest, characterStill, hasCharacter, type CharacterPose } from "./crew/characters";
import { useCrewMotion } from "./crew/motion";
import type { BotState } from "./bots";
import type { WaitGroup } from "@/lib/bots/waits";

const GLYPH_BELOW_PX = 22;

function lookFor(state: BotState | undefined): CrewLook {
  if (state === "failed") return "stuck";
  if (state === "working" || state === "rollover") return "working";
  if (state === "needs-you" || state === "decision") return "asking";
  if (state === "unavailable") return "asleep";
  return "idle";
}

export function characterFor(state: BotState | undefined): CharacterPose {
  return state === "unavailable" ? "offline" : lookFor(state) as CharacterPose;
}

export function waitPose(rows: WaitGroup["rows"]): CharacterPose {
  if (rows.some(row => row.kind === "item" && row.item.kind !== "alert")) return "asking";
  return rows.some(row => row.kind === "desk") ? "desk" : "idle";
}

export function BotFace({ botKey, state, pose: given, size = 24 }: { botKey: string; name: string; state?: BotState; pose?: CharacterPose; size?: number | string }) {
  if (hasCharacter(botKey)) return <CharacterFace botKey={botKey} pose={given ?? characterFor(state)} size={size} />;
  const shape = crewShape(botKey);
  const look = lookFor(state);
  const detail: CrewDetail = typeof size === "number" && size < GLYPH_BELOW_PX ? "glyph" : "face";
  const paper = crewPaper(botKey, look === "asleep");
  return (
    <svg className="bot-mascot" data-mascot={shape} data-look={look} width={size} height={size} viewBox={crewCrop(shape)} aria-hidden="true" focusable="false">
      {crewBody(shape, look, detail, paper)}
      {crewPupils(shape, look, detail)}
    </svg>
  );
}

function CharacterFace({ botKey, pose, size }: { botKey: string; pose: CharacterPose; size: number | string }) {
  const root = useRef<HTMLSpanElement>(null);
  const rest = useMemo(() => characterRest(botKey, pose), [botKey, pose]);
  useCrewMotion(root, { loop: null, rest });
  return (
    <span ref={root} className="bot-mascot bot-character" data-mascot={botKey} data-look={pose} aria-hidden="true" style={{ width: size, height: size }}>
      <img className="crew-still" src={characterStill(botKey, pose)} alt="" draggable={false} decoding="async" />
      <span className="crew-sprite" />
    </span>
  );
}
