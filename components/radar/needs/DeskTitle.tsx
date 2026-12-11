import { TITLE_BREAK, twoWay } from "@/lib/bots/deskTitle";

export function DeskTitle({ title }: { title: string }) {
  const parts = twoWay(title);
  if (parts === null) return <bdi dir="auto" className="rw-desk-title">{title}</bdi>;
  return <bdi dir={parts.flow} className="rw-desk-title">
    <bdi dir="auto">{parts.head}</bdi>{TITLE_BREAK}<bdi dir="auto">{parts.rest}</bdi>
  </bdi>;
}
