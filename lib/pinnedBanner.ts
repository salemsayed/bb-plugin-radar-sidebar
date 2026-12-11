export const PINNED_FOCUS_EVENT = "orchestrator-mode:needs-focus";

export function pinnedHolds(threadId: string, questionId: string | undefined, root: ParentNode = document): boolean {
  if (!questionId) return false;
  const banner = Array.from(root.querySelectorAll<HTMLElement>("[data-needs-pinned]")).find(node => node.dataset.needsPinned === threadId);
  return !!banner && (banner.dataset.questionIds ?? "").split(" ").includes(questionId);
}

export function focusPinned(threadId: string, questionId: string, target: EventTarget = window): void {
  target.dispatchEvent(new CustomEvent(PINNED_FOCUS_EVENT, { detail: { threadId, questionId } }));
}
