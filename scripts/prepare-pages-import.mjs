import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

const MiB = 1024 * 1024;
const maxPhoto = 12 * MiB;
const maxSnapshot = 2 * MiB;
const maxImport = 128 * MiB;
const neutralImage = "/icons/love-space-icon.svg";
const uploadedImage = `/api/photos/${"A".repeat(24)}`;
const collections = [
  "articles", "journalEntries", "memories", "events", "albums", "photos", "materialInbox",
  "messages", "occasions", "dailyMoods", "mailbox", "wishes", "timeCapsules", "quests"
];
const mediaFields = {
  config: "heroImage", photos: "url", albums: "coverUrl", articles: "cover",
  memories: "cover", events: "cover", occasions: "heroImage", materialInbox: "fileUrl"
};
const mandatoryMedia = new Set(["config", "photos", "albums", "articles", "memories"]);
const attachmentLinks = {
  linkedPhotoIds: "photos", evidencePhotoIds: "photos", linkedAlbumIds: "albums",
  linkedJournalIds: "journalEntries", evidenceJournalIds: "journalEntries",
  linkedMailboxIds: "mailbox", evidenceMailboxIds: "mailbox", linkedWishIds: "wishes",
  linkedQuestIds: "quests", eventId: "events", suggestedEventId: "events",
  albumId: "albums", coverPhotoId: "photos", completedMemoryId: "memories"
};
const extensionTypes = new Map([
  ["jpg", "jpeg"], ["jpeg", "jpeg"], ["png", "png"], ["gif", "gif"],
  ["webp", "webp"], ["avif", "avif"]
]);
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const list = (value) => Array.isArray(value) ? value : [];
const explicitlyPrivate = (row) => row.visibility === "private" || Boolean(row.isPrivate);
const privateJournal = (row) => explicitlyPrivate(row) || ["mine", "unsaid"].includes(row.category);
const idSet = (rows) => new Set(rows.map((row) => row.id));
const addIds = (set, ids) => list(ids).forEach((id) => set.add(id));

class ImportError extends Error {}

function parseBackup(path) {
  let backup;
  try {
    const info = statSync(path);
    if (!info.isFile() || info.size > maxImport) throw new ImportError("Input must be a JSON file up to 128 MiB.");
    const bytes = readFileSync(path);
    if (bytes.length > maxImport) throw new ImportError("Input exceeds 128 MiB.");
    backup = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("Could not read the input as UTF-8 JSON.");
  }
  if (!object(backup) || !object(backup.config)) throw new ImportError("The input lacks a backup configuration.");
  if (!collections.some((name) => Array.isArray(backup[name]))) {
    throw new ImportError("The input lacks backup record collections.");
  }

  const content = { config: backup.config };
  for (const name of collections) {
    if (!Object.hasOwn(backup, name)) continue;
    const rows = backup[name];
    if (!Array.isArray(rows) || rows.some((row) => !object(row) || typeof row.id !== "string" || !row.id)) {
      throw new ImportError("A record collection has an invalid entry or missing ID.");
    }
    if (idSet(rows).size !== rows.length) throw new ImportError("A record collection has duplicate IDs.");
    content[name] = rows;
  }
  delete content.config.password;
  delete content.config.inviteCode;
  return content;
}

