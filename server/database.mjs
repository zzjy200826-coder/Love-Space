import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { lstatSync, mkdirSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const sessionLifetime = 7 * 24 * 60 * 60;
const maxMediaBytes = 2 * 1024 * 1024 * 1024;
const tokenDigest = (token) => createHash("sha256").update(token).digest("hex");
const nowSeconds = () => Math.floor(Date.now() / 1000);

export const usernameIsValid = (name) => typeof name === "string" && /^[a-z0-9][a-z0-9_-]{1,31}$/.test(name);

export function isWithin(base, target) {
  const location = relative(base, target);
  return !isAbsolute(location) && location !== ".." && !location.startsWith(`..${sep}`);
}

export function openStore(directory, distDirectory) {
  if (!directory?.trim()) throw new Error("LOVE_SPACE_DATA_DIR must identify a private data directory.");
  const target = resolve(directory);
  if (distDirectory && isWithin(distDirectory, target)) throw new Error("The data directory must be outside the static build.");
  mkdirSync(target, { mode: 0o700, recursive: true });
  const canonical = realpathSync(target);
  if (distDirectory && isWithin(distDirectory, canonical)) throw new Error("The data directory must be outside the static build.");
  const path = join(canonical, "love-space.sqlite");
  for (const file of [path, path + "-wal", path + "-shm"]) {
    const existing = lstatSync(file, { throwIfNoEntry: false });
    if (existing && !existing.isFile()) throw new Error("Database paths must be regular files.");
  }
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true, allowExtension: false });
  db.exec(`
    PRAGMA busy_timeout = 2500;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS users (
      username TEXT PRIMARY KEY, display_name TEXT NOT NULL,
      salt BLOB NOT NULL, password_hash BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES users(username) ON DELETE CASCADE,
      created INTEGER NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(username, created);
    CREATE TABLE IF NOT EXISTS snapshot (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      revision INTEGER NOT NULL, content TEXT
    ) STRICT;
    INSERT OR IGNORE INTO snapshot (id, revision, content) VALUES (1, 0, NULL);
    CREATE TABLE IF NOT EXISTS photos (
      id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE,
      mime TEXT NOT NULL, size INTEGER NOT NULL, bytes BLOB NOT NULL
    ) STRICT;
  `);

  const findUser = db.prepare("SELECT * FROM users WHERE username = ?");
  const removeUserSessions = db.prepare("DELETE FROM sessions WHERE username = ?");
  const removeSession = db.prepare("DELETE FROM sessions WHERE token_hash = ?");
  const readSession = db.prepare(`
    SELECT users.username, display_name AS displayName
    FROM sessions JOIN users USING (username)
    WHERE token_hash = ? AND expires > ?
  `);
  const insertSession = db.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)");
  const clearExpired = db.prepare("DELETE FROM sessions WHERE expires <= ?");
  const limitSessions = db.prepare(`
    DELETE FROM sessions WHERE token_hash IN (
      SELECT token_hash FROM sessions WHERE username = ?
      ORDER BY created DESC, rowid DESC LIMIT -1 OFFSET 8
    )
  `);
  const upsertUser = db.prepare(`
    INSERT INTO users VALUES (?, ?, ?, ?)
    ON CONFLICT (username) DO UPDATE SET
      display_name = excluded.display_name, salt = excluded.salt, password_hash = excluded.password_hash
  `);
  const accountCount = db.prepare("SELECT COUNT(*) AS total FROM users");
  const selectSnapshot = db.prepare("SELECT revision, content FROM snapshot WHERE id = 1");
  const updateSnapshot = db.prepare(`
    UPDATE snapshot SET content = ?, revision = revision + 1 WHERE id = 1 AND revision = ?
    RETURNING revision
  `);
  const selectPhoto = db.prepare("SELECT mime, bytes FROM photos WHERE id = ?");
  const photoExists = db.prepare("SELECT 1 FROM photos WHERE id = ?");
  const findPhoto = db.prepare("SELECT id FROM photos WHERE digest = ?");
  const totalPhotos = db.prepare("SELECT COALESCE(SUM(size), 0) AS total FROM photos");
  const insertPhoto = db.prepare("INSERT INTO photos VALUES (?, ?, ?, ?, ?)");
  const dummySalt = randomBytes(16);
  const dummyKey = randomBytes(32);

  function transaction(action) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = action();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  return {
    sessionLifetime,
    close: () => db.close(),
    getUser: (token) => token ? (readSession.get(tokenDigest(token), nowSeconds()) ?? null) : null,
    revoke: (token) => { if (token) removeSession.run(tokenDigest(token)); },
    async signIn(username, password, priorToken) {
      const record = findUser.get(username);
      const key = await deriveKey(password, record?.salt ?? dummySalt, 32, scryptOptions);
      const equal = timingSafeEqual(key, record?.password_hash ?? dummyKey);
      if (!record || !equal) return null;
      return transaction(() => {
        const liveRecord = findUser.get(username);
        if (!liveRecord || !timingSafeEqual(liveRecord.password_hash, key)) return null;
        const created = nowSeconds();
        const token = randomBytes(32).toString("base64url");
        clearExpired.run(created);
        if (priorToken) removeSession.run(tokenDigest(priorToken));
        insertSession.run(tokenDigest(token), username, created, created + sessionLifetime);
        limitSessions.run(username);
        return { token, user: { username, displayName: liveRecord.display_name } };
      });
    },
    async setAccount(username, displayName, password) {
      const salt = randomBytes(16);
      const key = await deriveKey(password, salt, 32, scryptOptions);
      transaction(() => {
        if (!findUser.get(username) && accountCount.get().total >= 2) {
          throw new Error("Only two accounts can be provisioned.");
        }
        upsertUser.run(username, displayName, salt, key);
        removeUserSessions.run(username);
      });
    },
    readContent() {
      const row = selectSnapshot.get();
      return { content: row.content === null ? null : JSON.parse(row.content), revision: row.revision };
    },
    saveContent(content, revision) {
      return updateSnapshot.get(JSON.stringify(content), revision)?.revision;
    },
    backup(destination) {
      const absolute = resolve(destination);
      const target = join(realpathSync(dirname(absolute)), basename(absolute));
      if (distDirectory && isWithin(distDirectory, target)) throw new Error("Backups must be outside the static build.");
      if (lstatSync(target, { throwIfNoEntry: false })) throw new Error("Backup destination already exists.");
      db.prepare("VACUUM INTO ?").run(target);
      const copy = new DatabaseSync(target);
      try {
        // Restoring earlier content should never reactivate earlier login tokens.
        copy.exec("PRAGMA secure_delete = ON; DELETE FROM sessions;");
      } finally {
        copy.close();
      }
    },
    putPhoto(mime, bytes) {
      const digest = createHash("sha256").update(bytes).digest("hex");
      return transaction(() => {
        const existing = findPhoto.get(digest);
        if (existing) return existing.id;
        if (totalPhotos.get().total + bytes.length > maxMediaBytes) return null;
        const id = randomBytes(18).toString("base64url");
        insertPhoto.run(id, digest, mime, bytes.length, bytes);
        return id;
      });
    },
    getPhoto: (id) => selectPhoto.get(id),
    hasPhoto: (id) => Boolean(photoExists.get(id))
  };
}
