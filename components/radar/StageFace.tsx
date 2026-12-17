import { useMemo, useRef, type CSSProperties } from "react";
import { CREW_BOX, crewBody, crewEyeLine, crewHands, crewHasPupils, crewPaper, crewPupils, crewShape, crewShoulder, crewTab, type CrewDetail, type CrewHands, type CrewLook, type CrewTab } from "./crew/art";
import { characterClip, characterStill, hasCharacter, IDLE_EVERY_MS, IDLE_MIN_PX, type CharacterPose } from "./crew/characters";
import { useCrewMotion } from "./crew/motion";

export type StagePose = "idle" | "working" | "asking" | "desk" | "unread" | "waiting" | "checking" | "blocked" | "offline" | "asleep" | "done";

interface PoseParts { look: CrewLook; tab?: CrewTab; hands?: CrewHands; laptop?: boolean; character: CharacterPose; characterTab?: CrewTab }

const POSES: Record<StagePose, PoseParts> = {
  idle: { look: "idle", character: "idle" },
  working: { look: "working", laptop: true, character: "working" },
  asking: { look: "asking", hands: "raised", tab: "question", character: "asking", characterTab: "question" },
  desk: { look: "asking", hands: "raised", tab: "letter", character: "desk", characterTab: "letter" },
  unread: { look: "idle", tab: "letter", character: "idle", characterTab: "letter" },
  waiting: { look: "waiting", tab: "clock", character: "waiting", characterTab: "clock" },
  checking: { look: "checking", tab: "lens", character: "working", characterTab: "lens" },
  blocked: { look: "stuck", tab: "alert", character: "stuck", characterTab: "alert" },
  offline: { look: "asleep", tab: "sleep", character: "offline" },
  asleep: { look: "asleep", tab: "sleep", character: "asleep" },
  done: { look: "done", hands: "cheer", tab: "confetti", character: "done" },
};

export function stageCharacter(pose: StagePose): CharacterPose {
  return POSES[pose].character;
}

const ROW_OWNED_TABS: ReadonlySet<CrewTab> = new Set(["question", "letter"]);
const FIGURE_FROM_PX = 40;
const CHARACTER_EYE = 0.64;
const VIEW_BOX = `0 0 ${CREW_BOX.width} ${CREW_BOX.height}`;

export function StageFace({ botKey, name, pose, size = 88, bare = false }: { botKey: string; name: string; pose: StagePose; size?: number; bare?: boolean }) {
  return hasCharacter(botKey)
    ? <CharacterStage botKey={botKey} name={name} pose={pose} size={size} bare={bare} />
    : <VectorStage botKey={botKey} name={name} pose={pose} size={size} bare={bare} />;
}

function CharacterStage({ botKey, pose, size, bare }: { botKey: string; name: string; pose: StagePose; size: number; bare: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const parts = POSES[pose];
  const character = parts.character;
  const tab = parts.characterTab && !(bare && ROW_OWNED_TABS.has(parts.characterTab)) ? parts.characterTab : undefined;
  const loop = character === "working" || (character === "idle" && size >= IDLE_MIN_PX) ? "sprite" : null;
  const sprite = useMemo(() => loop ? characterClip(botKey, character, character === "idle" ? IDLE_EVERY_MS : undefined) : null, [botKey, character, loop]);
  const enter = useMemo(() => character === "working" || character === "idle" ? null : characterClip(botKey, character), [botKey, character]);
  useCrewMotion(root, { loop, pose, sprite, enter });
  return (
    <span ref={root} className="stage-face crew crew-character" data-pose={pose} data-character={character} data-mascot={botKey} style={{ "--crew-size": `${size}px`, "--crew-eye": CHARACTER_EYE } as CSSProperties} aria-hidden="true">
      <img className="crew-still" src={characterStill(botKey, character)} alt="" draggable={false} decoding="async" />
      <span className="crew-sprite" />
      {tab ? <svg className="crew-tab" viewBox={VIEW_BOX} focusable="false">{crewTab(tab)}</svg> : null}
    </span>
  );
}

function VectorStage({ botKey, pose, size, bare }: { botKey: string; name: string; pose: StagePose; size: number; bare: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const shape = crewShape(botKey);
  const parts = POSES[pose];
  const detail: CrewDetail = size < FIGURE_FROM_PX ? "face" : "figure";
  const paper = crewPaper(botKey, parts.look === "asleep");
  const tab = bare && parts.tab && ROW_OWNED_TABS.has(parts.tab) ? undefined : parts.tab;
  useCrewMotion(root, { loop: pose === "working" ? "typing" : null, pose });
  return (
    <span ref={root} className="stage-face crew" data-pose={pose} data-mascot={shape} style={{ "--crew-size": `${size}px`, "--crew-eye": crewEyeLine(shape) } as CSSProperties} aria-hidden="true">
      <svg className="crew-body" viewBox={VIEW_BOX} focusable="false">
        {crewBody(shape, parts.look, detail, paper, { laptop: parts.laptop, tab })}
      </svg>
      {crewHasPupils(parts.look) ? <svg className="crew-pupils" viewBox={VIEW_BOX} focusable="false">{crewPupils(shape, parts.look, detail)}</svg> : null}
      {parts.hands ? <svg className="crew-hands" viewBox={VIEW_BOX} focusable="false" style={{ transformOrigin: crewShoulder(shape) }}>{crewHands(shape, parts.hands, paper)}</svg> : null}
    </span>
  );
}
