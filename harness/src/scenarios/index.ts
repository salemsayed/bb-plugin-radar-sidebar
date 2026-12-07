import { asks } from "./asks";
import { crew } from "./crew";
import { crowded } from "./crowded";
import { desks } from "./desks";
import { live } from "./live";
import { quiet } from "./quiet";
import { text } from "./text";
import type { Scenario } from "./types";
import { updates } from "./updates";
import { work } from "./work";

export const SCENARIOS: Scenario[] = [...quiet, ...asks, ...work, ...desks, ...crowded, ...text, ...crew, ...updates, ...live];
export type { Scenario };
