import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const socket = createServer();
socket.listen(0, "127.0.0.1");
await once(socket, "listening");
const { port } = socket.address();
await new Promise((done) => socket.close(done));

const origin = `http://127.0.0.1:${port}`;
const directory = await mkdtemp(resolve(tmpdir(), "love-space-smoke-"));
const env = {
  ...process.env,
  LOVE_SPACE_HOST: "127.0.0.1",
  LOVE_SPACE_PORT: String(port),
  LOVE_SPACE_PUBLIC_ORIGIN: origin,
  LOVE_SPACE_DIST_DIR: resolve("dist-private"),
  LOVE_SPACE_DATA_DIR: directory
};
const actors = ["member-one", "member-two"].map((name) => ({
  name,
  password: randomBytes(24).toString("base64url")
}));
const sampleImage = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1J8AAAAASUVORK5CYII=";
let server;
let browser;

async function signIn(page, actor) {
  await page.goto(origin + "/admin");
  await page.getByLabel("账号", { exact: true }).fill(actor.name);
  await page.getByLabel("密码", { exact: true }).fill(actor.password);
  await page.getByRole("button", { name: "登录空间" }).click();
  await page.getByRole("heading", { name: "总览", exact: true }).waitFor();
}

async function importRecord(page, title, expected) {
  await page.getByRole("button", { name: "数据与备份", exact: true }).click();
  await page.getByRole("textbox", { name: "数据备份 JSON" }).fill(JSON.stringify({
    events: [{ id: "smoke-event", kind: "daily", title, summary: "隔离环境验证", date: "2025-03-04", cover: sampleImage }],
    photos: [{ id: "smoke-photo", title: "像素样例", caption: "合成图片", date: "2025-03-04", url: sampleImage }]
  }));
  page.once("dialog", (dialog) => void dialog.accept());
  const pending = page.waitForResponse((response) => response.url() === origin + "/api/content" && response.request().method() === "PUT");
  await page.getByRole("button", { name: "导入 JSON", exact: true }).click();
  const response = await pending;
  assert.equal(response.status(), expected);
  if (expected === 200) return (await response.json()).content.photos[0].url;
  return null;
}

try {
  for (const actor of actors) {
    const result = spawnSync(process.execPath, ["server/index.mjs", "user", "set", actor.name, actor.name], {
      env, input: actor.password + "\n", encoding: "utf8"
    });
    assert.equal(result.status, 0, result.stderr);
  }
  server = spawn(process.execPath, ["server/index.mjs"], { env, stdio: ["ignore", "ignore", "inherit"] });
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    ready = await fetch(origin + "/api/session").then((response) => response.ok, () => false);
    if (ready) break;
    await delay(50);
  }
  assert(ready, "Private server started");
  assert.equal((await fetch(origin + "/api/content")).status, 401);
  assert.equal((await fetch(origin + "/.love-space-private-build")).status, 404);

  browser = await chromium.launch();
  const first = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const second = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pageErrors = [];
  for (const page of [first, second]) page.on("pageerror", (err) => pageErrors.push(err.message));
  await first.addInitScript(() => sessionStorage.setItem("love-space-unlocked-v4", "true"));
  await Promise.all([signIn(first, actors[0]), signIn(second, actors[1])]);
  const title = "两台设备同步的测试回忆";
  const photoUrl = await importRecord(first, title, 200);
  assert.match(photoUrl, /^\/api\/photos\//);
  assert.equal((await fetch(origin + photoUrl)).status, 401);
  const photo = await first.request.get(origin + photoUrl);
  assert.equal(photo.status(), 200);
  assert.match(photo.headers()["cache-control"], /no-store/);
  assert.equal(photo.headers()["content-type"], "image/png");

  await importRecord(second, "过期版本的测试改动", 409);
  await second.getByRole("button", { name: "下载当前改动" }).waitFor();
  second.once("dialog", (dialog) => void dialog.accept());
  await second.getByRole("button", { name: "读取云端版本" }).click();
  await second.getByText(title, { exact: true }).waitFor();
  await second.reload();
  await second.getByText(title, { exact: true }).waitFor();
  assert.equal((await second.request.get(origin + photoUrl)).status(), 200);
  await second.getByRole("button", { name: "锁定空间", exact: true }).click();
  await second.getByRole("button", { name: "登录空间" }).waitFor();
  assert.equal((await second.request.get(origin + photoUrl)).status(), 401);
  assert.deepEqual(pageErrors, []);
  console.log("Verified two browser sessions, shared records, concurrent edits, private photos, and logout.");
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  await rm(directory, { recursive: true, force: true });
}
