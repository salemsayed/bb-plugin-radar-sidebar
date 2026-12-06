export interface DismissClick {
  pointerType?: string;
  detail: number;
}

export function dismissRefocuses(click: DismissClick, coarse: boolean): boolean {
  if (click.pointerType === "touch" || click.pointerType === "pen") return false;
  if (click.pointerType === "mouse") return true;
  if (click.detail === 0) return true;
  return !coarse;
}
