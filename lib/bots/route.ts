export function openRoute(href: string): void {
  if (location.pathname === href) return;
  history.pushState(history.state, "", href);
  window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
}

export function plainClick(event: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
