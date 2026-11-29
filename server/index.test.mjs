import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("./index.mjs", import.meta.url));
const origin = "http://127.0.0.1:8787";
const privatePng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aADsAAAAASUVORK5CYII=", "base64");
const password = () => randomBytes(18).toString("base64url");

function fixtures(t) {
  const temp = tmpdir();
  const root = mkdtempSync(join(temp, "love-space-server-test-"));
  t.after(() => {
    assert.match(relative(temp, root), /^love-space-server-test-[a-zA-Z0-9]+$/);
    rmSync(root, { recursive: true, force: true });
  });
  const dist = join(root, "dist");
  mkdirSync(join(dist, "assets"), { recursive: true });
  writeFileSync(join(dist, "index.html"), "<!doctype html><title>Private fixture</title>");
  writeFileSync(join(dist, "assets", "index-aBcDeF12.js"), "export {};");
  writeFileSync(join(dist, "assets", "index-aBcDeF12.js.map"), "fictional restricted asset");
  writeFileSync(join(dist, ".love-space-private-build"), "love-space-private-v1\n");
  return {
    ...process.env,
    LOVE_SPACE_PUBLIC_ORIGIN: origin,
    LOVE_SPACE_DIST_DIR: dist,
    LOVE_SPACE_DATA_DIR: join(root, "data"),
    LOVE_SPACE_HOST: "127.0.0.1",
    LOVE_SPACE_PORT: "0",
    LOVE_SPACE_TRUST_PROXY: "false"
  };
}

function provision(env, username, displayName, secret) {
  return spawnSync(process.execPath, [entry, "user", "set", username, displayName], {
    encoding: "utf8", env, input: secret + "\n", windowsHide: true
  });
}

async function listen(env) {
  const child = spawn(process.execPath, [entry], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let log = "";
  child.stderr.setEncoding("utf8").on("data", (text) => { log += text; });
  const stopped = new Promise((done) => child.once("close", done));
  const ready = new Promise((resolve, reject) => {
    let output = "";
    child.stdout.setEncoding("utf8").on("data", (text) => {
      output += text;
      const port = output.match(/listening on port (\d+)/)?.[1];
      if (port) resolve("http://127.0.0.1:" + port);
    });
    child.once("error", reject);
    child.once("close", (code) => reject(new Error(`Server exited with ${code}: ${log}`)));
  });
  const timer = setTimeout(() => child.kill(), 5000);
  let base;
  try { base = await ready; } finally { clearTimeout(timer); }
  return {
    stop: async () => { child.kill(); await stopped; },
    request(path, { method = "GET", cookie, originOverride, json, body, mediaType, forwardedFor } = {}) {
      return fetch(base + path, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method === "GET" || method === "HEAD" ? {} : { Origin: originOverride ?? env.LOVE_SPACE_PUBLIC_ORIGIN }),
          ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(mediaType ? { "Content-Type": mediaType } : {}),
          ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {})
        },
        body: json !== undefined ? JSON.stringify(json) : body
      });
    }
  };
}

