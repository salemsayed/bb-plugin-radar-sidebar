import { direction } from "./words";

export const TITLE_BREAK = " · ";

export interface TwoWayTitle { head: string; rest: string; flow: "rtl" | "ltr" }

export function twoWay(title: string): TwoWayTitle | null {
  const at = title.indexOf(TITLE_BREAK);
  if (at <= 0 || at + TITLE_BREAK.length >= title.length) return null;
  const head = title.slice(0, at);
  const rest = title.slice(at + TITLE_BREAK.length);
  const flow = direction(rest);
  return direction(head) === flow ? null : { head, rest, flow };
}
