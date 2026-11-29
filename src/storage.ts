import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cityGeoDefaults, realPhotoAlbums, realPhotoAssets, seedContent, seedCustomization } from "./content";
import type {
  Article,
  CoupleContent,
  DailyMood,
  JournalEntry,
  MailboxLetter,
  MaterialInboxItem,
  Memory,
  MemoryAlbum,
  MemoryEvent,
  MemoryEventKind,
  MoodKey,
  Occasion,
  Photo,
  Quest,
  TimeCapsule,
  Wish
} from "./content";

const STORAGE_KEY = "love-space-content-v8";
const BACKUP_KEY = "love-space-backup-v1";
const LEGACY_KEYS = [
  "love-space-content-v7",
  "love-space-content-v6",
  "love-space-content-v5",
  "love-space-content-v4",
  "love-space-content-v3",
  "love-space-content-v2",
  "couple-space-content-v1"
];
const SNAPSHOT_TABLE = "love_space_snapshots";

const todayKey = () => new Date().toISOString().slice(0, 10);

export type BackupSnapshot = {
  id: string;
  title: string;
  createdAt: string;
  source: "manual" | "auto";
  summary: string;
  content: CoupleContent;
};

const unique = <T,>(items: Array<T | undefined | null>): T[] =>
  Array.from(new Set(items.filter((item): item is T => item !== undefined && item !== null)));

const normalizeDate = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : todayKey());

const realPhotoPool = Object.values(realPhotoAssets);

const normalizeImageUrl = (value: string | undefined, fallback: string, index = 0) => {
  if (!value || value.includes("images.unsplash.com")) {
    return fallback || realPhotoPool[index % realPhotoPool.length] || seedContent.config.heroImage;
  }
  return value;
};

const hasBrokenPlaceholderText = (value?: string) => !value?.trim() || /\?{2,}/.test(value);

const extractPhotoNumber = (value: string, fallbackIndex: number) => {
  const match = value.match(/(?:^|[\s_-])(\d{1,4})(?:\D*)$/);
  const token = match?.[1];
  return token ? Number.parseInt(token, 10) : fallbackIndex + 1;
};

const repairPhotoCopy = (
  value: string | undefined,
  context: {
    title: string;
    location?: string;
    albumTitle?: string;
    index: number;
    kind: "caption" | "story";
  }
) => {
  if (!hasBrokenPlaceholderText(value)) {
    return value?.trim() ?? "";
  }

  const subject = (context.albumTitle || context.location || context.title).replace(/\s+\d{1,4}$/, "").trim() || "\u8fd9\u6bb5\u56de\u5fc6";
  const photoNumber = extractPhotoNumber(context.title, context.index);

  if (context.kind === "story") {
    return `\u8fd9\u662f${subject}\u91cc\u88ab\u7559\u4e0b\u7684\u7b2c ${photoNumber} \u5f20\u753b\u9762\uff0c\u5148\u628a\u5f53\u65f6\u7684\u7ec6\u8282\u653e\u5728\u8fd9\u91cc\u3002`;
  }

  return `${subject}\u7684\u7b2c ${photoNumber} \u5f20\u7167\u7247\uff0c\u753b\u9762\u5df2\u5165\u5e93\uff0c\u7b49\u5f85\u8865\u4e0a\u66f4\u5177\u4f53\u7684\u6545\u4e8b\u3002`;
};

const realPhotoDefaults: Photo[] = realPhotoAlbums.flatMap((album) =>
  album.photos.map((photo) => ({
    ...photo,
    category: photo.category as Photo["category"],
    linkedMood: photo.linkedMood as MoodKey,
    archiveTags: [...photo.archiveTags]
  }))
);

const realAlbumDefaults: MemoryAlbum[] = realPhotoAlbums.map((album) => ({
  id: album.id,
  title: album.title,
  date: album.date,
  city: album.city,
  coverUrl: album.coverUrl,
  coverPhotoId: album.coverPhotoId,
  photoCount: album.photoCount,
  tags: [...album.tags],
  summary: album.summary,
  chapterTitles: [...album.chapterTitles],
  eventId: album.eventId,
  pinned: album.id === seedCustomization.curatedTrail?.albumId
}));

const realPhotoIds = new Set(realPhotoDefaults.map((photo) => photo.id));
const realAlbumIds = new Set(realAlbumDefaults.map((album) => album.id));
const seedOnlyPhotoIds = new Set(seedContent.photos.map((photo) => photo.id));
const seedOnlyAlbumIds = new Set(seedContent.albums.map((album) => album.id).filter((id) => !realAlbumIds.has(id)));

const realAlbumById: Map<string, (typeof realPhotoAlbums)[number]> = new Map(realPhotoAlbums.map((album) => [album.id, album]));
const firstPhotoId = (albumId: string) => realAlbumById.get(albumId)?.coverPhotoId ?? "";

const legacyPhotoIdMap = Object.fromEntries(Object.entries(seedCustomization.legacyPhotoAlbumIds ?? {})
  .map(([photoId, albumId]) => [photoId, firstPhotoId(albumId)]));
const legacyAlbumIdMap = seedCustomization.legacyAlbumIds ?? {};

const mapPhotoIds = (ids: string[]) => unique(ids.map((id) => legacyPhotoIdMap[id] || id).filter(Boolean));
const mapAlbumIds = (ids: string[]) =>
  unique(ids.map((id) => legacyAlbumIdMap[id] || id).filter((id) => !seedOnlyAlbumIds.has(id)));

const normalizeCityName = (value?: string) => {
  const text = value?.trim();
  if (!text) {
    return "日常";
  }
  const knownCity = Object.keys(cityGeoDefaults).find((city) => text.includes(city));
  if (knownCity) {
    return knownCity;
  }
  return text.split(/[·,，、\s/|_-]+/).filter(Boolean)[0] ?? text;
};

