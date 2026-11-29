import { cityGeoDefaults, fallbackImage } from "./content";
import type {
  CoupleContent,
  MailResponse,
  MemoryEvent,
  MemoryEventKind,
  MoodKey,
  Occasion,
  WishCategory,
  WishStatus
} from "./content";

export type AppView = "today" | "memory" | "map" | "interaction" | "more";

export const navItems: Array<{ view: AppView; label: string }> = [
  { view: "today", label: "首页" },
  { view: "memory", label: "回忆" },
  { view: "map", label: "地图" },
  { view: "interaction", label: "信箱" },
  { view: "more", label: "我的" }
];

export const moodMeta: Record<MoodKey, { label: string; tone: string; help: string }> = {
  happy: { label: "开心", tone: "sunny", help: "把快乐记下来，也给未来留一张证据。" },
  miss: { label: "想你", tone: "rose", help: "想念适合写进信箱，等对方打开时刚好被接住。" },
  tired: { label: "疲惫", tone: "quiet", help: "今天可以慢一点，只要被看见就很好。" },
  wronged: { label: "委屈", tone: "quiet", help: "先不解释也可以，先把需要抱抱说出来。" },
  expecting: { label: "期待", tone: "mint", help: "把下一次约定放进愿望，日子会更有方向。" },
  hug: { label: "需要抱抱", tone: "quiet", help: "这是一个置顶请求：今天最重要的是我在。" }
};

export const eventKindLabels: Record<MemoryEventKind, string> = {
  date: "见面",
  trip: "旅行",
  meal: "吃饭",
  festival: "纪念",
  daily: "日常",
  comfort: "安慰",
  promise: "约定"
};

export const responseLabels: Record<MailResponse, string> = {
  hug: "抱抱你",
  miss: "我也想你",
  talk: "今晚说",
  remember: "记住了"
};

export const wishStatusLabels: Record<WishStatus, string> = {
  want: "想去",
  planned: "计划中",
  done: "已完成"
};

export const wishCategoryLabels: Record<WishCategory, string> = {
  place: "地点",
  food: "吃饭",
  movie: "电影",
  ritual: "仪式",
  life: "生活"
};

export const formatDateKey = (date: Date) => {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const formatDate = (value: string) =>
  new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(`${value}T00:00:00`));

export const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 6) {
    return "夜深了";
  }
  if (hour < 11) {
    return "早上好";
  }
  if (hour < 14) {
    return "中午好";
  }
  if (hour < 18) {
    return "下午好";
  }
  return "晚上好";
};

export const daysBetween = (startDate: string) => {
  const start = new Date(`${startDate}T00:00:00`);
  const today = new Date();
  const days = Math.floor((today.getTime() - start.getTime()) / 86400000) + 1;
  return Number.isFinite(days) ? Math.max(days, 1) : 1;
};

export type NextOccasion = { occasion: Occasion; daysLeft: number; targetDate: string };

