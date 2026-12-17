// Copies the BB Bots character art into assets/characters and writes components/radar/crew/characterFiles.ts.
// node tools/characters.mjs [mobile repo] (default ../../mobile, the BB Bots checkout next to plugins/)
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const mobile = resolve(process.argv[2] ?? join(root, "../../mobile"));
const from = join(mobile, "assets/characters");
const to = join(root, "assets/characters");
rmSync(to, { recursive: true, force: true });
const files = {};
for (const bot of readdirSync(from, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
  mkdirSync(join(to, bot), { recursive: true });
  files[bot] = {};
  for (const name of readdirSync(join(from, bot)).filter(name => name.endsWith(".webp")).sort()) {
    copyFileSync(join(from, bot, name), join(to, bot, name));
    files[bot][name.replace(/\.webp$/, "")] = createHash("sha256").update(readFileSync(join(from, bot, name))).digest("hex").slice(0, 10);
  }
}
writeFileSync(join(root, "components/radar/crew/characterFiles.ts"), `export const CHARACTER_FILES: Readonly<Record<string, Readonly<Record<string, string>>>> = ${JSON.stringify(files, null, 2)};\n`);
console.log(Object.keys(files).join(" "));
