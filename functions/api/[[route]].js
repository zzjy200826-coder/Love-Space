const cookieNames = {
  access: "__Host-love_space_access",
  refresh: "__Host-love_space_refresh"
};
const cookieLifetime = 7 * 24 * 60 * 60;
const limits = { login: 2 * 1024, content: 2 * 1024 * 1024, photo: 12 * 1024 * 1024 };
const bucket = "love-space-photos";
const photoPath = /^\/api\/photos\/([A-Za-z0-9_-]{24})$/;
const builtinImages = new Set(["/icons/love-space-icon.svg", "/textures/silver-grain.png"]);
const hashedImage = /^\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:png|jpe?g|svg|webp|avif|gif)$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const methods = {
  "/api/session": ["GET", "POST", "DELETE"],
  "/api/content": ["GET", "PUT"],
  "/api/photos": ["POST"]
};
const collections = [
  "articles", "journalEntries", "memories", "events", "albums", "photos", "materialInbox",
  "messages", "occasions", "dailyMoods", "mailbox", "wishes", "timeCapsules", "quests"
];
const mediaFields = {
  photos: "url", albums: "coverUrl", articles: "cover", memories: "cover",
  events: "cover", occasions: "heroImage", materialInbox: "fileUrl"
};
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainType = (header) => header?.split(";", 1)[0]?.trim().toLowerCase();

class ApiError extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    this.status = status;
    this.headers = headers;
  }
}

const unavailable = () => new ApiError(502, "The shared space could not be reached. Try again shortly.");
const unauthenticated = () => new ApiError(401, "Sign in to continue.");
const forbidden = () => new ApiError(403, "This account is not a member of the shared space.");
const badContent = () => new ApiError(400, "The shared snapshot contains invalid content or a missing photo.");

function encodedClaims(token) {
  if (typeof token !== "string" || token.length > 3900 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  try {
    const encoded = token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
    const bytes = Uint8Array.from(atob(encoded), (symbol) => symbol.charCodeAt(0));
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

function exactOrigin(text) {
  try {
    const address = new URL(text);
    return text === address.origin && (address.protocol === "https:" ||
      (address.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname)))
      ? address.origin : null;
  } catch {
    return null;
  }
}

function upstreamClient(env, requestOrigin) {
  const origin = exactOrigin(env.SUPABASE_URL);
  const key = env.SUPABASE_PUBLISHABLE_KEY;
  const localProvider = origin?.startsWith("http:") && exactOrigin(requestOrigin)?.startsWith("http:");
  if ((!origin?.startsWith("https:") && !localProvider) || typeof key !== "string" ||
    !(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key) || encodedClaims(key)?.role === "anon")) {
    throw new ApiError(503, "The shared space is not configured.");
  }
  return async function upstream(path, { authority, headers, ...options } = {}) {
    const requestHeaders = new Headers(headers);
    requestHeaders.set("apikey", key);
    if (authority) requestHeaders.set("Authorization", `Bearer ${authority}`);
    let response;
    try {
      response = await fetch(origin + path, {
        ...options,
        headers: requestHeaders,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(30_000)
      });
    } catch {
      throw unavailable();
    }
    if (response.status >= 300 && response.status < 400) throw unavailable();
    return response;
  };
}

async function readBytes(request, maximum) {
  if (request.headers.has("Content-Encoding") && request.headers.get("Content-Encoding") !== "identity") {
    throw new ApiError(400, "Unsupported content encoding.");
  }
  const tooLarge = () => new ApiError(413, "Request body too large.");
  if (Number(request.headers.get("Content-Length") ?? 0) > maximum) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  let size = 0;
  const bytes = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      bytes.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of bytes) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function readJson(request, limit) {
  if (plainType(request.headers.get("Content-Type")) !== "application/json") {
    throw new ApiError(400, "Expected application/json.");
  }
  const bytes = await readBytes(request, limit);
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new ApiError(400, "Invalid JSON."); }
}

const readUpstreamJson = async (response) => {
  try { return await response.json(); }
  catch { throw unavailable(); }
};
const withJson = (value) => ({
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value)
});

function retryError(response) {
  const seconds = response.headers.get("Retry-After") ?? "";
  return new ApiError(429, "Too many requests. Try again later.", /^\d{1,4}$/.test(seconds) ? { "Retry-After": seconds } : {});
}

function readTokens(request) {
  const cookie = request.headers.get("Cookie") ?? "";
  const parts = cookie.split(";").map((piece) => piece.trim());
  const read = (name) => {
    const matching = parts.filter((piece) => piece.startsWith(name + "="));
    return matching.length === 1 ? matching[0].slice(name.length + 1) : null;
  };
  const access = read(cookieNames.access);
  const refresh = read(cookieNames.refresh);
  return {
    access: access && /^[A-Za-z0-9_.-]{1,3900}$/.test(access) ? access : null,
    refresh: refresh && /^[A-Za-z0-9_-]{1,256}$/.test(refresh) ? refresh : null
  };
}