export const findNextOccasion = (occasions: Occasion[]): NextOccasion | null => {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayDay = Date.parse(`${formatDateKey(today)}T00:00:00Z`);
  const candidates = occasions
    .map((occasion) => {
      const base = new Date(`${occasion.date}T00:00:00`);
      const target = occasion.recurring ? new Date(today.getFullYear(), base.getMonth(), base.getDate()) : base;
      if (occasion.recurring && target < today) {
        target.setFullYear(today.getFullYear() + 1);
      }
      const targetDate = formatDateKey(target);
      const daysLeft = (Date.parse(`${targetDate}T00:00:00Z`) - todayDay) / 86_400_000;
      return { occasion, daysLeft, targetDate };
    })
    .filter((item) => item.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  return candidates[0] ?? null;
};

export const getEventCover = (content: CoupleContent, event: MemoryEvent) => {
  if (event.cover) {
    return event.cover;
  }
  const photo = content.photos.find((item) => event.linkedPhotoIds.includes(item.id));
  if (photo?.url) {
    return photo.url;
  }
  const album = content.albums.find((item) => event.linkedAlbumIds.includes(item.id));
  if (album?.coverUrl) {
    return album.coverUrl;
  }
  const memory = content.memories.find((item) => item.date === event.date);
  return memory?.cover || content.config.heroImage || fallbackImage;
};

export const getEventCity = (event: MemoryEvent) => {
  if (event.city) {
    return event.city;
  }
  if (event.location) {
    return event.location;
  }
  return "日常";
};

export const getRelated = (content: CoupleContent, event: MemoryEvent) => ({
  photos: content.photos.filter((item) => event.linkedPhotoIds.includes(item.id)),
  albums: content.albums.filter((item) => event.linkedAlbumIds.includes(item.id)),
  journals: content.journalEntries.filter((item) => event.linkedJournalIds.includes(item.id)),
  letters: content.mailbox.filter((item) => event.linkedMailboxIds.includes(item.id)),
  wishes: content.wishes.filter((item) => event.linkedWishIds.includes(item.id)),
  quests: content.quests.filter((item) => event.linkedQuestIds.includes(item.id))
});

export const getAllTags = (content: CoupleContent) =>
  Array.from(new Set(content.events.flatMap((event) => event.tags))).filter(Boolean).sort((a, b) => a.localeCompare(b, "zh-CN"));

export type CityArchive = {
  city: string;
  x: number;
  y: number;
  shortLabel: string;
  eventCount: number;
  albumCount: number;
  photoCount: number;
  journalCount: number;
  latestDate: string;
  tags: string[];
  events: MemoryEvent[];
};

const normalizeCityText = (value = "") => value.trim().toLowerCase();

export const buildCityArchives = (content: CoupleContent): CityArchive[] => {
  const grouped = new Map<string, MemoryEvent[]>();
  for (const event of content.events) {
    const city = getEventCity(event);
    grouped.set(city, [...(grouped.get(city) ?? []), event]);
  }
  const cityNames = Array.from(new Set([
    ...grouped.keys(),
    ...content.albums.map((album) => album.city).filter(Boolean)
  ]));

  return cityNames
    .map((city) => {
      const events = grouped.get(city) ?? [];
      const cityAlbums = content.albums.filter((album) => album.city === city);
      const geo = cityGeoDefaults[city] ?? cityGeoDefaults["日常"] ?? {
        x: 50,
        y: 50,
        shortLabel: city.slice(0, 2) || "NA"
      };
      const albumIds = new Set([
        ...events.flatMap((event) => event.linkedAlbumIds),
        ...cityAlbums.map((album) => album.id)
      ]);
      const albumPhotoIds = content.photos
        .filter((photo) => photo.albumId ? albumIds.has(photo.albumId) : false)
        .map((photo) => photo.id);
      const cityPhotoIds = content.photos
        .filter((photo) => normalizeCityText(photo.location).includes(normalizeCityText(city)))
        .map((photo) => photo.id);
      const photoIds = new Set([
        ...events.flatMap((event) => event.linkedPhotoIds),
        ...albumPhotoIds,
        ...cityPhotoIds
      ]);
      const journalIds = new Set(events.flatMap((event) => event.linkedJournalIds));
      const latestDate = [
        ...events.map((event) => event.date),
        ...cityAlbums.map((album) => album.date),
        ...content.photos.filter((photo) => photoIds.has(photo.id)).map((photo) => photo.date)
      ].sort((a, b) => b.localeCompare(a))[0] ?? "";
      return {
        city,
        x: geo.x,
        y: geo.y,
        shortLabel: geo.shortLabel,
        eventCount: events.length,
        albumCount: albumIds.size,
        photoCount: photoIds.size,
        journalCount: journalIds.size,
        latestDate,
        tags: Array.from(new Set([
          ...events.flatMap((event) => event.tags),
          ...cityAlbums.flatMap((album) => album.tags)
        ])).slice(0, 5),
        events: events.toSorted((a, b) => b.date.localeCompare(a.date))
      };
    })
    .sort((a, b) => b.latestDate.localeCompare(a.latestDate));
};

export const buildActionableReport = (content: CoupleContent, today = formatDateKey(new Date())) => {
  const month = today.slice(0, 7);
  const monthEvents = content.events.filter((event) => event.date.startsWith(month));
  const openLetters = content.mailbox.filter((letter) => !letter.response && (letter.replies?.length ?? 0) === 0);
  const activeWishes = content.wishes.filter((wish) => wish.status !== "done");
  const incompleteEvents = content.events.filter((event) => event.linkedPhotoIds.length === 0 || event.linkedJournalIds.length === 0).slice(0, 5);
  const moodWords = Array.from(
    new Set([
      ...content.dailyMoods.filter((mood) => mood.date.startsWith(month)).map((mood) => moodMeta[mood.mood].label),
      ...monthEvents.map((event) => (event.mood ? moodMeta[event.mood].label : "")).filter(Boolean)
    ])
  );
  const cities = Array.from(new Set(monthEvents.map(getEventCity))).filter(Boolean);
  const tags = Array.from(new Set(monthEvents.flatMap((event) => event.tags))).slice(0, 6);

  return {
    month,
    eventCount: monthEvents.length,
    photoCount: monthEvents.reduce((sum, event) => sum + event.linkedPhotoIds.length, 0),
    journalCount: monthEvents.reduce((sum, event) => sum + event.linkedJournalIds.length, 0),
    moodWords,
    cities,
    tags,
    openLetters,
    activeWishes,
    incompleteEvents,
    draft: `${month}，我们留下了 ${monthEvents.length} 个事件、${tags.length ? `关键词是 ${tags.join("、")}` : "还没有太多关键词"}。${
      cities.length ? `这个月最常出现的地点是 ${cities.join("、")}。` : "这个月还没有明确地点。"
    }${openLetters.length ? ` 有 ${openLetters.length} 封信等回应。` : ""}${activeWishes.length ? ` 还有 ${activeWishes.length} 个愿望在路上。` : ""}`
  };
};
