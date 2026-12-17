import { crewBody, crewCrop, crewPaper, crewPupils, crewShape, type CrewDetail, type CrewLook } from "./crew/art";
import { characterStill, hasCharacter, type CharacterPose } from "./crew/characters";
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
  if (hasCharacter(botKey)) {
    const pose = given ?? characterFor(state);
    return <img className="bot-mascot bot-character" data-mascot={botKey} data-look={pose} src={characterStill(botKey, pose)} alt="" aria-hidden="true"
      draggable={false} decoding="async" style={{ width: size, height: size }} />;
  }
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