function emitCookies(headers, tokens) {
  for (const [kind, name] of Object.entries(cookieNames)) {
    const value = tokens?.[kind] ?? "";
    headers.append("Set-Cookie", `${name}=${value}; Path=/; Max-Age=${value ? cookieLifetime : 0}; HttpOnly; Secure; SameSite=Strict`);
  }
}

function responseHeaders(extra = {}) {
  return new Headers({
    "Cache-Control": "private, no-store",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    ...extra
  });
}

function tokenClaims(access) {
  const claims = encodedClaims(access);
  return claims?.role === "authenticated" && typeof claims.sub === "string" && uuid.test(claims.sub) &&
    Number.isSafeInteger(claims.exp) ? claims : null;
}

async function exchange(upstream, grant, credentials) {
  const response = await upstream(`/auth/v1/token?grant_type=${grant}`, withJson(credentials));
  if (response.status === 429) throw retryError(response);
  if ([400, 401, 403, 422].includes(response.status)) return null;
  if (!response.ok) throw unavailable();
  const result = await readUpstreamJson(response);
  const access = result?.access_token;
  const refresh = result?.refresh_token;
  if (!tokenClaims(access) || typeof refresh !== "string" || !/^[A-Za-z0-9_-]{1,256}$/.test(refresh)) throw unavailable();
  return { access, refresh };
}

async function member(upstream, access, id) {
  const params = new URLSearchParams({ select: "user_id,slot,display_name", user_id: `eq.${id}`, limit: "1" });
  const response = await upstream("/rest/v1/love_space_members?" + params, { authority: access });
  if (response.status === 401) throw unauthenticated();
  if (response.status === 403) return null;
  if (response.status === 429) throw retryError(response);
  if (!response.ok) throw unavailable();
  const rows = await readUpstreamJson(response);
  if (!Array.isArray(rows)) throw unavailable();
  if (!rows.length) return null;
  const row = rows[0];
  if (row?.user_id !== id || ![1, 2].includes(row.slot) || typeof row.display_name !== "string") throw unavailable();
  return { username: id, displayName: row.display_name };
}

async function activeSession(upstream, previous, updateCookies) {
  let tokens = previous;
  let claims = tokenClaims(tokens.access);
  let refreshed = false;
  async function refresh() {
    refreshed = true;
    // Supabase handles parallel refreshes using its reuse interval and active parent-token rule.
    tokens = tokens.refresh ? await exchange(upstream, "refresh_token", { refresh_token: tokens.refresh }) : null;
    claims = tokenClaims(tokens?.access);
  }

  if (!claims || claims.exp <= Date.now() / 1000 + 20) await refresh();
  if (!claims) {
    updateCookies(null);
    return null;
  }

  let user;
  try {
    user = await member(upstream, tokens.access, claims.sub);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || refreshed) throw error;
    await refresh();
    user = claims ? await member(upstream, tokens.access, claims.sub) : null;
  }
  if (!user) {
    updateCookies(null);
    return null;
  }
  if (refreshed) updateCookies(tokens);
  return { user, access: tokens.access };
}

function validateMedia(value) {
  if (value == null || value === "") return;
  if (typeof value !== "string" || !(photoPath.test(value) || builtinImages.has(value) || hashedImage.test(value))) {
    throw badContent();
  }
}

function cleanSnapshot(content) {
  if (!object(content) || (Object.hasOwn(content, "config") && !object(content.config))) throw badContent();
  for (const field of collections) {
    if (Object.hasOwn(content, field) && (!Array.isArray(content[field]) || content[field].some((item) => !object(item)))) {
      throw badContent();
    }
  }
  if (content.events?.some((event) => event.visibility === "private") ||
    content.journalEntries?.some((entry) => entry.isPrivate === true || entry.visibility === "private") ||
    (Object.hasOwn(content.config ?? {}, "password") && content.config.password !== "")) throw badContent();
  validateMedia(content.config?.heroImage);
  for (const [field, key] of Object.entries(mediaFields)) {
    for (const item of content[field] ?? []) validateMedia(item[key]);
  }
  const stack = [[content, 0]];
  while (stack.length) {
    const [item, depth] = stack.pop();
    if (depth > 64) throw badContent();
    for (const [key, value] of Object.entries(item)) {
      if (typeof value === "string" && (/^\s*data:/i.test(value) ||
        (key === "href" && /^\s*(?:[a-z][a-z+.-]*:|\/\/)/i.test(value)))) throw badContent();
      if (value !== null && typeof value === "object") stack.push([value, depth + 1]);
    }
  }
  if (!content.config) return content;
  const { password: _password, inviteCode: _inviteCode, ...config } = content.config;
  return { ...content, config };
}

