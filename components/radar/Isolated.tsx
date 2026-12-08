import { Fragment } from "react";
import { rtlParts } from "./rtlRuns";

const SHORT_RUN = 28;

export function Isolated({ text }: { text: string }) {
  const parts = rtlParts(text);
  if (!parts) return <>{text}</>;
  return <>{parts.map((part, i) => typeof part === "string" ? <Fragment key={i}>{part}</Fragment> : <bdi key={i} dir="rtl" className={part.rtl.length <= SHORT_RUN ? "radar-rtl-run" : undefined}>{part.rtl}</bdi>)}</>;
}
