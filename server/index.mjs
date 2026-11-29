import { createReadStream, readFileSync, realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { extname, join, resolve } from "node:path";
import { isWithin, openStore, usernameIsValid } from "./database.mjs";

const bounds = { credentials: 2 * 1024, snapshot: 2 * 1024 * 1024, photo: 12 * 1024 * 1024 };
const photoPath = /^\/api\/photos\/([A-Za-z0-9_-]{24})$/;
const hashedAsset = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:js|css|png|jpe?g|svg|webp|avif|gif|woff2)$/;
const builtinFiles = new Set([
  "/icons/love-space-icon.svg", "/textures/silver-grain.png", "/manifest.webmanifest", "/robots.txt",
  "/fonts/exhibit-cormorant-normal.woff2", "/fonts/exhibit-cormorant-italic.woff2",
  "/fonts/exhibit-display.woff2", "/fonts/exhibit-wenkai.woff2", "/fonts/exhibit-wenkai-accent.woff2",
  "/fonts/OFL-XiaoWei.txt", "/fonts/OFL-WenKai.txt", "/fonts/OFL-Cormorant.txt"
]);
const mimeTypes = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".woff2": "font/woff2",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".avif": "image/avif"
};
const actions = {
  "/api/session": "GET, POST, DELETE", "/api/content": "GET, PUT", "/api/photos": "POST"
};
const arrayFields = [
  "articles", "journalEntries", "memories", "events", "albums", "photos", "materialInbox",
  "messages", "occasions", "dailyMoods", "mailbox", "wishes", "timeCapsules", "quests"
];
const mediaFields = {
  photos: "url", albums: "coverUrl", articles: "cover", memories: "cover",
  events: "cover", occasions: "heroImage", materialInbox: "fileUrl"
};
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isLoopback = (hostname) => ["127.0.0.1", "localhost", "::1", "[::1]", "::ffff:127.0.0.1"].includes(hostname);

class HttpError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

function originConfiguration(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("LOVE_SPACE_PUBLIC_ORIGIN must be the exact public origin."); }
  if (url.origin !== value || (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback(url.hostname)))) {
    throw new Error("LOVE_SPACE_PUBLIC_ORIGIN must be an HTTPS origin, or an HTTP loopback origin for local testing.");
  }
  return url;
}

function distConfiguration(path) {
  if (!path?.trim()) throw new Error("LOVE_SPACE_DIST_DIR must identify the production build.");
  const directory = realpathSync(resolve(path));
  const marker = join(directory, ".love-space-private-build");
  try {
    if (!isWithin(directory, realpathSync(marker)) || readFileSync(marker, "utf8").trim() !== "love-space-private-v1") {
      throw new Error();
    }
  } catch {
    throw new Error("Refusing to serve a build without the private build marker.");
  }
  return directory;
}

function contentType(req) {
  return req.headers["content-type"]?.split(";", 1)[0]?.trim().toLowerCase();
}

async function readBody(req, maxBytes) {
  if (req.headers["content-encoding"] && req.headers["content-encoding"] !== "identity") {
    throw new HttpError(400, "Unsupported content encoding.");
  }
  const tooLarge = () => new HttpError(413, "Request body too large.", { Connection: "close" });
  if (Number(req.headers["content-length"] ?? 0) > maxBytes) throw tooLarge();
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) throw tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function readJson(req, limit) {
  if (contentType(req) !== "application/json") throw new HttpError(400, "Expected application/json.");
  const body = await readBody(req, limit);
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)); }
  catch { throw new HttpError(400, "Invalid JSON."); }
}

function validateMedia(value, photoIds) {
  if (value === undefined || value === null || value === "") return;
  if (typeof value === "string") {
    const match = value.match(photoPath);
    if (match) {
      photoIds.add(match[1]);
      return;
    }
    if ((builtinFiles.has(value) || hashedAsset.test(value)) && mimeTypes[extname(value)]?.startsWith("image/")) return;
  }
  throw new HttpError(400, "Media must use an uploaded or bundled same-origin image.");
}

