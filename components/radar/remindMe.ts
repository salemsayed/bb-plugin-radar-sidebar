import type { PluginMessageActionRegistration } from "@get-bb/plugin-sdk/app";
import { reminderText } from "@/lib/needs";

export const REMIND_TAB = { id: "remind-when", context: { kind: "thread" as const }, availability: "action" as const };

export const remindMeAction: PluginMessageActionRegistration = {
  id: "remind-me", title: "Remind me", icon: "Bell",
  run: context => {
    const { threadId, message, selectedText } = context;
    const text = selectedText?.trim() ? selectedText.trim().replace(/\s+/g, " ").slice(0, 120) : reminderText(message.text);
    if (!context.panel.openTab({ tab: REMIND_TAB, title: "Remind me", params: { threadId, messageId: message.id, text } })) {
      throw new Error("Open the message in its thread to set a reminder.");
    }
  },
};