const moodFromText = (value?: string): MoodKey => {
  if (/想|念/.test(value ?? "")) {
    return "miss";
  }
  if (/抱|安慰/.test(value ?? "")) {
    return "hug";
  }
  if (/累|疲|委屈|难过/.test(value ?? "")) {
    return "tired";
  }
  if (/期待|计划|约|愿望/.test(value ?? "")) {
    return "expecting";
  }
  return "happy";
};

const kindFromText = (value?: string): MemoryEventKind => {
  const text = value ?? "";
  if (/旅行|路上|城市|散步|跨年/.test(text)) {
    return "trip";
  }
  if (/吃|饭|火锅|餐|烤肉/.test(text)) {
    return "meal";
  }
  if (/纪念|生日|节日|新年/.test(text)) {
    return "festival";
  }
  if (/抱|委屈|安慰|和好/.test(text)) {
    return "comfort";
  }
  if (/愿望|计划|下次|约定/.test(text)) {
    return "promise";
  }
  if (/第一次|见面/.test(text)) {
    return "date";
  }
  return "daily";
};

const normalizeConfig = (content: Partial<CoupleContent>) => {
  const config = {
    ...seedContent.config,
    ...content.config
  };

  if (config.startDate === seedCustomization.legacyStartDate) {
    config.startDate = seedContent.config.startDate;
  }
  const dateToken = config.startDate.replaceAll("-", "").slice(0, 8) || "00000000";
  config.myNickname = config.myNickname?.trim() || "我";
  config.partnerNickname = config.partnerNickname?.trim() || "TA";
  config.relationshipTitle = config.relationshipTitle?.trim() || "恋人";
  config.coupleSpaceId = config.coupleSpaceId?.trim() || `local-love-space-${dateToken}`;
  config.inviteCode = config.inviteCode?.trim() || `LOVE-${dateToken.slice(4) || "0000"}`;
  config.bindingStatus = config.bindingStatus ?? "solo";
  config.subscriptionTier = config.subscriptionTier ?? "free";
  config.privacyLockEnabled = config.privacyLockEnabled ?? true;
  config.cloudSyncEnabled = config.cloudSyncEnabled ?? false;
  config.heroImage = normalizeImageUrl(config.heroImage, seedContent.config.heroImage, 0);

  return config;
};

const normalizeOccasions = (occasions: Occasion[] | undefined): Occasion[] => {
  const stored = Array.isArray(occasions) ? occasions : [];
  const defaults = seedContent.occasions;
  const merged = defaults.map((defaultOccasion) => ({
    ...defaultOccasion,
    ...(stored.find((occasion) => occasion.id === defaultOccasion.id) ?? {})
  }));
  const extra = stored.filter((occasion) => !defaults.some((defaultOccasion) => defaultOccasion.id === occasion.id));
  return [...merged, ...extra.filter((occasion) => occasion.id !== "occasion-trip")].map((occasion, index) => ({
    ...occasion,
    heroImage: normalizeImageUrl(occasion.heroImage, defaults[index % defaults.length]?.heroImage ?? seedContent.config.heroImage, index)
  }));
};

const normalizePhotos = (photos: Photo[] | undefined): Photo[] => {
  const stored = Array.isArray(photos) ? photos : [];
  const storedById = new Map(stored.map((photo) => [photo.id, photo]));
  const normalizePhoto = (photo: Photo, index: number, fallback?: Photo): Photo => {
    const photoTitle = photo.title || fallback?.title || `photo-${index}`;
    const photoLocation = photo.location ?? fallback?.location;
    const albumTitle = photo.albumId ? realAlbumById.get(photo.albumId)?.title : undefined;

    return {
      ...photo,
      id: photo.id || `photo-${index}`,
      title: photo.title || fallback?.title || "未命名照片",
      caption: repairPhotoCopy(photo.caption || photo.story || fallback?.caption, {
        title: photoTitle,
        location: photoLocation,
        albumTitle,
        index,
        kind: "caption"
      }),
      date: normalizeDate(photo.date || fallback?.date),
      url: normalizeImageUrl(photo.url, fallback?.url || seedContent.config.heroImage, index),
      category: photo.category ?? fallback?.category ?? "普通日子",
      location: photo.location ?? fallback?.location ?? "我们的世界",
      story: repairPhotoCopy(photo.story ?? photo.caption ?? fallback?.story, {
        title: photoTitle,
        location: photoLocation,
        albumTitle,
        index,
        kind: "story"
      }),
      uploader: photo.uploader ?? "我们",
      linkedMood: photo.linkedMood ?? fallback?.linkedMood ?? "happy",
      albumId: photo.albumId || undefined,
      eventId: photo.eventId || undefined,
      archiveTags: Array.isArray(photo.archiveTags) ? photo.archiveTags : fallback?.archiveTags ?? [photo.category ?? "普通日子"]
    };
  };
  const realPhotos = realPhotoDefaults.map((photo, index) => normalizePhoto({
    ...photo,
    ...(storedById.get(photo.id) ?? {}),
    id: photo.id,
    url: photo.url,
    albumId: photo.albumId,
    eventId: photo.eventId
  }, index, photo));
  const extras = stored
    .filter((photo) => !realPhotoIds.has(photo.id) && !seedOnlyPhotoIds.has(photo.id))
    .map((photo, index) => normalizePhoto(photo, realPhotos.length + index, seedContent.photos[index % seedContent.photos.length]));
  return [...realPhotos, ...extras];
};