const ascii = (bytes, offset, count) => String.fromCharCode(...bytes.subarray(offset, offset + count));
const pngHeader = [137, 80, 78, 71, 13, 10, 26, 10];
const validAvif = (bytes, view) => {
  if (bytes.length < 16 || ascii(bytes, 4, 4) !== "ftyp") return false;
  const end = view.getUint32(0);
  if (end < 16 || end > bytes.length || end % 4) return false;
  for (let position = 8; position < end; position += 4) {
    if (position !== 12 && ["avif", "avis"].includes(ascii(bytes, position, 4))) return true;
  }
  return false;
};
const imageChecks = new Map([
  ["image/png", (bytes, view) => bytes.length >= 45 && pngHeader.every((value, index) => bytes[index] === value) &&
    view.getUint32(8) === 13 && ascii(bytes, 12, 4) === "IHDR" && view.getUint32(16) > 0 &&
    view.getUint32(20) > 0 && ascii(bytes, bytes.length - 8, 4) === "IEND"],
  ["image/jpeg", (bytes) => bytes.length >= 8 && bytes[0] === 255 && bytes[1] === 216 &&
    bytes[2] === 255 && bytes.at(-2) === 255 && bytes.at(-1) === 217],
  ["image/gif", (bytes, view) => bytes.length > 13 && ["GIF87a", "GIF89a"].includes(ascii(bytes, 0, 6)) &&
    view.getUint16(6, true) > 0 && view.getUint16(8, true) > 0 && bytes.at(-1) === 0x3b],
  ["image/webp", (bytes, view) => bytes.length >= 20 && ascii(bytes, 0, 4) === "RIFF" &&
    view.getUint32(4, true) + 8 === bytes.length && ascii(bytes, 8, 4) === "WEBP" &&
    ["VP8 ", "VP8L", "VP8X"].includes(ascii(bytes, 12, 4))],
  ["image/avif", validAvif]
]);

const imageId = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))))
  .replaceAll("+", "-").replaceAll("/", "_");

function ensureUpstream(response) {
  if (response.status === 401) throw unauthenticated();
  if (response.status === 403) throw forbidden();
  if (response.status === 429) throw retryError(response);
  if (!response.ok) throw unavailable();
}