function validateContent(content) {
  if (!isObject(content) || (Object.hasOwn(content, "config") && !isObject(content.config))) {
    throw new HttpError(400, "Expected a content object with an optional config object.");
  }
  for (const field of arrayFields) {
    if (Object.hasOwn(content, field) && (!Array.isArray(content[field]) || content[field].some((item) => !isObject(item)))) {
      throw new HttpError(400, `Expected ${field} to be an array of objects.`);
    }
  }
  if (Object.hasOwn(content.config ?? {}, "password") && content.config.password !== "") {
    throw new HttpError(400, "Remove the legacy access code before saving.");
  }
  if (content.events?.some((event) => event.visibility === "private") ||
    content.journalEntries?.some((entry) => entry.isPrivate === true || entry.visibility === "private")) {
    throw new HttpError(400, "This snapshot is shared. Remove items marked private before saving.");
  }
  const photoIds = new Set();
  validateMedia(content.config?.heroImage, photoIds);
  for (const [field, property] of Object.entries(mediaFields)) {
    for (const item of content[field] ?? []) validateMedia(item[property], photoIds);
  }
  const stack = [[content, 0]];
  while (stack.length) {
    const [current, depth] = stack.pop();
    if (depth > 64) throw new HttpError(400, "Content is nested too deeply.");
    for (const [key, value] of Object.entries(current)) {
      if (typeof value === "string" && /^\s*data:/i.test(value)) {
        throw new HttpError(400, "Upload embedded media before saving.");
      }
      if (key === "href" && typeof value === "string" && /^\s*(?:[a-z][a-z+.-]*:|\/\/)/i.test(value)) {
        throw new HttpError(400, "External links cannot be stored as resource references.");
      }
      if (value !== null && typeof value === "object") stack.push([value, depth + 1]);
    }
  }
  return photoIds;
}

const pngHeader = Buffer.from("89504e470d0a1a0a", "hex");
const isAvif = (bytes) => {
  if (bytes.length < 16 || bytes.toString("ascii", 4, 8) !== "ftyp") return false;
  const boxLength = bytes.readUInt32BE(0);
  if (boxLength < 16 || boxLength > bytes.length || boxLength % 4) return false;
  for (let offset = 8; offset < boxLength; offset += 4) {
    if (offset !== 12 && ["avif", "avis"].includes(bytes.toString("ascii", offset, offset + 4))) return true;
  }
  return false;
};
const imageChecks = new Map([
  ["image/png", (b) => b.length >= 45 && b.subarray(0, 8).equals(pngHeader) &&
    b.readUInt32BE(8) === 13 && b.toString("ascii", 12, 16) === "IHDR" &&
    b.readUInt32BE(16) > 0 && b.readUInt32BE(20) > 0 &&
    b.toString("ascii", b.length - 8, b.length - 4) === "IEND"],
  ["image/jpeg", (b) => b.length >= 8 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9],
  ["image/gif", (b) => b.length > 13 && /^(GIF87a|GIF89a)$/.test(b.toString("ascii", 0, 6)) &&
    b.readUInt16LE(6) > 0 && b.readUInt16LE(8) > 0 && b.at(-1) === 0x3b],
  ["image/webp", (b) => b.length >= 20 && b.toString("ascii", 0, 4) === "RIFF" &&
    b.readUInt32LE(4) + 8 === b.length && b.toString("ascii", 8, 12) === "WEBP" &&
    ["VP8 ", "VP8L", "VP8X"].includes(b.toString("ascii", 12, 16))],
  ["image/avif", isAvif]
]);

function readCookie(req, key) {
  const prefix = key + "=";
  const matching = (req.headers.cookie ?? "").split(";").map((part) => part.trim()).filter((part) => part.startsWith(prefix));
  if (matching.length !== 1) return null;
  const token = matching[0].slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

function sendJson(res, status, value, headers = {}) {
  const body = Buffer.from(JSON.stringify(value));
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8", "Content-Length": body.length,
    "Cache-Control": "no-store", ...headers
  }).end(body);
}

function serveStatic(req, res, directory, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Method not allowed.", { Allow: "GET, HEAD" });
  const page = pathname === "/" || pathname === "/admin" || pathname === "/admin/";
  const immutable = hashedAsset.test(pathname);
  if (!page && !immutable && !builtinFiles.has(pathname)) throw new HttpError(404, "Not found.");
  let file;
  let stat;
  try {
    file = realpathSync(join(directory, page ? "index.html" : pathname.slice(1)));
    stat = statSync(file);
  } catch { throw new HttpError(404, "Not found."); }
  if (!isWithin(directory, file) || !stat.isFile()) throw new HttpError(404, "Not found.");
  const cache = page ? "no-store" : immutable ? "public, max-age=31536000, immutable" : "public, max-age=86400";
  res.writeHead(200, {
    "Content-Type": page ? mimeTypes[".html"] : mimeTypes[extname(pathname)],
    "Cache-Control": cache, "Content-Length": stat.size
  });
  if (req.method === "HEAD") res.end();
  else {
    const stream = createReadStream(file);
    stream.on("error", () => res.destroy());
    res.on("close", () => stream.destroy());
    stream.pipe(res);
  }
}