const normalizeMaterialInbox = (items: MaterialInboxItem[] | undefined): MaterialInboxItem[] =>
  (Array.isArray(items) ? items : seedContent.materialInbox).map((item, index) => ({
    ...item,
    id: item.id || `material-${index}`,
    kind: item.kind ?? "text",
    status: item.status ?? "inbox",
    title: item.title || item.sourceName || "未命名素材",
    body: item.body || item.transcript || "",
    date: normalizeDate(item.date),
    createdAt: item.createdAt || new Date().toISOString(),
    sourceName: item.sourceName || undefined,
    fileUrl: item.fileUrl ? normalizeImageUrl(item.fileUrl, realPhotoPool[index % realPhotoPool.length] ?? seedContent.config.heroImage, index) : undefined,
    mimeType: item.mimeType || undefined,
    transcript: item.transcript || undefined,
    tags: Array.isArray(item.tags) ? item.tags : ["待整理"],
    suggestedEventId: item.suggestedEventId || undefined
  }));

const normalizeAlbumGeo = (album: MemoryAlbum): MemoryAlbum => {
  const city = normalizeCityName(album.city);
  const defaults = cityGeoDefaults[city] ?? cityGeoDefaults["日常"] ?? {
    country: "我们的世界",
    province: "普通日子",
    city,
    lat: 0,
    lng: 0,
    mapNote: "这座城市还在等更多记录。",
    x: 50,
    y: 50,
    shortLabel: city.slice(0, 2) || "NA"
  };
  return {
    ...album,
    country: album.country || defaults.country,
    province: album.province || defaults.province,
    city: album.city || city,
    lat: Number.isFinite(album.lat) ? album.lat : defaults.lat,
    lng: Number.isFinite(album.lng) ? album.lng : defaults.lng,
    mapNote: album.mapNote || defaults.mapNote
  };
};

const buildAlbumId = (photo: Photo) => {
  const location = (photo.location || photo.category || "我们的相册").trim();
  const yearMonth = /^\d{4}-\d{2}/.test(photo.date) ? photo.date.slice(0, 7) : "unknown";
  const category = photo.category ?? "普通日子";
  const key = `${location}-${yearMonth}-${category}`;
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return `album-auto-${yearMonth}-${hash.toString(36)}`;
};

const buildAlbumTitle = (photo: Photo) => {
  const location = (photo.location || "").trim();
  const yearMonth = /^\d{4}-\d{2}/.test(photo.date) ? photo.date.slice(0, 7).replace("-", "") : "";
  if (location && yearMonth) {
    return `${location}${yearMonth}`;
  }
  return location || photo.category || "我们的相册";
};

const normalizeAlbums = (
  albums: MemoryAlbum[] | undefined,
  photos: Photo[],
  options: { generateFromPhotos: boolean; useSeedAlbums: boolean }
): MemoryAlbum[] => {
  const stored = Array.isArray(albums) ? albums : [];
  const storedById = new Map(stored.map((album) => [album.id, album]));
  const normalizeAlbum = (album: MemoryAlbum, index: number, fallback?: MemoryAlbum): MemoryAlbum =>
    normalizeAlbumGeo({
      ...album,
      id: album.id,
      title: album.title || fallback?.title || "Untitled album",
      date: normalizeDate(album.date || fallback?.date),
      coverUrl: normalizeImageUrl(
        album.coverUrl,
        fallback?.coverUrl ?? realAlbumDefaults[index % realAlbumDefaults.length]?.coverUrl ?? seedContent.config.heroImage,
        index
      ),
      coverPhotoId: album.coverPhotoId || fallback?.coverPhotoId || undefined,
      photoCount: Number.isFinite(album.photoCount) ? Math.max(0, album.photoCount) : fallback?.photoCount ?? 0,
      tags: Array.isArray(album.tags) ? album.tags : fallback?.tags ?? [],
      chapterTitles: Array.isArray(album.chapterTitles) ? album.chapterTitles : fallback?.chapterTitles ?? [],
      eventId: album.eventId || fallback?.eventId || undefined
    });
  const realAlbums = realAlbumDefaults.map((album, index) =>
    normalizeAlbum(
      {
        ...album,
        ...(storedById.get(album.id) ?? {}),
        id: album.id,
        coverUrl: album.coverUrl,
        coverPhotoId: album.coverPhotoId,
        photoCount: album.photoCount,
        eventId: album.eventId
      },
      index,
      album
    )
  );
  const extras = stored
    .filter((album) => !realAlbumIds.has(album.id) && !seedOnlyAlbumIds.has(album.id))
    .map((album, index) => normalizeAlbum(album, realAlbums.length + index));
  const existingIds = new Set([...realAlbums, ...extras].map((album) => album.id));
  const generated = new Map<string, Photo[]>();

  for (const photo of photos) {
    if (photo.albumId && existingIds.has(photo.albumId)) {
      continue;
    }
    if (!options.generateFromPhotos && !photo.albumId) {
      continue;
    }
    const albumId = photo.albumId || buildAlbumId(photo);
    if (existingIds.has(albumId)) {
      continue;
    }
    generated.set(albumId, [...(generated.get(albumId) ?? []), photo]);
  }

  const generatedAlbums: MemoryAlbum[] = Array.from(generated.entries()).flatMap(([albumId, group]) => {
    const firstPhoto = group[0];
    if (!firstPhoto) {
      return [];
    }
    const tags = unique(group.flatMap((photo) => [photo.category ?? "普通日子", ...(photo.archiveTags ?? [])])).slice(0, 4);
    return [{
      id: albumId,
      title: buildAlbumTitle(firstPhoto),
      date: firstPhoto.date,
      city: firstPhoto.location || firstPhoto.category || "我们的世界",
      coverUrl: firstPhoto.url,
      coverPhotoId: firstPhoto.id,
      photoCount: group.length,
      tags,
      summary: firstPhoto.story || firstPhoto.caption || "这一天也被放进了我们的记忆档案馆。",
      chapterTitles: ["那天", "一起", "后来"]
    }];
  });

  return [
    ...realAlbums,
    ...extras,
    ...generatedAlbums.map((album, index) => normalizeAlbum(album, realAlbums.length + extras.length + index))
  ];
};

