import { Suspense, lazy, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { answerRpc, currentWorld } from "./world";

interface Schema<T> { parse(value: unknown): T }
interface RpcCall<T> { pluginId: string; method: string; input: unknown; outputSchema?: Schema<T> }

const OWN_PLUGIN = "radar-sidebar";

const sdk = {
  plugins: {
    async callRpc<T>({ pluginId, method, input, outputSchema }: RpcCall<T>): Promise<T> {
      JSON.stringify(input, (field, value) => {
        if (value === undefined || typeof value === "number" && !Number.isFinite(value)) {
          throw new Error(`${pluginId}.${method} cannot send a non-JSON value in ${field}`);
        }
        return value;
      });
      await new Promise(resolve => setTimeout(resolve, 20));
      if (new URLSearchParams(location.search).has("legacy") && method.startsWith("sidebar")) throw new Error("Plugin has no RPC method " + method);
      if (pluginId === "bots" && method === "sidebar") {
        const mode = new URLSearchParams(location.search).get("botsRead");
        if (mode === "hold") await new Promise<void>(resolve => {
          document.documentElement.dataset.botsHeld = "true";
          window.addEventListener("releaseBots", () => resolve(), { once: true });
        });
        if (mode === "error") throw new Error("Temporary unavailable");
      }
      if (pluginId === "desks" && (method === "queue" || method === "sidebar")) {
        const mode = new URLSearchParams(location.search).get("deskRead");
        if (mode === "hold") await new Promise<void>(resolve => window.addEventListener("releaseDesk", () => resolve(), { once: true }));
        if (mode === "error") throw new Error("Temporary unavailable");
      }
      const fault = (window as Window & { harnessFault?: string }).harnessFault;
      if (fault === pluginId + "." + method) throw new Error("Temporary unavailable");
      const answer = answerRpc(pluginId, method, input);
      return outputSchema ? outputSchema.parse(answer) : answer as T;
    },
  },
  projects: { attachments: {
    async read({ path }: { path: string }) {
      if (path !== "amber.png" && path !== "blue.png") throw Error();
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 240;
      const ctx = canvas.getContext("2d")!;
      const gradient = ctx.createRadialGradient(240, 165, 12, 240, 165, 185);
      gradient.addColorStop(0, path === "amber.png" ? "#ffd391" : "#b4e2ff");
      gradient.addColorStop(1, "#313139");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 480, 240);
      ctx.fillStyle = "#242029";
      ctx.fillRect(238, 0, 4, 82);
      ctx.beginPath();
      ctx.arc(240, 136, 75, Math.PI, 2 * Math.PI);
      ctx.fill();
      return { bytes: Uint8Array.from(atob(canvas.toDataURL().split(",")[1]!), c => c.charCodeAt(0)), mimeType: "image/png" };
    },
  } },
  threads: {
    async get() { return { projectId: "fixture" }; },
    async list() {
      return [];
    },
    async defaultExecutionOptions() { return null; },
  },
};

const rpc = {
  async call(method: string, input: unknown): Promise<unknown> {
    return answerRpc(OWN_PLUGIN, method, input);
  },
};

const navigate = {
  toThread(threadId: string, options?: { messageSeq?: number }) { announce(`open ${threadId}` + (options?.messageSeq ? " at message " + options.messageSeq : "")); },
  openUrl(url: string) { announce(`open ${url}`); },
};

function announce(text: string): void {
  window.dispatchEvent(new CustomEvent("harness:action", { detail: text }));
}

const sidebar = { experimental_archived: null, status: "ready" as const, sections: [] };

export function useSdk() { return sdk; }
export function useRpc() { return rpc; }
export function useBbNavigate() { return navigate; }
export function useBbContext() { return { threadId: null, projectId: null }; }
export function useComposers() { return []; }
function settingsFromQuery(): { values?: Record<string, unknown> } {
  const raw = new URLSearchParams(location.search).get("settings");
  return raw ? { values: JSON.parse(raw) } : {};
}
const settings = settingsFromQuery();
export function useSettings() { return settings; }
export function useSidebarSplitLayout() { return { isSplit: false }; }
export function experimental_useRpcQuery() { return { data: undefined, status: "pending" as const }; }
export function experimental_useRpcKeyedQuery() { return { data: undefined, status: "pending" as const }; }
export function experimental_useSidebarThreads() {
  const world = currentWorld();
  return { ...sidebar, threads: world.sidebarThreads, projects: world.projects };
}
export function experimental_useProviders() { return { providers: [] }; }
export function experimental_useSidebarThreadSplit() { return { splitProps: {}, layout: null }; }
export function useSidebarThreadDraft() { return { hasUnsubmittedDraft: false }; }
export function useSidebarThreadRowStatus() { return null; }
export function useSidebarThreadShortcut() { return null; }
export function ThreadTitle({ threadId }: { threadId: string }) {
  return <span>{currentWorld().sidebarThreads.find(thread => thread.id === threadId)?.displayTitle ?? ""}</span>;
}
export function experimental_useThreadActions() { return currentWorld().threadActions; }
export function experimental_Icon({ name, className }: { name: string; className?: string }) {
  return <span className={className} data-icon-root="" data-harness-icon={name} aria-hidden="true" />;
}
export function experimental_ProviderIcon() { return null; }
export function experimental_ThreadActionsMenu() { return null; }
export function experimental_ThreadActionsContextMenu({ children }: { children?: ReactNode }) { return <>{children}</>; }
export const experimental_THREAD_ACTION_GROUPS = { navigation: "navigation", organize: "organize", lifecycle: "lifecycle", open: "open" };
export function definePluginApp<T>(setup: T): T { return setup; }
export function experimental_lazy<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const Lazy = lazy(load);
  return (props: ComponentProps<T>) => <Suspense fallback={null}><Lazy {...props} /></Suspense>;
}
