export interface DismissClick {
  pointerType?: string;
  detail: number;
}

const TOUCHLIKE = new Set(["touch", "pen"]);

export function dismissRefocuses(click: DismissClick, pressedWith: string | null, coarse: boolean): boolean {
  if (click.detail === 0) return true;
  if (pressedWith !== null) return !TOUCHLIKE.has(pressedWith);
  if (click.pointerType && TOUCHLIKE.has(click.pointerType)) return false;
  if (click.pointerType === "mouse") return true;
  return !coarse;
}

export interface DismissIntent {
  press: (pointerType: string) => void;
  cancel: () => void;
  refocuses: (click: DismissClick, coarse: boolean) => boolean;
}

export function dismissIntent(): DismissIntent {
  let pressedWith: string | null = null;
  return {
    press: pointerType => { pressedWith = pointerType; },
    cancel: () => { pressedWith = null; },
    refocuses: (click, coarse) => {
      const answer = dismissRefocuses(click, pressedWith, coarse);
      pressedWith = null;
      return answer;
    },
  };
}
