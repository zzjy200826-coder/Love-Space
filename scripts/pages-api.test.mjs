import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../functions/api/[[route]].js";

const site = "https://space.example.test";
const service = "https://project.example.test";
const env = { SUPABASE_URL: service, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture", LOVE_SPACE_ORIGIN: site };
const id = "194cd000-49e5-414d-a63c-bb42a29df456";
const guestId = "194cd000-49e5-414d-a63c-bb42a29df457";
const profile = { username: id, displayName: "Test member" };
const email = "member@example.test";
const password = "synthetic-test-password";
const blankImage = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aADsAAAAASUVORK5CYII=", "base64");
const sign = (claims) => "e30." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".mock";
const access = (sub, seconds = 600) => sign({ sub, role: "authenticated", exp: Math.floor(Date.now() / 1000) + seconds });
const cookies = (response) => response.headers.getSetCookie();
const cookie = (response) => cookies(response).map((header) => header.split(";")[0]).join("; ");
const jsonResponse = (data, status = 200, headers) => Response.json(data, { status, headers });

function fixture(t) {
  const token = access(id);
  const nextToken = access(id, 900);
  const guestToken = access(guestId);
  const calls = [];
  const images = new Map();
  let snapshot = { content: null, revision: 0 };
  t.mock.method(globalThis, "fetch", async (target, init) => {
    const url = new URL(target);
    const headers = new Headers(init.headers);
    const authority = headers.get("Authorization");
    const method = init.method ?? "GET";
    calls.push({ method, path: url.pathname, search: url.search, authority });
    assert.ok([service, "http://127.0.0.1:8765"].includes(url.origin));
    assert.equal(headers.get("apikey"), env.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(init.redirect, "manual");
    assert.equal(init.cache, "no-store");
    if (url.pathname === "/auth/v1/token") {
      const grant = url.searchParams.get("grant_type");
      const credentials = JSON.parse(init.body);
      if (grant === "refresh_token" && credentials.refresh_token === "fixture_parent") {
        return jsonResponse({ access_token: nextToken, refresh_token: "fixture_child" });
      }
      if (grant === "password" && credentials.password === password) {
        if (credentials.email === email) return jsonResponse({ access_token: token, refresh_token: "fixture_parent" });
        if (credentials.email === "guest@example.test") return jsonResponse({ access_token: guestToken, refresh_token: "fixture_guest" });
      }
      if (credentials.email === "limited@example.test") return jsonResponse({}, 429, { "Retry-After": "30" });
      if (credentials.email === "redirect@example.test") return new Response(null, {
        status: 307, headers: { Location: "https://other.example.test/auth" }
      });
      return jsonResponse({}, 400);
    }
    if (url.pathname === "/auth/v1/logout" && url.searchParams.get("scope") === "local") {
      return new Response(null, { status: 204 });
    }
    if (!["Bearer " + token, "Bearer " + nextToken, "Bearer " + guestToken].includes(authority)) {
      return jsonResponse({}, 401);
    }
    if (url.pathname === "/rest/v1/love_space_members") {
      assert.equal(url.searchParams.get("select"), "user_id,slot,display_name");
      if (authority === "Bearer " + guestToken) return jsonResponse([]);
      assert.equal(url.searchParams.get("user_id"), "eq." + id);
      return jsonResponse([{ user_id: id, slot: 1, display_name: profile.displayName }]);
    }
    if (url.pathname === "/rest/v1/love_space_snapshot") {
      assert.equal(url.searchParams.get("id"), "eq.1");
      return jsonResponse([snapshot]);
    }
    if (url.pathname === "/rest/v1/rpc/save_love_space_snapshot") {
      const { expected_revision, next_content } = JSON.parse(init.body);
      if (next_content.photos?.some(({ url: src }) => !images.has(src.split("/").at(-1)))) {
        return jsonResponse({ code: "22023", message: "Internal fixture details" }, 400);
      }
      if (snapshot.revision !== expected_revision) return jsonResponse(null);
      snapshot = { content: next_content, revision: expected_revision + 1 };
      return jsonResponse(snapshot.revision);
    }
    const upload = url.pathname.match(/^\/storage\/v1\/object\/love-space-photos\/([\w-]{24})$/);
    if (upload && method === "POST") {
      assert.equal(headers.get("x-upsert"), "false");
      images.set(upload[1], { bytes: init.body, type: headers.get("Content-Type") });
      return jsonResponse({ Key: upload[0] }, 200);
    }
    const read = url.pathname.match(/^\/storage\/v1\/object\/authenticated\/love-space-photos\/([\w-]{24})$/);
    if (read && ["GET", "HEAD"].includes(method)) {
      const result = images.get(read[1]);
      if (!result) {
        return method === "HEAD" ? new Response(null, { status: 404 }) : jsonResponse({ statusCode: "404" }, 400);
      }
      return new Response(method === "HEAD" ? null : result.bytes, { headers: { "Content-Type": result.type, "Cache-Control": "max-age=3600" } });
    }
    throw new Error("Unexpected upstream route.");
  });
  return { token, nextToken, calls };
}

function request(path, { method = "GET", session, from = site, body, json, type, headers, options = env, on = site } = {}) {
  return onRequest({
    env: options,
    request: new Request(on + path, {
      method,
      headers: {
        ...(session ? { Cookie: session } : {}),
        ...(from ? { Origin: from } : {}),
        ...(json !== undefined || type ? { "Content-Type": type ?? "application/json" } : {}),
        ...headers
      },
      body: json !== undefined ? JSON.stringify(json) : body
    })
  });
}

const login = (username = email, overrides = {}) => request("/api/session", {
  method: "POST", json: { username, password }, ...overrides
});

test("unconfigured GET is safe, and same-origin login needs membership and secure cookies", async (t) => {
  const { calls } = fixture(t);
  assert.deepEqual(await (await request("/api/session", { options: {} })).json(), { user: null, loginWithEmail: true });
  assert.equal((await request("/api/content")).status, 401);
  assert.equal((await request("/api/whatever")).status, 404);
  assert.equal((await request("/api/session", { method: "OPTIONS" })).status, 405);
  assert.equal((await login(email, { from: "https://other.example.test" })).status, 403);
  assert.equal((await login(email, { from: null })).status, 403);
  assert.equal((await login(email, { options: { ...env, SUPABASE_PUBLISHABLE_KEY: sign({ role: "service_role" }) } })).status, 503);
  assert.equal(calls.length, 0);
  assert.equal((await login(email, { json: { username: email, password: "wrong" } })).status, 401);
  const redirected = await login("redirect@example.test");
  assert.equal(redirected.status, 502);
  assert.equal(cookies(redirected).length, 0);
  assert.equal((await login("guest@example.test")).status, 403);
  const limited = await login("limited@example.test");
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("Retry-After"), "30");
  const ready = await login();
  assert.deepEqual(await ready.json(), { user: profile, loginWithEmail: true });
  assert.equal(cookies(ready).length, 2);
  assert.ok(cookies(ready).every((header) => header.startsWith("__Host-love_space_") && header.endsWith("HttpOnly; Secure; SameSite=Strict")));
  const loggedOut = await request("/api/session", { method: "DELETE", session: cookie(ready) });
  assert.equal(loggedOut.status, 204);
  assert.ok(cookies(loggedOut).every((header) => header.includes("Max-Age=0")));
  assert.ok(calls.some((call) => call.path === "/auth/v1/logout" && call.search === "?scope=local"));
  const local = "http://127.0.0.1:8888";
  const localEnv = { ...env, LOVE_SPACE_ORIGIN: local, SUPABASE_URL: "http://127.0.0.1:8765" };
  assert.equal((await login(email, { on: local, from: local, options: localEnv })).status, 200);
  assert.equal((await login(email, { options: { ...env, SUPABASE_URL: localEnv.SUPABASE_URL } })).status, 503);
});

test("expired cookies can refresh in parallel and private images survive versioned writes", async (t) => {
  const { nextToken, calls } = fixture(t);
  const expiredCookie = `__Host-love_space_access=${access(id, -60)}; __Host-love_space_refresh=fixture_parent`;
  const [session, content] = await Promise.all([
    request("/api/session", { session: expiredCookie }),
    request("/api/content", { session: expiredCookie })
  ]);
  assert.deepEqual(await session.json(), { user: profile, loginWithEmail: true });
  assert.deepEqual(await content.json(), { content: null, revision: 0 });
  assert.equal(cookies(session).length, 2);
  assert.equal(cookie(session), cookie(content));
  assert.ok(cookie(session).includes(nextToken));
  assert.equal(calls.filter((call) => call.search === "?grant_type=refresh_token").length, 2);
  const activeCookie = cookie(session);
  const upload = (type, body = blankImage, headers) => request("/api/photos", { method: "POST", session: activeCookie, type, body, headers });
  assert.equal((await upload("image/jpeg")).status, 400);
  assert.equal((await upload("image/png", blankImage, { "Content-Length": String(12 * 1024 * 1024 + 1) })).status, 413);
  const stored = await upload("image/png");
  assert.equal(stored.status, 201);
  const { src } = await stored.json();
  assert.match(src, /^\/api\/photos\/[\w-]{24}$/);
  assert.equal((await request(src)).status, 401);
  const image = await request(src, { session: activeCookie });
  assert.equal(image.headers.get("cache-control"), "private, no-store");
  assert.equal(image.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), blankImage);
  const head = await request(src, { method: "HEAD", session: activeCookie });
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const missing = "/api/photos/" + "0".repeat(24);
  assert.equal((await request(missing, { session: activeCookie })).status, 404);
  assert.equal((await request(missing, { method: "HEAD", session: activeCookie })).status, 404);

  const save = (next, revision = 0) => request("/api/content", {
    method: "PUT", session: activeCookie, json: { content: next, revision }
  });
  for (const invalid of [
    { events: [{ visibility: "private" }] },
    { photos: [{ url: "https://example.test/private.png" }] },
    { config: { password: password } },
    { photos: [{ url: missing }] }
  ]) {
    const response = await save(invalid);
    assert.equal(response.status, 400);
    assert.doesNotMatch(await response.text(), /Internal fixture details/);
  }
  const next = { config: { password: "", inviteCode: "local-only", heroImage: src }, photos: [{ url: src }] };
  const saved = await save(next);
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { content: { config: { heroImage: src }, photos: [{ url: src }] }, revision: 1 });
  assert.equal((await save(next)).status, 409);
  const staleConflict = await request("/api/content", { method: "PUT", session: expiredCookie, json: { content: next, revision: 0 } });
  assert.equal(staleConflict.status, 409);
  assert.equal(cookies(staleConflict).length, 2);
});
