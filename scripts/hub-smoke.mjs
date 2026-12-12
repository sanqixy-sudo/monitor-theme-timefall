// Exercise a disposable local Hub with no live credentials or production data.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const binary = process.argv[2];
const work = mkdtempSync(join(tmpdir(), "timefall-hub-"));
const db = join(work, "test.db");
const address = "127.0.0.1:41389";
const base = "http://" + address;
const hub = spawn(binary, ["--listen", address, "--db", db, "--themes", join(work, "themes")], { stdio: "ignore" });
const archive = readFileSync(process.argv[3] || "release/theme.tar.gz");
let cookie = "";
async function api(path, method = "GET", body, admin = true) {
  const bytes = Buffer.isBuffer(body);
  const response = await fetch(base + path, {
    method, headers: { ...(admin ? { cookie } : {}), "content-type": bytes ? "application/octet-stream" : "application/json" },
    body: bytes ? body : JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(path + " " + response.status + " " + (await response.text()).slice(0, 200));
  return response;
}
try {
  for (let i = 0; i < 100; i++) {
    if (await fetch(base + "/api/me").then(r => r.ok, () => false)) break;
    await wait(100);
  }
  const output = execFileSync(binary, ["--db", db, "--reset-password"], { encoding: "utf8" });
  const password = /^Emergency password: (\S+)$/m.exec(output)[1];
  const login = await api("/api/auth/login", "POST", { password });
  cookie = login.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const step = 8 << 20;
  let result;
  for (let i = 0; i < archive.length; i += step) {
    result = await (await api("/api/themes?offset=" + i + "&total=" + archive.length, "POST", archive.subarray(i, i + step))).json();
  }
  assert.equal(result.theme.short, "timefall");
  await api("/api/settings", "PUT", { theme: "timefall", public_page: "true" });
  const settings = { custom_title: "QA", show_card_ping: false };
  await api("/api/themes/timefall/config", "PUT", settings);
  const guest = path => api(path, "GET", undefined, false);
  assert.deepEqual(await (await guest("/api/themes/timefall/config")).json(), settings);
  const html = await (await guest("/")).text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
  assert.ok(assets.some(path => path.endsWith(".js")));
  for (const path of [...assets, "/assets/terrain/land.json", "/assets/audio/theme-27s.mp3"])
    assert.ok((await (await guest(path)).arrayBuffer()).byteLength > 120);
  assert.equal((await (await guest("/api/nodes")).json()).admin, false);
  assert.equal((await (await api("/api/nodes")).json()).admin, true);
  console.log("PASS: install, activate, write, public readback, UI assets and node permissions");
} finally {
  hub.kill();
  rmSync(work, { recursive: true, force: true });
}