export async function onRequest({ request, env }) {
  let cookies;
  const updateCookies = (tokens) => { cookies = tokens; };
  const json = (status, payload, extra) => {
    const headers = responseHeaders({ "Content-Type": "application/json; charset=utf-8", ...extra });
    if (cookies !== undefined) emitCookies(headers, cookies);
    return new Response(JSON.stringify(payload), { status, headers });
  };
  const { origin, pathname } = new URL(request.url);
  const { method } = request;
  const photo = pathname.match(photoPath);
  const allowed = Object.hasOwn(methods, pathname) ? methods[pathname] : photo ? ["GET", "HEAD"] : null;

  try {
    if (!allowed) throw new ApiError(404, "Not found.");
    if (!allowed.includes(method)) throw new ApiError(405, "Method not allowed.", { Allow: allowed.join(", ") });
    const expectedOrigin = env.LOVE_SPACE_ORIGIN === undefined ? origin : exactOrigin(env.LOVE_SPACE_ORIGIN);
    if (!expectedOrigin) throw new ApiError(503, "The shared space is not configured.");
    if (!["GET", "HEAD"].includes(method) && (origin !== expectedOrigin || request.headers.get("Origin") !== expectedOrigin)) {
      throw new ApiError(403, "Invalid request origin.");
    }

    const previous = readTokens(request);
    if (pathname === "/api/session" && method === "GET" && !previous.access && !previous.refresh) {
      return json(200, { user: null, loginWithEmail: true });
    }
    if (pathname === "/api/session" && method === "DELETE") {
      updateCookies(null);
      if (previous.access || previous.refresh) {
        const upstream = upstreamClient(env, origin);
        const current = tokenClaims(previous.access);
        const active = current && current.exp > Date.now() / 1000
          ? previous.access
          : previous.refresh ? (await exchange(upstream, "refresh_token", { refresh_token: previous.refresh }))?.access : null;
        if (active) {
          const logout = await upstream("/auth/v1/logout?scope=local", { method: "POST", authority: active });
          if (![401, 403, 404].includes(logout.status)) ensureUpstream(logout);
        }
      }
      const headers = responseHeaders();
      emitCookies(headers, null);
      return new Response(null, { status: 204, headers });
    }
    if (pathname === "/api/session" && method === "POST") {
      const credentials = await readJson(request, limits.login);
      const email = credentials?.username;
      const password = credentials?.password;
      if (!object(credentials) || typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) ||
        typeof password !== "string" || !password || new TextEncoder().encode(password).length > 256) {
        throw new ApiError(400, "Enter an email and password.");
      }
      const upstream = upstreamClient(env, origin);
      const tokens = await exchange(upstream, "password", { email, password });
      if (!tokens) throw new ApiError(401, "Invalid email or password.");
      const user = await member(upstream, tokens.access, tokenClaims(tokens.access).sub);
      if (!user) {
        await upstream("/auth/v1/logout?scope=local", { method: "POST", authority: tokens.access }).catch(() => {});
        throw forbidden();
      }
      updateCookies(tokens);
      return json(200, { user, loginWithEmail: true });
    }

    if (!previous.access && !previous.refresh) throw unauthenticated();
    const upstream = upstreamClient(env, origin);
    let session;
    try {
      session = await activeSession(upstream, previous, updateCookies);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401 || pathname !== "/api/session") throw error;
      updateCookies(null);
    }
    if (pathname === "/api/session") return json(200, { user: session?.user ?? null, loginWithEmail: true });
    if (!session) throw unauthenticated();
    const authority = session.access;

    if (pathname === "/api/content") {
      if (method === "GET") {
        const read = await upstream("/rest/v1/love_space_snapshot?id=eq.1&select=content,revision", { authority });
        ensureUpstream(read);
        const rows = await readUpstreamJson(read);
        if (!Array.isArray(rows)) throw unavailable();
        const snapshot = rows[0];
        if (!snapshot) return json(200, { content: null, revision: 0 });
        if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 0 ||
          !(snapshot.content === null || object(snapshot.content))) throw unavailable();
        return json(200, { content: snapshot.content, revision: snapshot.revision });
      }
      const input = await readJson(request, limits.content);
      if (!object(input) || !Number.isSafeInteger(input.revision) || input.revision < 0 ||
        input.revision >= Number.MAX_SAFE_INTEGER) throw badContent();
      const content = cleanSnapshot(input.content);
      const saved = await upstream("/rest/v1/rpc/save_love_space_snapshot", {
        authority, ...withJson({ expected_revision: input.revision, next_content: content })
      });
      if (saved.status === 400) {
        const error = await readUpstreamJson(saved);
        if (error?.code === "22023") throw badContent();
      }
      ensureUpstream(saved);
      const revision = await readUpstreamJson(saved);
      if (revision === null) throw new ApiError(409, "Content has changed. Reload before saving again.");
      if (revision !== input.revision + 1) throw unavailable();
      return json(200, { content, revision });
    }

    if (photo) {
      const stored = await upstream(`/storage/v1/object/authenticated/${bucket}/${photo[1]}`, { authority, method });
      if (stored.status === 404) throw new ApiError(404, "Photo not found.");
      if (method === "GET" && stored.status === 400) {
        const error = await readUpstreamJson(stored);
        if (String(error?.statusCode) === "404" || error?.error === "not_found") throw new ApiError(404, "Photo not found.");
      }
      ensureUpstream(stored);
      const mime = plainType(stored.headers.get("Content-Type"));
      if (!imageChecks.has(mime)) throw unavailable();
      const headers = responseHeaders({ "Content-Type": mime });
      if (cookies !== undefined) emitCookies(headers, cookies);
      return new Response(method === "HEAD" ? null : stored.body, { status: 200, headers });
    }

    const mediaType = plainType(request.headers.get("Content-Type"));
    const validate = imageChecks.get(mediaType);
    if (!validate) throw new ApiError(400, "Expected a PNG, JPEG, WebP, GIF, or AVIF image.");
    const bytes = await readBytes(request, limits.photo);
    if (!validate(bytes, new DataView(bytes.buffer))) {
      throw new ApiError(400, "Image signature does not match its content type.");
    }
    const id = imageId();
    const uploaded = await upstream(`/storage/v1/object/${bucket}/${id}`, {
      method: "POST", authority, body: bytes,
      headers: { "Content-Type": mediaType, "x-upsert": "false", "Cache-Control": "no-store" }
    });
    if (uploaded.status === 413) throw new ApiError(413, "Photo too large.");
    ensureUpstream(uploaded);
    return json(201, { src: `/api/photos/${id}` });
  } catch (error) {
    if (error instanceof ApiError) {
      if (method === "HEAD") {
        const headers = responseHeaders(error.headers);
        if (cookies !== undefined) emitCookies(headers, cookies);
        return new Response(null, { status: error.status, headers });
      }
      return json(error.status, { error: error.message }, error.headers);
    }
    return json(500, { error: "Request failed." });
  }
}
