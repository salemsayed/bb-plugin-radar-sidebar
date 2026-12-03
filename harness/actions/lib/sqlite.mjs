import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

export function readonlyUri(path) {
  const file = resolve(path);
  return `${pathToFileURL(file).href}?${existsSync(`${file}-shm`) ? "mode=ro&readonly_shm=1" : "mode=ro"}`;
}

export function openReadonly(path) {
  return new DatabaseSync(readonlyUri(path), { readOnly: true });
}