test("private backend persists sessions and authenticates shared storage", async (t) => {
  const env = fixtures(t);
  const first = password();
  const second = password();
  assert.equal(provision(env, "alice", "示例 A", first).status, 0);
  assert.equal(provision(env, "bob", "示例 B", second).status, 0);
  const third = provision(env, "third", "Extra", password());
  assert.equal(third.status, 1);
  assert.match(third.stderr, /Only two accounts/);

  let app = await listen(env);
  try {
    const request = (...args) => app.request(...args);
    for (const path of ["/", "/admin", "/admin/"]) {
      const response = await request(path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    }
    const cached = await request("/assets/index-aBcDeF12.js");
    assert.match(cached.headers.get("cache-control"), /immutable/);
    for (const path of ["/unknown", "/.love-space-private-build", "/assets/index-aBcDeF12.js.map", "/love-photos/example.jpg"]) {
      assert.equal((await request(path)).status, 404);
    }
    assert.deepEqual(await (await request("/api/session")).json(), { user: null });
    assert.equal((await request("/api/content")).status, 401);
    const signIn = ({ username, password: secret, originOverride }) =>
      request("/api/session", { method: "POST", json: { username, password: secret }, originOverride });
    assert.equal((await signIn({ username: "alice", password: first, originOverride: "https://example.invalid" })).status, 403);
    assert.equal((await signIn({ username: "alice", password: password() })).status, 401);
    const a = await signIn({ username: "alice", password: first });
    const b = await signIn({ username: "bob", password: second });
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.deepEqual(await a.json(), { user: { username: "alice", displayName: "示例 A" } });
    const setCookie = a.headers.get("set-cookie");
    assert.match(setCookie, /HttpOnly; SameSite=Strict$/);
    const aCookie = setCookie.split(";")[0];
    const bCookie = b.headers.get("set-cookie").split(";")[0];
    assert.deepEqual(await (await request("/api/content", { cookie: aCookie })).json(), { content: null, revision: 0 });

    const save = (cookie, content, revision = 0, originOverride) =>
      request("/api/content", { method: "PUT", cookie, originOverride, json: { content, revision } });
    assert.equal((await save(aCookie, { events: [] }, 0, "https://example.invalid")).status, 403);
    for (const invalid of [
      { events: {} }, { events: [{ visibility: "private" }] },
      { journalEntries: [{ isPrivate: true }] }, { config: { password: "legacy" } },
      { photos: [{ url: "data:image/png;base64,AAAA" }] }, { albums: [{ coverUrl: "https://example.invalid/cover.png" }] },
      { photos: [{ url: "/api/photos/invalid-id" }] },
      { attachments: [{ href: "//example.invalid/photo" }] }
    ]) {
      assert.equal((await save(aCookie, invalid)).status, 400);
    }
    assert.equal((await save(aCookie, { events: [{ summary: "x".repeat(2 * 1024 * 1024) }] })).status, 413);

    const upload = (cookie, body, mediaType = "image/png") =>
      request("/api/photos", { method: "POST", cookie, body, mediaType });
    assert.equal((await upload(undefined, privatePng)).status, 401);
    assert.equal((await upload(aCookie, privatePng, "image/jpeg")).status, 400);
    assert.equal((await upload(aCookie, Buffer.alloc(12 * 1024 * 1024 + 1))).status, 413);
    const photo = await upload(aCookie, privatePng);
    assert.equal(photo.status, 201);
    const { src } = await photo.json();
    assert.match(src, /^\/api\/photos\/[A-Za-z0-9_-]{24}$/);
    assert.equal((await request(src)).status, 401);
    assert.deepEqual(await (await upload(bCookie, privatePng)).json(), { src });
    const trustedPhoto = await request(src, { cookie: bCookie });
    assert.equal(trustedPhoto.headers.get("content-type"), "image/png");
    assert.equal(trustedPhoto.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(Buffer.from(await trustedPhoto.arrayBuffer()), privatePng);
    const missingPhoto = "/api/photos/" + "0".repeat(24);
    const missing = await save(aCookie, { config: { heroImage: src }, albums: [{ coverUrl: missingPhoto }] });
    assert.equal(missing.status, 400);
    assert.match((await missing.json()).error, /photo reference is missing/);
    assert.deepEqual(await (await request("/api/content", { cookie: bCookie })).json(), { content: null, revision: 0 });
    const competing = await Promise.all([
      save(aCookie, { config: { heroImage: src }, photos: [{ url: src, title: "A" }] }),
      save(bCookie, { config: { heroImage: "/icons/love-space-icon.svg" }, photos: [{ url: src, title: "B" }] })
    ]);
    assert.deepEqual(competing.map((response) => response.status).sort(), [200, 409]);
    const snapshot = await (await request("/api/content", { cookie: bCookie })).json();
    assert.equal(snapshot.revision, 1);
    assert.equal(snapshot.content.photos[0].url, src);
    const backupPath = join(env.LOVE_SPACE_DATA_DIR, "backup.sqlite");
    const backup = () => spawnSync(process.execPath, [entry, "backup", backupPath], { env, encoding: "utf8", windowsHide: true });
    assert.equal(backup().status, 0);
    const duplicateBackup = backup();
    assert.equal(duplicateBackup.status, 1);
    assert.match(duplicateBackup.stderr, /already exists/);
    const copy = new DatabaseSync(backupPath, { readOnly: true });
    try {
      assert.equal(copy.prepare("SELECT revision FROM snapshot").get().revision, 1);
      assert.deepEqual(Buffer.from(copy.prepare("SELECT bytes FROM photos").get().bytes), privatePng);
      assert.equal(copy.prepare("SELECT COUNT(*) AS total FROM sessions").get().total, 0);
    } finally {
      copy.close();
    }
    await app.stop();

    app = await listen(env);
    assert.deepEqual(await (await request("/api/content", { cookie: aCookie })).json(), snapshot);
    assert.deepEqual(Buffer.from(await (await request(src, { cookie: bCookie })).arrayBuffer()), privatePng);
    const logout = await request("/api/session", { method: "DELETE", cookie: aCookie });
    assert.equal(logout.status, 204);
    assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);
    assert.equal((await request("/api/content", { cookie: aCookie })).status, 401);
    assert.equal(provision(env, "bob", "示例 B", password()).status, 0);
    assert.equal((await request(src, { cookie: bCookie })).status, 401);
    for (let i = 0; i < 12; i += 1) {
      assert.equal((await request("/api/session", { method: "POST", json: { username: "missing", password: password() }, forwardedFor: "192.0.2." + (i + 1) })).status, 401);
    }
    assert.equal((await signIn({ username: "missing", password: password() })).status, 429);
  } finally {
    await app.stop();
  }
});

test("HTTPS deployment uses secure cookies and rejects unmarked builds", async (t) => {
  const env = fixtures(t);
  const secret = password();
  env.LOVE_SPACE_PUBLIC_ORIGIN = "https://example.invalid";
  const exposed = spawnSync(process.execPath, [entry], { env: { ...env, LOVE_SPACE_HOST: "0.0.0.0" }, encoding: "utf8", windowsHide: true });
  assert.equal(exposed.status, 1);
  assert.match(exposed.stderr, /must bind to loopback/);
  env.LOVE_SPACE_TRUST_PROXY = "true";
  assert.equal(provision(env, "guest", "Fixture", secret).status, 0);
  const app = await listen(env);
  try {
    const response = await app.request("/api/session", { method: "POST", json: { username: "guest", password: secret } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("set-cookie"), /^__Host-love_space=[^;]+; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Strict; Secure$/);
    const invalid = (forwardedFor) => app.request("/api/session", { method: "POST", json: { username: "guest" }, forwardedFor });
    for (let i = 0; i < 12; i += 1) assert.equal((await invalid("192.0.2.1")).status, 400);
    assert.equal((await invalid("192.0.2.1")).status, 429);
    assert.equal((await invalid("192.0.2.2")).status, 400);
    assert.equal((await invalid("192.0.2.1, 192.0.2.2")).status, 400);
  } finally {
    await app.stop();
  }

  writeFileSync(join(env.LOVE_SPACE_DIST_DIR, ".love-space-private-build"), "another-build");
  const result = spawnSync(process.execPath, [entry], { env, encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /private build marker/);
});