function startServer(env) {
  const origin = originConfiguration(env.LOVE_SPACE_PUBLIC_ORIGIN);
  const secure = origin.protocol === "https:";
  const host = env.LOVE_SPACE_HOST || "127.0.0.1";
  const port = Number(env.LOVE_SPACE_PORT || 8787);
  const trustProxy = env.LOVE_SPACE_TRUST_PROXY === "true";
  if (!isLoopback(host) || host === "[::1]") throw new Error("The server must bind to loopback behind its HTTPS proxy.");
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid LOVE_SPACE_PORT.");
  const dir = distConfiguration(env.LOVE_SPACE_DIST_DIR);
  const store = openStore(env.LOVE_SPACE_DATA_DIR, dir);
  const cookieName = secure ? "__Host-love_space" : "love_space";
  const cookie = (token, age) => `${cookieName}=${token}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
  const limitWindow = 10 * 60 * 1000;
  const attempts = new Map();
  let signInsInFlight = 0;
  let uploadsInFlight = 0;

  function throttle(req) {
    const peer = req.socket.remoteAddress ?? "local";
    const forwarded = req.headers["x-forwarded-for"];
    const client = typeof forwarded === "string" ? forwarded.trim() : "";
    const key = trustProxy && isLoopback(peer) && isIP(client) ? client : peer;
    const now = Date.now();
    for (const [address, period] of attempts) if (period.until <= now) attempts.delete(address);
    if (!attempts.has(key)) {
      if (attempts.size >= 1024) throw new HttpError(429, "Try again later.", { "Retry-After": "600" });
      attempts.set(key, { until: now + limitWindow, count: 0 });
    }
    const period = attempts.get(key);
    if (period.count >= 12 || signInsInFlight >= 2) {
      const seconds = period.count >= 12 ? Math.ceil((period.until - now) / 1000) : 1;
      throw new HttpError(429, "Try again later.", { "Retry-After": String(seconds) });
    }
    period.count += 1;
  }

  const server = createServer({ maxHeaderSize: 8192, headersTimeout: 10_000, requestTimeout: 45_000 }, async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    try {
      const pathname = req.url?.split("?", 1)[0] ?? "";
      if (!pathname.startsWith("/api/")) return serveStatic(req, res, dir, pathname);
      const match = pathname.match(photoPath);
      const allowed = Object.hasOwn(actions, pathname) ? actions[pathname] : match ? "GET, HEAD" : null;
      if (!allowed) throw new HttpError(404, "Not found.");
      if (!allowed.split(", ").includes(req.method)) throw new HttpError(405, "Method not allowed.", { Allow: allowed });
      if (req.method !== "GET" && req.method !== "HEAD" && req.headers.origin !== origin.origin) {
        throw new HttpError(403, "Invalid request origin.");
      }
      const token = readCookie(req, cookieName);

      if (pathname === "/api/session") {
        if (req.method === "GET") return sendJson(res, 200, { user: store.getUser(token) });
        if (req.method === "DELETE") {
          store.revoke(token);
          return res.writeHead(204, { "Cache-Control": "no-store", "Set-Cookie": cookie("", 0) }).end();
        }
        throttle(req);
        signInsInFlight += 1;
        try {
          const credentials = await readJson(req, bounds.credentials);
          if (!isObject(credentials) || !usernameIsValid(credentials.username) ||
            typeof credentials.password !== "string" || !credentials.password || Buffer.byteLength(credentials.password) > 256) {
            throw new HttpError(400, "Invalid login fields.");
          }
          const session = await store.signIn(credentials.username, credentials.password, token);
          if (!session) throw new HttpError(401, "Invalid username or password.");
          return sendJson(res, 200, { user: session.user }, { "Set-Cookie": cookie(session.token, store.sessionLifetime) });
        } finally {
          signInsInFlight -= 1;
        }
      }

      const authenticate = () => {
        if (!store.getUser(token)) throw new HttpError(401, "Sign in to continue.");
      };
      authenticate();
      if (pathname === "/api/content") {
        if (req.method === "GET") return sendJson(res, 200, store.readContent());
        const body = await readJson(req, bounds.snapshot);
        authenticate();
        if (!isObject(body) || !Number.isSafeInteger(body.revision) || body.revision < 0 || body.revision >= Number.MAX_SAFE_INTEGER) {
          throw new HttpError(400, "Expected a nonnegative snapshot revision.");
        }
        const photoIds = validateContent(body.content);
        for (const id of photoIds) {
          if (!store.hasPhoto(id)) throw new HttpError(400, "A photo reference is missing. Upload the image or restore its database backup.");
        }
        const revision = store.saveContent(body.content, body.revision);
        if (revision === undefined) throw new HttpError(409, "Content has changed. Reload before saving again.");
        return sendJson(res, 200, { content: body.content, revision });
      }

      if (match) {
        const photo = store.getPhoto(match[1]);
        if (!photo) throw new HttpError(404, "Photo not found.");
        return res.writeHead(200, {
          "Content-Type": photo.mime, "Content-Length": photo.bytes.length,
          "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin"
        }).end(req.method === "HEAD" ? undefined : photo.bytes);
      }

      const mime = contentType(req);
      const validate = imageChecks.get(mime);
      if (!validate) throw new HttpError(400, "Expected a PNG, JPEG, WebP, GIF, or AVIF image.");
      if (uploadsInFlight >= 4) throw new HttpError(429, "Too many uploads. Try again shortly.", { "Retry-After": "1" });
      uploadsInFlight += 1;
      try {
        const bytes = await readBody(req, bounds.photo);
        authenticate();
        if (!validate(bytes)) throw new HttpError(400, "Image signature does not match its content type.");
        const id = store.putPhoto(mime, bytes);
        if (!id) throw new HttpError(413, "The private photo library is full.");
        return sendJson(res, 201, { src: `/api/photos/${id}` });
      } finally {
        uploadsInFlight -= 1;
      }
    } catch (error) {
      if (res.destroyed) return;
      if (res.headersSent) return res.destroy();
      if (error instanceof HttpError) return sendJson(res, error.status, { error: error.message }, error.headers);
      console.error("Unexpected request failure.", error?.code ?? error?.name ?? "Error");
      if (error?.code === "ERR_SQLITE_ERROR" && error?.errcode === 5) {
        return sendJson(res, 503, { error: "Storage is busy. Try again shortly." }, { "Retry-After": "1" });
      }
      return sendJson(res, 500, { error: "Request failed." });
    }
  });
  server.maxConnections = 64;
  server.once("close", () => store.close());
  server.listen(port, host, () => console.log("Love Space listening on port " + server.address().port));
  process.once("SIGINT", () => server.close());
  process.once("SIGTERM", () => server.close());
}

async function provisionAccount(args, env) {
  const [section, command, username, displayName] = args;
  if (section !== "user" || command !== "set" || args.length !== 4 || !usernameIsValid(username) ||
    !displayName?.trim() || displayName.length > 80 || /[\u0000-\u001f\u007f]/.test(displayName)) {
    throw new Error("Usage: node server/index.mjs user set <username> <displayName> < password-input");
  }
  if (process.stdin.isTTY) throw new Error("Read the account password from stdin using a non-echoing secret prompt.");
  const input = await readBody({ headers: {}, iterator: (options) => process.stdin.iterator(options) }, 258);
  const password = new TextDecoder("utf-8", { fatal: true }).decode(input).replace(/\r?\n$/, "");
  if (password.length < 12 || Buffer.byteLength(password) > 256 || /[\u0000-\u001f\u007f]/.test(password)) {
    throw new Error("Supply one password of at least 12 characters and no more than 256 UTF-8 bytes.");
  }
  const dir = env.LOVE_SPACE_DIST_DIR ? realpathSync(resolve(env.LOVE_SPACE_DIST_DIR)) : undefined;
  const store = openStore(env.LOVE_SPACE_DATA_DIR, dir);
  try {
    await store.setAccount(username, displayName.trim(), password);
    console.log("Account saved. Previous sessions for this account were revoked.");
  } finally {
    store.close();
  }
}

function backupDatabase(path, env) {
  if (!path?.trim()) throw new Error("Usage: node server/index.mjs backup <new-backup-file>");
  const dir = env.LOVE_SPACE_DIST_DIR ? realpathSync(resolve(env.LOVE_SPACE_DIST_DIR)) : undefined;
  const store = openStore(env.LOVE_SPACE_DATA_DIR, dir);
  try {
    store.backup(path);
    console.log("Private database backup created.");
  } finally {
    store.close();
  }
}

try {
  process.umask(0o077);
  const args = process.argv.slice(2);
  if (args[0] === "backup") backupDatabase(args.length === 2 ? args[1] : undefined, process.env);
  else if (args.length) await provisionAccount(args, process.env);
  else startServer(process.env);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