const attachAlbumIds = (photos: Photo[], albums: MemoryAlbum[], autoAttach: boolean) => {
  const albumIds = new Set(albums.map((album) => album.id));
  return photos.map((photo) => {
    if (photo.albumId && albumIds.has(photo.albumId)) {
      return photo;
    }
    if (!autoAttach) {
      return photo.albumId ? { ...photo, albumId: undefined } : photo;
    }
    const autoId = buildAlbumId(photo);
    return albumIds.has(autoId) ? { ...photo, albumId: autoId } : photo;
  });
};

const normalizeMemories = (memories: Memory[] | undefined): Memory[] => {
  const normalized = Array.isArray(memories) ? memories : seedContent.memories;
  const firstMemory = seedCustomization.firstMemory;
  return normalized.map((memory, index) => {
    const correction = firstMemory && memory.id === firstMemory.id && memory.date === firstMemory.legacyDate ? firstMemory : undefined;
    return {
      ...memory,
      id: memory.id || `memory-${index}`,
      date: correction?.date ?? normalizeDate(memory.date),
      title: correction?.title ?? (memory.title || "未命名故事"),
      body: memory.body || "",
      cover: normalizeImageUrl(memory.cover, seedContent.memories[index % seedContent.memories.length]?.cover ?? seedContent.config.heroImage, index)
    };
  });
};

const articleToJournalEntry = (article: Article): JournalEntry => ({
  id: article.id.replace(/^article/, "journal"),
  category: article.author === "你" ? "yours" : article.author === "我们" ? "together" : "mine",
  author: article.author || "我们",
  date: normalizeDate(article.date),
  mood: moodFromText(`${article.mood} ${article.title} ${article.subtitle}`),
  title: article.title,
  body: article.content,
  tags: unique([article.mood, "旧日记"]),
  linkedPhotoIds: [],
  linkedAlbumIds: [],
  eventId: undefined,
  prompt: article.subtitle || "这一天最想留下什么？",
  weather: "",
  isPrivate: false,
  visibility: "shared",
  aiSummary: article.subtitle
});

const normalizeJournalEntries = (items: JournalEntry[] | undefined, articles: Article[] | undefined): JournalEntry[] => {
  const source = Array.isArray(items)
    ? items
    : Array.isArray(articles) && articles.length > 0
      ? articles.map(articleToJournalEntry)
      : seedContent.journalEntries;

  return source.map((entry, index) => {
    const fallback = seedContent.journalEntries[index % seedContent.journalEntries.length];
    return {
      ...entry,
      id: entry.id || `journal-${index}`,
      category: entry.category ?? fallback?.category ?? "together",
      author: entry.author || fallback?.author || "我们",
      date: normalizeDate(entry.date || fallback?.date),
      mood: entry.mood ?? fallback?.mood ?? "happy",
      title: entry.title || fallback?.title || "未命名日记",
      body: entry.body || "",
      tags: Array.isArray(entry.tags) ? entry.tags : fallback?.tags ?? [],
      linkedPhotoIds: mapPhotoIds(Array.isArray(entry.linkedPhotoIds) ? entry.linkedPhotoIds : []),
      linkedAlbumIds: mapAlbumIds(Array.isArray(entry.linkedAlbumIds) ? entry.linkedAlbumIds : []),
      eventId: entry.eventId || undefined,
      prompt: entry.prompt || fallback?.prompt || "今天最想告诉对方什么？",
      weather: entry.weather || "",
      isPrivate: Boolean(entry.isPrivate),
      visibility: entry.visibility ?? (entry.isPrivate || entry.category === "mine" || entry.category === "unsaid" ? "private" : "shared"),
      aiSummary: entry.aiSummary
    };
  });
};

const normalizeMailbox = (items: MailboxLetter[] | undefined, legacyMessages: CoupleContent["messages"] | undefined): MailboxLetter[] => {
  const source: MailboxLetter[] = Array.isArray(items)
    ? items
    : Array.isArray(legacyMessages) && legacyMessages.length > 0
      ? legacyMessages.map((message) => ({
          id: message.id.replace("message", "mailbox"),
          author: message.author,
          body: message.body,
          date: message.date,
          replies: []
        }))
      : seedContent.mailbox;

  return source.map((letter, index) => ({
    ...letter,
    id: letter.id || `mailbox-${index}`,
    author: letter.author || "我们",
    body: letter.body || "",
    date: normalizeDate(letter.date),
    readAt: letter.readAt,
    pinned: Boolean(letter.pinned),
    eventId: letter.eventId || undefined,
    replies: Array.isArray(letter.replies) ? letter.replies : [],
    visibility: letter.visibility ?? "letter",
    recipient: letter.recipient || "对方"
  }));
};

const normalizeWishes = (items: Wish[] | undefined): Wish[] =>
  (Array.isArray(items) ? items : seedContent.wishes).map((wish, index) => ({
    ...wish,
    id: wish.id || `wish-${index}`,
    title: wish.title || "未命名愿望",
    category: wish.category ?? "life",
    status: wish.status ?? "want",
    targetDate: normalizeDate(wish.targetDate),
    note: wish.note || "",
    completedMemoryId: wish.completedMemoryId,
    eventId: wish.eventId || undefined,
    evidencePhotoIds: mapPhotoIds(Array.isArray(wish.evidencePhotoIds) ? wish.evidencePhotoIds : []),
    evidenceJournalIds: Array.isArray(wish.evidenceJournalIds) ? wish.evidenceJournalIds : [],
    evidenceMailboxIds: Array.isArray(wish.evidenceMailboxIds) ? wish.evidenceMailboxIds : []
  }));

