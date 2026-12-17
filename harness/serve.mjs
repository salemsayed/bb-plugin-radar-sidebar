import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dist } from "./build.mjs";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".map": "application/json", ".webp": "image/webp" };
const CHARACTERS = fileURLToPath(new URL("../assets/characters/", import.meta.url));
const CHARACTER_ROUTE = "/api/v1/plugins/radar-sidebar/http/characters";
const CHARACTER_FILE = /^[a-z][a-z0-9-]{0,31}\/[a-z]+(-still)?\.webp$/;

export function serve() {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://harness");
    const path = url.pathname;
    const character = path === CHARACTER_ROUTE ? url.searchParams.get("f") ?? "" : null;
    const file = character !== null ? (CHARACTER_FILE.test(character) ? join(CHARACTERS, character) : "") : join(dist, path === "/" ? "index.html" : path);
    try {
      const body = await readFile(file);
      response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  return new Promise(done => server.listen(0, "127.0.0.1", () => done(server)));
}