function privateRecords(content) {
  const blocked = Object.fromEntries(collections.map((name) => [name, idSet(list(content[name]).filter(explicitlyPrivate))]));
  const journals = list(content.journalEntries).filter(privateJournal);
  const journalIds = blocked.journalEntries;
  const journalEvents = new Set(journals.flatMap((row) => [row.eventId, `event-journal-${row.id}`]).filter(Boolean));
  const journalArticleIds = new Set(journals.map((row) => row.id.replace(/^journal/, "article")));
  addIds(journalIds, journals.map((row) => row.id));
  for (const row of list(content.articles)) {
    // Older backups turn articles authored as "me" into personal journals.
    if ((!content.journalEntries && !["你", "我们"].includes(row.author)) ||
        journalArticleIds.has(row.id) ||
        journals.some((journal) => journal.body && row.content === journal.body && row.title === journal.title)) {
      blocked.articles.add(row.id);
    }
  }
  for (const [name, prefix] of [["albums", "album"], ["memories", "memory"], ["mailbox", "mailbox"], ["wishes", "wish"]]) {
    for (const row of list(content[name])) {
      if (blocked[name].has(row.id)) {
        blocked.events.add(row.eventId || `event-${prefix}-${row.id}`);
      }
    }
  }
  for (const row of list(content.events)) {
    const copiedDiary = journals.some((journal) => {
      const origin = object(row.editedFrom) ? row.editedFrom : row;
      const excerpt = typeof journal.body === "string" ? journal.body.slice(0, 96) : undefined;
      return origin.title === journal.title && origin.date === journal.date &&
        Boolean(row.summary) && [journal.aiSummary, excerpt].includes(row.summary);
    });
    if (journalEvents.has(row.id) || list(row.linkedJournalIds).some((id) => journalIds.has(id)) || copiedDiary) {
      blocked.events.add(row.id);
    }
  }
  for (const row of [...journals, ...list(content.events).filter((row) => blocked.events.has(row.id))]) {
    addIds(blocked.albums, row.linkedAlbumIds);
    addIds(blocked.photos, row.linkedPhotoIds);
  }
  for (const row of list(content.albums)) {
    if (blocked.events.has(row.eventId)) blocked.albums.add(row.id);
    if (blocked.albums.has(row.id) && row.coverPhotoId) blocked.photos.add(row.coverPhotoId);
  }
  for (const row of list(content.photos)) {
    if (blocked.events.has(row.eventId) || blocked.albums.has(row.albumId)) blocked.photos.add(row.id);
  }
  for (const name of ["materialInbox", "mailbox", "wishes", "quests"]) {
    for (const row of list(content[name])) {
      if (blocked.events.has(row.eventId) || blocked.events.has(row.suggestedEventId)) blocked[name].add(row.id);
    }
  }
  return blocked;
}

function legacyPath(value) {
  if (!/^\/love-photo(?:s|-thumbs)(?:\/|$)/i.test(value)) return null;
  const segments = value.split("/").slice(2);
  if (!/^\/love-photo(?:s|-thumbs)\//.test(value) || value.length > 1024 ||
      !segments.length || segments.some((part) => !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(part) ||
      part.endsWith(".") || /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(part))) {
    throw new ImportError("unsafePaths");
  }
  return segments;
}

function withinDirectory(root, value) {
  const pathFromRoot = relative(root, value);
  return pathFromRoot !== ".." && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot);
}

function checkedFile(root, folders) {
  let current = root;
  for (const segment of folders) {
    current = join(current, segment);
    const info = lstatSync(current);
    if (info.isSymbolicLink()) throw new ImportError("unsafePaths");
  }
  const resolved = realpathSync(current);
  if (!withinDirectory(root, resolved)) {
    throw new ImportError("unsafePaths");
  }
  const info = statSync(resolved);
  if (!info.isFile()) throw new ImportError("missingImages");
  if (info.size > maxPhoto) throw new ImportError("oversizedImages");
  return readFileSync(resolved);
}

function supportedImage(bytes, type) {
  const ascii = (start, end) => bytes.toString("ascii", start, end);
  if (type === "jpeg") {
    return bytes.length >= 8 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 &&
      bytes.at(-2) === 255 && bytes.at(-1) === 217;
  }
  if (type === "png") {
    return bytes.length >= 45 && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) &&
      bytes.readUInt32BE(8) === 13 && ascii(12, 16) === "IHDR" &&
      bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0 && ascii(bytes.length - 8, bytes.length - 4) === "IEND";
  }
  if (type === "gif") {
    return bytes.length > 13 && ["GIF87a", "GIF89a"].includes(ascii(0, 6)) &&
      bytes.readUInt16LE(6) > 0 && bytes.readUInt16LE(8) > 0 && bytes.at(-1) === 0x3b;
  }
  if (type === "webp") {
    return bytes.length >= 20 && ascii(0, 4) === "RIFF" && bytes.readUInt32LE(4) + 8 === bytes.length &&
      ascii(8, 12) === "WEBP" && ["VP8 ", "VP8L", "VP8X"].includes(ascii(12, 16));
  }
  if (type === "avif" && bytes.length >= 16 && ascii(4, 8) === "ftyp") {
    const end = bytes.readUInt32BE(0);
    if (end < 16 || end > bytes.length || end % 4) return false;
    for (let offset = 8; offset < end; offset += 4) {
      if (offset !== 12 && ["avif", "avis"].includes(ascii(offset, offset + 4))) return true;
    }
  }
  return false;
}