const normalizeTimeCapsules = (items: TimeCapsule[] | undefined): TimeCapsule[] =>
  (Array.isArray(items) ? items : seedContent.timeCapsules).map((capsule, index) => ({
    ...capsule,
    id: capsule.id || `capsule-${index}`,
    title: capsule.title || "未命名胶囊",
    author: capsule.author || "我们",
    body: capsule.body || "",
    openDate: normalizeDate(capsule.openDate),
    createdAt: normalizeDate(capsule.createdAt),
    opened: Boolean(capsule.opened)
  }));

const normalizeQuests = (items: Quest[] | undefined): Quest[] =>
  (Array.isArray(items) ? items : seedContent.quests).map((quest, index) => ({
    ...quest,
    id: quest.id || `quest-${index}`,
    title: quest.title || "未命名任务",
    body: quest.body || "",
    status: quest.status ?? "todo",
    completedAt: quest.completedAt,
    proof: quest.proof,
    eventId: quest.eventId || undefined,
    evidencePhotoIds: mapPhotoIds(Array.isArray(quest.evidencePhotoIds) ? quest.evidencePhotoIds : []),
    evidenceJournalIds: Array.isArray(quest.evidenceJournalIds) ? quest.evidenceJournalIds : []
  }));

const normalizeEvent = (event: MemoryEvent, index: number): MemoryEvent => ({
    ...event,
    id: event.id || `event-${index}`,
    kind: event.kind ?? kindFromText(`${event.title} ${event.summary} ${event.tags?.join(" ")}`),
    title: event.title || "未命名事件",
    date: normalizeDate(event.date),
    summary: event.editedFrom ? event.summary ?? "" : event.summary || "这一天已经被放进事件档案。",
    city: event.city ? normalizeCityName(event.city) : event.location ? normalizeCityName(event.location) : undefined,
    location: event.location,
    cover: normalizeImageUrl(event.cover, seedContent.events[index % seedContent.events.length]?.cover ?? seedContent.config.heroImage, index),
    mood: event.mood,
    author: event.author || "我们",
    tags: Array.isArray(event.tags) ? event.tags : [],
    linkedPhotoIds: mapPhotoIds(Array.isArray(event.linkedPhotoIds) ? event.linkedPhotoIds : []),
    linkedAlbumIds: mapAlbumIds(Array.isArray(event.linkedAlbumIds) ? event.linkedAlbumIds : []),
    linkedJournalIds: Array.isArray(event.linkedJournalIds) ? event.linkedJournalIds : [],
    linkedMailboxIds: Array.isArray(event.linkedMailboxIds) ? event.linkedMailboxIds : [],
    linkedWishIds: Array.isArray(event.linkedWishIds) ? event.linkedWishIds : [],
    linkedQuestIds: Array.isArray(event.linkedQuestIds) ? event.linkedQuestIds : [],
    pinned: Boolean(event.pinned),
    visibility: event.visibility ?? "shared",
    collaborators: Array.isArray(event.collaborators) ? event.collaborators : ["我", "对方"],
    confirmation: event.confirmation && typeof event.confirmation === "object" ? event.confirmation : {},
    createdAt: normalizeDate(event.createdAt || event.date),
    updatedAt: normalizeDate(event.updatedAt || event.date)
});

const mergeEvent = (map: Map<string, MemoryEvent>, event: MemoryEvent) => {
  const current = map.get(event.id);
  if (!current) {
    map.set(event.id, event);
    return;
  }
  map.set(event.id, {
    ...current,
    ...event,
    ...(current.editedFrom && !event.editedFrom ? {
      title: current.title,
      date: current.date,
      summary: current.summary,
      updatedAt: current.updatedAt
    } : {}),
    tags: unique([...current.tags, ...event.tags]),
    linkedPhotoIds: unique([...current.linkedPhotoIds, ...event.linkedPhotoIds]),
    linkedAlbumIds: unique([...current.linkedAlbumIds, ...event.linkedAlbumIds]),
    linkedJournalIds: unique([...current.linkedJournalIds, ...event.linkedJournalIds]),
    linkedMailboxIds: unique([...current.linkedMailboxIds, ...event.linkedMailboxIds]),
    linkedWishIds: unique([...current.linkedWishIds, ...event.linkedWishIds]),
    linkedQuestIds: unique([...current.linkedQuestIds, ...event.linkedQuestIds]),
    pinned: current.pinned || event.pinned
  });
};

const hasSharedLinks = (a: MemoryEvent, b: MemoryEvent) =>
  [
    "linkedPhotoIds",
    "linkedAlbumIds",
    "linkedJournalIds",
    "linkedMailboxIds",
    "linkedWishIds",
    "linkedQuestIds"
  ].some((key) => {
    const left = a[key as keyof Pick<MemoryEvent, "linkedPhotoIds" | "linkedAlbumIds" | "linkedJournalIds" | "linkedMailboxIds" | "linkedWishIds" | "linkedQuestIds">] as string[];
    const right = new Set(
      b[key as keyof Pick<MemoryEvent, "linkedPhotoIds" | "linkedAlbumIds" | "linkedJournalIds" | "linkedMailboxIds" | "linkedWishIds" | "linkedQuestIds">] as string[]
    );
    return left.some((item) => right.has(item));
  });

