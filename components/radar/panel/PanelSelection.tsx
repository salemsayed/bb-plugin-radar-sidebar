import { createContext, useContext, useState, type Dispatch, type ReactNode } from "react";
import type { PanelAnchor } from "./BotWorkPanel";
import type { Group } from "./status";

export interface PanelSelection {
  key: string;
  anchor: PanelAnchor;
  focusNeeds: boolean;
  focusGroup?: Group | null;
  fromItem: string | null;
  keyboard: boolean;
  opener: HTMLElement | null;
  scope?: string;
}

export const SelectedPanel = createContext<PanelSelection | null>(null);
const SetSelection = createContext<Dispatch<PanelSelection | null> | null>(null);

export function PanelSelectionProvider({ children }: { children: ReactNode }) {
  const [selected, select] = useState<PanelSelection | null>(null);
  return <SetSelection.Provider value={select}><SelectedPanel.Provider value={selected}>{children}</SelectedPanel.Provider></SetSelection.Provider>;
}

export function useSelectPanel() {
  const select = useContext(SetSelection);
  if (!select) throw new Error("Panel selection requires a panel provider");
  return select;
}