function readImage(root, value) {
  const segments = legacyPath(value);
  let bytes;
  let type;
  if (segments) {
    type = extensionTypes.get(segments.at(-1).split(".").at(-1).toLowerCase());
    if (!type) throw new ImportError("unsupportedImages");
    try {
      bytes = checkedFile(root, ["love-photos", ...segments]);
    } catch (error) {
      if (error instanceof ImportError) throw error;
      throw new ImportError(error.code === "ENOENT" || error.code === "ENOTDIR" ? "missingImages" : "unreadableImages");
    }
  } else {
    const match = /^data:image\/(jpeg|png|webp|gif|avif);base64,/i.exec(value);
    if (!match) return null;
    type = match[1].toLowerCase();
    const base64 = value.slice(match[0].length);
    if (base64.length > maxPhoto / 3 * 4) throw new ImportError("oversizedImages");
    if (base64.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      throw new ImportError("invalidImages");
    }
    bytes = Buffer.from(base64, "base64");
  }
  if (bytes.length > maxPhoto) throw new ImportError("oversizedImages");
  if (!supportedImage(bytes, type)) throw new ImportError("invalidImages");
  return { bytes, type, hash: createHash("sha256").update(bytes).digest("hex") };
}

function mediaKey(value) {
  return value.replace(/^\/love-photo-thumbs\//, "/love-photos/");
}

function withoutPrivateMedia(content, root, blocked, omissions) {
  const protectedKeys = new Set();
  const protectedHashes = new Set();
  for (const [name, key] of Object.entries(mediaFields)) {
    for (const row of list(content[name])) {
      if (!blocked[name].has(row.id) || typeof row[key] !== "string" || row[key] === neutralImage) continue;
      const reference = mediaKey(row[key]);
      if (protectedKeys.has(reference)) continue;
      protectedKeys.add(reference);
      try {
        const image = readImage(root, reference);
        if (image) protectedHashes.add(image.hash);
      } catch (error) {
        if (!(error instanceof ImportError)) throw error;
        // Unavailable private images still block every identical path reference.
      }
      try {
        const segments = legacyPath(reference);
        if (segments) {
          const thumb = checkedFile(root, ["love-photo-thumbs", ...segments]);
          if (thumb.length <= maxPhoto) protectedHashes.add(createHash("sha256").update(thumb).digest("hex"));
        }
      } catch (error) {
        if (!(error instanceof ImportError) && !["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(error.code)) {
          throw error;
        }
      }
    }
  }

  const resolved = new Map();
  const photosByHash = new Map();
  const failures = {};
  const wireImages = new WeakMap();
  let encodedBytes = 0;

  const prepare = (value) => {
    const key = mediaKey(value);
    if (protectedKeys.has(key)) return { protected: true };
    if (resolved.has(key)) return resolved.get(key);
    let result;
    try {
      const image = readImage(root, value);
      if (image && protectedHashes.has(image.hash)) {
        result = { protected: true };
      } else if (image) {
        if (!photosByHash.has(image.hash)) {
          photosByHash.set(image.hash, {
            url: `data:image/${image.type};base64,${image.bytes.toString("base64")}`,
            bytes: image.bytes.length
          });
        }
        result = photosByHash.get(image.hash);
      } else {
        result = {};
      }
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
      failures[error.message] = (failures[error.message] ?? 0) + 1;
      result = {};
    }
    resolved.set(key, result);
    return result;
  };

  for (const [name, key] of Object.entries(mediaFields)) {
    const rows = name === "config" ? [content.config] : list(content[name]);
    for (const row of rows) {
      if (blocked[name]?.has(row.id)) continue;
      const value = row[key];
      if (name === "materialInbox" && (row.kind === "voice" || /^audio\//i.test(row.mimeType ?? "") ||
          (typeof value === "string" && /^data:audio\//i.test(value)))) {
        blocked.materialInbox.add(row.id);
        omissions.voiceAttachments += 1;
        continue;
      }
      if (value === neutralImage || value == null || value === "") continue;
      const image = typeof value === "string" ? prepare(value) : {};
      if (image.url) {
        encodedBytes += image.url.length;
        if (encodedBytes > maxImport) throw new ImportError("Portable backup would exceed 128 MiB.");
        row[key] = image.url;
        wireImages.set(row, key);
      } else {
        if (image.protected) {
          omissions.protectedMediaReferences += 1;
          if (name === "photos" || name === "materialInbox") blocked[name].add(row.id);
        } else {
          omissions.unsupportedMediaReferences += 1;
        }
        if (mandatoryMedia.has(name)) row[key] = neutralImage;
        else delete row[key];
      }
    }
  }
  if (Object.keys(failures).length) throw new ImportError(`Local image preflight failed. ${JSON.stringify(failures)}`);
  return {
    wireImages,
    imagesToUpload: photosByHash.size,
    imageBytes: [...photosByHash.values()].reduce((sum, photo) => sum + photo.bytes, 0)
  };
}

function pruneRecords(content, blocked) {
  const removed = {};
  for (const name of collections) {
    if (!content[name]) continue;
    const survivors = content[name].filter((row) => !blocked[name].has(row.id));
    removed[name] = content[name].length - survivors.length;
    content[name] = survivors;
    for (const row of survivors) {
      for (const [key, referencedCollection] of Object.entries(attachmentLinks)) {
        const ids = blocked[referencedCollection];
        if (Array.isArray(row[key])) row[key] = row[key].filter((id) => !ids.has(id));
        else if (ids.has(row[key])) delete row[key];
      }
    }
  }
  return removed;
}

function validateRemainingFields(content, wireImages) {
  const pending = [[content, 0]];
  while (pending.length) {
    const [record, depth] = pending.pop();
    if (depth > 63) throw new ImportError("Backup exceeds the maximum nesting depth.");
    for (const [key, value] of Object.entries(record)) {
      if (typeof value === "string" && wireImages.get(record) !== key &&
          (/^\s*data:/i.test(value) || (key === "href" && /^\s*(?:[a-z][a-z+.-]*:|\/\/)/i.test(value)))) {
        throw new ImportError("Backup has an unsupported embedded attachment or external link outside a media field.");
      }
      if (value !== null && typeof value === "object") pending.push([value, depth + 1]);
    }
  }
}

function main(args) {
  if (args.length !== 3) {
    throw new ImportError("Usage: node scripts/prepare-pages-import.mjs <local-backup.json> <public-root> <new-output.json>");
  }
  const [input, publicRoot, output] = args.map((value) => resolve(value));
  let root;
  let outputDirectory;
  try {
    root = realpathSync(publicRoot);
    if (!statSync(root).isDirectory()) throw new Error();
  } catch {
    throw new ImportError("The requested public root is not a readable directory.");
  }
  try {
    outputDirectory = realpathSync(dirname(output));
  } catch {
    throw new ImportError("The output directory must already exist.");
  }
  if (withinDirectory(root, outputDirectory)) {
    throw new ImportError("The output must remain outside the public directory.");
  }
  const content = parseBackup(input);
  const blocked = privateRecords(content);
  const omissions = { voiceAttachments: 0, protectedMediaReferences: 0, unsupportedMediaReferences: 0 };
  const media = withoutPrivateMedia(content, root, blocked, omissions);
  const removed = pruneRecords(content, blocked);
  validateRemainingFields(content, media.wireImages);

  const anticipated = JSON.stringify({ content, revision: Number.MAX_SAFE_INTEGER }, function (key, value) {
    return media.wireImages.get(this) === key ? uploadedImage : value;
  });
  const snapshotBytes = Buffer.byteLength(anticipated);
  if (snapshotBytes > maxSnapshot) throw new ImportError(`Snapshot after photo upload exceeds 2 MiB (${snapshotBytes} bytes).`);
  const portable = JSON.stringify(content);
  const portableBytes = Buffer.byteLength(portable);
  if (portableBytes > maxImport) throw new ImportError("Portable backup exceeds 128 MiB.");
  try {
    writeFileSync(output, portable, { encoding: "utf8", flag: "wx", mode: 0o600 });
  } catch (error) {
    throw new ImportError(error.code === "EEXIST" ? "Output already exists. Choose a new path." : "Could not create the output file.");
  }
  const kept = Object.fromEntries(collections.filter((name) => content[name]).map((name) => [name, content[name].length]));
  console.log(JSON.stringify({
    kept, removed, omissions, imagesToUpload: media.imagesToUpload,
    imageBytes: media.imageBytes, snapshotBytes, portableBytes
  }));
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof ImportError ? error.message : "Import preparation failed.");
  process.exitCode = 1;
}
