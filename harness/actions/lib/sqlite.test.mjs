import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { openReadonly, readonlyUri } from "./sqlite.mjs";

const SERVER = `
const { closeSync, openSync } = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const [path, mode] = process.argv.slice(1);
const db = new DatabaseSync(path);
db.exec("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE t (v BLOB)");
const bulk = n => { db.exec("BEGIN"); const insert = db.prepare("INSERT INTO t VALUES (randomblob(3000))"); for (let i = 0; i < n; i++) insert.run(); db.exec("COMMIT"); };
bulk(15000);
db.exec("PRAGMA wal_checkpoint(RESTART)");
bulk(10);
if (mode === "drop-lock") closeSync(openSync(path + "-shm", "r"));
process.stdout.write("ready\\n");
process.stdin.once("data", () => { bulk(6000); process.stdout.write("survived\\n"); process.exit(0); });
`;

const folders = [];
const scratch = () => {
  folders.push(mkdtempSync(join(tmpdir(), "harness-sqlite-")));
  const db = join(folders.at(-1), "data.db");
  return { db, shm: `${db}-shm` };
};
after(() => { for (const folder of folders) rmSync(folder, { recursive: true, force: true }); });

async function liveServer(db, mode) {
  const child = spawn(process.execPath, ["-e", SERVER, db, mode], { stdio: ["pipe", "pipe", "inherit"] });
  let out = "";
  child.stdout.setEncoding("utf8").on("data", chunk => { out += chunk; });
  while (!out.includes("ready\n")) await once(child.stdout, "data");
  return async () => {
    const exited = once(child, "exit");
    child.stdin.end("go\n");
    const [code, signal] = await exited;
    return { code, signal, survived: out.includes("survived") };
  };
}

const count = db => { try { return db.prepare("SELECT count(*) AS n FROM t").get().n; } finally { db.close(); } };

test("reader keeps -shm intact when the server lost its lock", async () => {
  const { db, shm } = scratch();
  const finish = await liveServer(db, "drop-lock");
  const before = statSync(shm).size;
  assert.equal(count(openReadonly(db)), 15010);
  assert.equal(statSync(shm).size, before);
  assert.deepEqual(await finish(), { code: 0, signal: null, survived: true });
});

test("plain read-only reader truncates -shm and the server dies with SIGBUS", async () => {
  const { db, shm } = scratch();
  const finish = await liveServer(db, "drop-lock");
  const before = statSync(shm).size;
  assert.equal(count(new DatabaseSync(db, { readOnly: true })), 15010);
  assert.ok(statSync(shm).size < before);
  assert.equal((await finish()).signal, "SIGBUS");
});

test("reader shares -shm with a healthy server", async () => {
  const { db } = scratch();
  const finish = await liveServer(db, "keep-lock");
  assert.equal(count(openReadonly(db)), 15010);
  assert.deepEqual(await finish(), { code: 0, signal: null, survived: true });
});

test("reader opens a database that has no -shm", () => {
  const { db } = scratch();
  const writer = new DatabaseSync(db);
  writer.exec("PRAGMA journal_mode=WAL; CREATE TABLE t (v BLOB); INSERT INTO t VALUES (1)");
  writer.close();
  assert.ok(readonlyUri(db).endsWith("?mode=ro"));
  assert.equal(count(openReadonly(db)), 1);
});

test("uri asks for a read-only -shm while -shm exists", () => {
  const { db, shm } = scratch();
  writeFileSync(db, "");
  writeFileSync(shm, "");
  assert.equal(readonlyUri(db), `${pathToFileURL(db).href}?mode=ro&readonly_shm=1`);
});