const mergeEquivalentEvent = (map: Map<string, MemoryEvent>, event: MemoryEvent) => {
  if (map.has(event.id)) {
    mergeEvent(map, event);
    return;
  }
  // Legacy records without links still match the original title and date after an edit.
  const eventSource = event.editedFrom ?? event;
  const equivalent = Array.from(map.values()).find(
    (current) => {
      const currentSource = current.editedFrom ?? current;
      return hasSharedLinks(current, event) ||
        (currentSource.title === eventSource.title && currentSource.date === eventSource.date);
    }
  );
  mergeEvent(map, equivalent ? { ...event, id: equivalent.id } : event);
};

const eventFromAlbum = (album: MemoryAlbum, photos: Photo[], journals: JournalEntry[]): MemoryEvent => {
  const albumPhotos = photos.filter((photo) => photo.albumId === album.id);
  const linkedJournals = journals.filter((entry) => entry.linkedAlbumIds.includes(album.id));
  const text = `${album.title} ${album.summary} ${album.tags.join(" ")}`;
  return {
    id: album.eventId || `event-album-${album.id}`,
    kind: kindFromText(text),
    title: album.title,
    date: album.date,
    summary: album.summary || "这本相册被整理成了一次可回看的事件。",
    city: normalizeCityName(album.city),
    location: album.city,
    cover: album.coverUrl,
    mood: moodFromText(text),
    author: "我们",
    tags: unique(album.tags),
    linkedPhotoIds: albumPhotos.map((photo) => photo.id),
    linkedAlbumIds: [album.id],
    linkedJournalIds: linkedJournals.map((entry) => entry.id),
    linkedMailboxIds: [],
    linkedWishIds: [],
    linkedQuestIds: [],
    pinned: album.pinned,
    createdAt: album.date,
    updatedAt: album.date
  };
};

const eventFromJournal = (entry: JournalEntry): MemoryEvent => ({
  id: entry.eventId || `event-journal-${entry.id}`,
  kind: entry.category === "comfort" ? "comfort" : kindFromText(`${entry.title} ${entry.body} ${entry.tags.join(" ")}`),
  title: entry.title,
  date: entry.date,
  summary: entry.aiSummary || entry.body.slice(0, 96) || "这篇日记已经被整理进事件档案。",
  city: undefined,
  location: entry.weather,
  cover: undefined,
  mood: entry.mood,
  author: entry.author,
  tags: unique(entry.tags),
  linkedPhotoIds: entry.linkedPhotoIds,
  linkedAlbumIds: entry.linkedAlbumIds,
  linkedJournalIds: [entry.id],
  linkedMailboxIds: [],
  linkedWishIds: [],
  linkedQuestIds: [],
  pinned: false,
  createdAt: entry.date,
  updatedAt: entry.date
});

const eventFromMemory = (memory: Memory): MemoryEvent => ({
  id: `event-memory-${memory.id}`,
  kind: kindFromText(`${memory.title} ${memory.body}`),
  title: memory.title,
  date: memory.date,
  summary: memory.body || "这一天是时间线里的一颗星。",
  city: undefined,
  location: undefined,
  cover: memory.cover,
  mood: moodFromText(`${memory.title} ${memory.body}`),
  author: "我们",
  tags: ["故事"],
  linkedPhotoIds: [],
  linkedAlbumIds: [],
  linkedJournalIds: [],
  linkedMailboxIds: [],
  linkedWishIds: [],
  linkedQuestIds: [],
  pinned: memory.id === seedCustomization.firstMemory?.id,
  createdAt: memory.date,
  updatedAt: memory.date
});

const eventFromWish = (wish: Wish): MemoryEvent => ({
  id: wish.eventId || `event-wish-${wish.id}`,
  kind: "promise",
  title: wish.title,
  date: wish.targetDate,
  summary: wish.note || "这个愿望正在等我们一起完成。",
  city: undefined,
  location: undefined,
  cover: undefined,
  mood: wish.status === "done" ? "happy" : "expecting",
  author: "我们",
  tags: unique(["愿望", wish.status, wish.category]),
  linkedPhotoIds: wish.evidencePhotoIds ?? [],
  linkedAlbumIds: [],
  linkedJournalIds: wish.evidenceJournalIds ?? [],
  linkedMailboxIds: [],
  linkedWishIds: [wish.id],
  linkedQuestIds: [],
  pinned: wish.status !== "done",
  createdAt: wish.targetDate,
  updatedAt: wish.targetDate
});

const eventFromMailbox = (letter: MailboxLetter): MemoryEvent => ({
  id: letter.eventId || `event-mailbox-${letter.id}`,
  kind: kindFromText(letter.body),
  title: `${letter.author} 的一封信`,
  date: letter.date,
  summary: letter.body.slice(0, 120),
  city: undefined,
  location: "信箱",
  cover: undefined,
  mood: moodFromText(letter.body),
  author: letter.author,
  tags: unique(["信箱", letter.response]),
  linkedPhotoIds: [],
  linkedAlbumIds: [],
  linkedJournalIds: [],
  linkedMailboxIds: [letter.id],
  linkedWishIds: [],
  linkedQuestIds: [],
  pinned: letter.pinned,
  createdAt: letter.date,
  updatedAt: letter.respondedAt || letter.date
});

