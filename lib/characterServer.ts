import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { characterFile } from "../components/radar/crew/characters";

const ROOT = fileURLToPath(new URL("../assets/characters/", import.meta.url));

export function registerCharacters(bb: BbPluginApi): void {
  bb.http.route("GET", "/characters", async c => {
    const file = characterFile(c.req.query("f") ?? "");
    if (!file) return c.text("Not found", 404);
    const body = await readFile(`${ROOT}${file.bot}/${file.name}.webp`).catch(() => null);
    if (!body) return c.text("Not found", 404);
    c.header("Content-Type", "image/webp");
    c.header("Cache-Control", c.req.query("h") ? "private, max-age=31536000, immutable" : "private, no-cache");
    c.header("X-Content-Type-Options", "nosniff");
    return c.body(body);
  }, { auth: "local" });
}