const deriveEvents = (
  storedEvents: MemoryEvent[] | undefined,
  albums: MemoryAlbum[],
  photos: Photo[],
  journals: JournalEntry[],
  memories: Memory[],
  mailbox: MailboxLetter[],
  wishes: Wish[],
  quests: Quest[]
) => {
  const eventMap = new Map<string, MemoryEvent>();
  // Stored event IDs are authoritative. Only inferred records need fuzzy matching.
  (Array.isArray(storedEvents) ? storedEvents : seedContent.events)
    .map(normalizeEvent)
    .forEach((event) => mergeEvent(eventMap, event));

  albums.forEach((album) => mergeEquivalentEvent(eventMap, eventFromAlbum(album, photos, journals)));
  journals
    .filter((entry) => entry.linkedAlbumIds.length === 0 && !entry.eventId)
    .forEach((entry) => mergeEquivalentEvent(eventMap, eventFromJournal(entry)));
  memories.forEach((memory) => mergeEquivalentEvent(eventMap, eventFromMemory(memory)));
  wishes.forEach((wish) => mergeEquivalentEvent(eventMap, eventFromWish(wish)));
  mailbox
    .filter((letter) => !letter.eventId)
    .forEach((letter) => mergeEquivalentEvent(eventMap, eventFromMailbox(letter)));

  quests.forEach((quest) => {
    if (quest.eventId) {
      const event = eventMap.get(quest.eventId);
      if (event) {
        mergeEvent(eventMap, { ...event, linkedQuestIds: unique([...event.linkedQuestIds, quest.id]) });
      }
    }
  });

  return Array.from(eventMap.values()).sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    return b.date.localeCompare(a.date);
  }).map(normalizeEvent);
};

const attachEventIds = <T extends { id: string; eventId?: string }>(
  items: T[],
  events: MemoryEvent[],
  key: keyof Pick<MemoryEvent, "linkedPhotoIds" | "linkedAlbumIds" | "linkedJournalIds" | "linkedMailboxIds" | "linkedWishIds" | "linkedQuestIds">
) =>
  items.map((item) => {
    if (item.eventId) {
      return item;
    }
    const event = events.find((candidate) => (candidate[key] as string[]).includes(item.id));
    return event ? { ...item, eventId: event.id } : item;
  });

const normalizeArticles = (articles: Article[] | undefined): Article[] =>
  (Array.isArray(articles) ? articles : seedContent.articles).map((article, index) => ({
    ...article,
    cover: normalizeImageUrl(article.cover, seedContent.articles[index % seedContent.articles.length]?.cover ?? seedContent.config.heroImage, index)
  }));

export const normalizeContent = (content: Partial<CoupleContent>): CoupleContent => {
  const albumsInput = (content as Partial<CoupleContent> & { albums?: MemoryAlbum[] }).albums;
  const hasAlbumsField = Array.isArray(albumsInput);
  const hasPhotosField = Array.isArray(content.photos);
  const normalizedPhotos = normalizePhotos(content.photos);
  const normalizedAlbums = normalizeAlbums(albumsInput, normalizedPhotos, {
    generateFromPhotos: !hasAlbumsField && hasPhotosField,
    useSeedAlbums: !hasAlbumsField && !hasPhotosField
  });
  const photosWithAlbums = attachAlbumIds(normalizedPhotos, normalizedAlbums, !hasAlbumsField && hasPhotosField);
  const materialInbox = normalizeMaterialInbox(content.materialInbox);
  const articles = normalizeArticles(content.articles);
  const journalEntries = normalizeJournalEntries(content.journalEntries, articles);
  const memories = normalizeMemories(content.memories);
  const mailbox = normalizeMailbox(content.mailbox, content.messages);
  const wishes = normalizeWishes(content.wishes);
  const quests = normalizeQuests(content.quests);
  const events = deriveEvents(content.events, normalizedAlbums, photosWithAlbums, journalEntries, memories, mailbox, wishes, quests);

  const albums = attachEventIds(normalizedAlbums, events, "linkedAlbumIds");
  const photos = attachEventIds(photosWithAlbums, events, "linkedPhotoIds");
  const journals = attachEventIds(journalEntries, events, "linkedJournalIds");
  const letters = attachEventIds(mailbox, events, "linkedMailboxIds");
  const normalizedWishes = attachEventIds(wishes, events, "linkedWishIds");
  const normalizedQuests = attachEventIds(quests, events, "linkedQuestIds");

  return {
    config: normalizeConfig(content),
    articles,
    journalEntries: journals,
    memories,
    events,
    albums,
    photos,
    materialInbox,
    messages: Array.isArray(content.messages) ? content.messages : seedContent.messages,
    occasions: normalizeOccasions(content.occasions),
    dailyMoods: Array.isArray(content.dailyMoods) ? content.dailyMoods : seedContent.dailyMoods,
    mailbox: letters,
    wishes: normalizedWishes,
    timeCapsules: normalizeTimeCapsules(content.timeCapsules),
    quests: normalizedQuests
  };
};

const readRawContent = () => {
  const current = window.localStorage.getItem(STORAGE_KEY);
  if (current) {
    return { raw: current, source: STORAGE_KEY };
  }

  for (const key of LEGACY_KEYS) {
    const legacy = window.localStorage.getItem(key);
    if (legacy) {
      return { raw: legacy, source: key };
    }
  }

  return null;
};

export const loadContent = (): CoupleContent => {
  if (typeof window === "undefined") {
    return normalizeContent(seedContent);
  }

  const stored = readRawContent();
  if (!stored) {
    return normalizeContent(seedContent);
  }

  try {
    const normalized = normalizeContent(JSON.parse(stored.raw) as Partial<CoupleContent>);
    const normalizedRaw = JSON.stringify(normalized);
    if (stored.source !== STORAGE_KEY || stored.raw !== normalizedRaw) {
      window.localStorage.setItem(STORAGE_KEY, normalizedRaw);
    }
    return normalized;
  } catch {
    return normalizeContent(seedContent);
  }
};

export const saveContent = (content: CoupleContent) => {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeContent(content)));
};

export const resetContent = () => {
  window.localStorage.removeItem(STORAGE_KEY);
  for (const key of LEGACY_KEYS) {
    window.localStorage.removeItem(key);
  }
};

const canUseLocalStorage = () => typeof window !== "undefined" && Boolean(window.localStorage);

const summarizeSnapshot = (content: CoupleContent) =>
  `${content.events.length} 事件 · ${content.photos.length} 照片 · ${content.journalEntries.length} 日记 · ${content.mailbox.length} 信件`;

export const loadBackupSnapshots = (): BackupSnapshot[] => {
  if (!canUseLocalStorage()) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(BACKUP_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed
      .map((item): BackupSnapshot | null => {
        if (!item?.id || !item?.content) {
          return null;
        }
        const content = normalizeContent(item.content as Partial<CoupleContent> as CoupleContent);
        return {
          id: String(item.id),
          title: String(item.title || "手动备份"),
          createdAt: String(item.createdAt || new Date().toISOString()),
          source: item.source === "auto" ? "auto" : "manual",
          summary: String(item.summary || summarizeSnapshot(content)),
          content
        };
      })
      .filter((item): item is BackupSnapshot => Boolean(item));
  } catch {
    return [];
  }
};

export const saveBackupSnapshots = (snapshots: BackupSnapshot[]) => {
  if (!canUseLocalStorage()) {
    return;
  }
  window.localStorage.setItem(BACKUP_KEY, JSON.stringify(snapshots.slice(0, 12)));
};

export const createBackupSnapshot = (content: CoupleContent, source: BackupSnapshot["source"] = "manual"): BackupSnapshot => {
  const normalized = normalizeContent(content);
  const createdAt = new Date().toISOString();
  const snapshot: BackupSnapshot = {
    id: `backup-${Date.now()}`,
    title: source === "auto" ? "自动快照" : "手动快照",
    createdAt,
    source,
    summary: summarizeSnapshot(normalized),
    content: normalized
  };
  saveBackupSnapshots([snapshot, ...loadBackupSnapshots().filter((item) => item.id !== snapshot.id)]);
  return snapshot;
};

export const removeBackupSnapshot = (id: string) => {
  saveBackupSnapshots(loadBackupSnapshots().filter((item) => item.id !== id));
};

export type ContentStoreStatus = {
  mode: ContentStore["mode"];
  ok: boolean;
  message: string;
  updatedAt?: string;
  savedContent?: CoupleContent;
  sessionExpired?: boolean;
};

export type ContentStore = {
  mode: "local" | "supabase" | "hosted";
  load: () => Promise<{ content: CoupleContent; status: ContentStoreStatus }>;
  save: (content: CoupleContent) => Promise<ContentStoreStatus>;
  reset: () => Promise<ContentStoreStatus>;
};

const localStatus = (message: string): ContentStoreStatus => ({
  mode: "local",
  ok: true,
  message,
  updatedAt: new Date().toISOString()
});

const getSupabaseConfig = () => {
  const enabled = import.meta.env.VITE_ENABLE_SUPABASE === "true";
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  const spaceId = (import.meta.env.VITE_SUPABASE_SPACE_ID as string | undefined) || "default";
  return { enabled, url, anonKey, spaceId };
};

const saveLocalFirst = (content: CoupleContent) => {
  const normalized = normalizeContent(content);
  saveContent(normalized);
  return normalized;
};

const createLocalStore = (): ContentStore => ({
  mode: "local",
  load: async () => ({ content: loadContent(), status: localStatus("正在使用本地内容库。") }),
  save: async (content) => {
    saveLocalFirst(content);
    return localStatus("已保存到当前浏览器。");
  },
  reset: async () => {
    resetContent();
    return localStatus("已清空本地内容库。");
  }
});

const createSupabaseStore = (client: SupabaseClient, spaceId: string): ContentStore => ({
  mode: "supabase",
  load: async () => {
    const local = loadContent();
    const { data, error } = await client
      .from(SNAPSHOT_TABLE)
      .select("content, updated_at")
      .eq("space_id", spaceId)
      .maybeSingle();

    if (error || !data?.content) {
      return {
        content: local,
        status: {
          mode: "supabase",
          ok: false,
          message: error?.message || "云端暂无快照，继续使用本地内容。",
          updatedAt: new Date().toISOString()
        }
      };
    }

    const normalized = saveLocalFirst(data.content as Partial<CoupleContent> as CoupleContent);
    return {
      content: normalized,
      status: {
        mode: "supabase",
        ok: true,
        message: "已从 Supabase 快照恢复。",
        updatedAt: data.updated_at as string | undefined
      }
    };
  },
  save: async (content) => {
    const normalized = saveLocalFirst(content);
    const { error } = await client
      .from(SNAPSHOT_TABLE)
      .upsert(
        {
          space_id: spaceId,
          content: normalized,
          updated_at: new Date().toISOString()
        },
        { onConflict: "space_id" }
      );

    if (error) {
      return {
        mode: "supabase",
        ok: false,
        message: `本地已保存，云同步失败：${error.message}`,
        updatedAt: new Date().toISOString()
      };
    }

    return {
      mode: "supabase",
      ok: true,
      message: "已保存到本地并同步 Supabase。",
      updatedAt: new Date().toISOString()
    };
  },
  reset: async () => {
    resetContent();
    const { error } = await client.from(SNAPSHOT_TABLE).delete().eq("space_id", spaceId);
    return {
      mode: "supabase",
      ok: !error,
      message: error ? `本地已清空，云端删除失败：${error.message}` : "已清空本地和云端快照。",
      updatedAt: new Date().toISOString()
    };
  }
});

export const createContentStore = (): ContentStore => {
  const config = getSupabaseConfig();
  if (!config.enabled || !config.url || !config.anonKey) {
    return createLocalStore();
  }

  const client = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });

  return createSupabaseStore(client, config.spaceId);
};
