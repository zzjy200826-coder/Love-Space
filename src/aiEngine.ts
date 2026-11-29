import type {
  CoupleContent,
  JournalEntry,
  MailboxLetter,
  MaterialInboxItem,
  MemoryEvent,
  Occasion,
  Photo,
  TimeCapsule,
  Wish
} from "./content";
import { askDeepSeekJson } from "./deepseek";
import {
  buildOrganizerSuggestions,
  curateMemoryEvent,
  mailLengthLabels,
  mailToneLabels,
  planGentleArrangement,
  searchMemoryMap,
  suggestMailboxLetter,
  suggestMailboxReply,
  suggestSignalDraft,
  type AiLinkSuggestion,
  type AiSignalDraft,
  type MailDraft,
  type MailLength,
  type MailTone,
  type MapMemorySearchResult,
  type MemoryCuration,
  type OrganizerSuggestion,
  type PlanSuggestion
} from "./ai";
import {
  eventKindLabels,
  findNextOccasion,
  formatDate,
  getEventCity,
  getEventCover,
  moodMeta,
  wishCategoryLabels,
  wishStatusLabels,
  type AppView
} from "./domain";

export type AiResultKind = "suggestion" | "draft" | "warning" | "curation" | "route" | "plan";
export type AiCertainty = "strong" | "likely" | "possible";

export type AiTarget =
  | { type: "event"; id: string }
  | { type: "city"; city: string }
  | { type: "letter"; id: string }
  | { type: "wish"; id: string }
  | { type: "journal"; id: string; eventId?: string }
  | { type: "photo"; id: string; eventId?: string }
  | { type: "occasion"; id: string }
  | { type: "view"; view: AppView };

export type AiSearchItem = {
  id: string;
  kind: AiResultKind;
  target: AiTarget;
  channel: string;
  title: string;
  body: string;
  meta: string;
  action: string;
  reason: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiSearchResult = {
  kind: "suggestion";
  query: string;
  answer: string;
  confidence: number;
  certainty: AiCertainty;
  chips: string[];
  results: AiSearchItem[];
};

export type AiRouteResult = MapMemorySearchResult & {
  kind: "route";
  confidence: number;
  certainty: AiCertainty;
  relationLine: string;
};

export type AiBlindBox = {
  kind: "curation";
  event: MemoryEvent;
  title: string;
  line: string;
  meta: string;
  cover: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiTodayNudge = {
  kind: "plan";
  title: string;
  body: string;
  action: string;
  target: AiTarget;
  confidence: number;
  certainty: AiCertainty;
};

export type AiPrivacyWarning = {
  kind: "warning";
  title: string;
  body: string;
  target: AiTarget;
  confidence: number;
  certainty: AiCertainty;
};

export type AiPhotoRecommendation = {
  kind: "suggestion";
  photo: Photo;
  title: string;
  reason: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiPhotoSelection = {
  kind: "suggestion";
  cover?: AiPhotoRecommendation;
  group: AiPhotoRecommendation[];
  polaroidWall: AiPhotoRecommendation[];
  reason: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiScreenshotExtraction = {
  kind: "suggestion";
  title: string;
  date: string;
  keywords: string[];
  eventSummary: string;
  draftSeed: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiVoiceDiaryDraft = {
  kind: "draft";
  title: string;
  date: string;
  transcript: string;
  keywords: string[];
  draftSeed: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiIncompleteReminder = {
  kind: "warning";
  target: AiTarget;
  title: string;
  body: string;
  action: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiToneNoiseResult = {
  kind: "warning";
  title: string;
  original: string;
  softened: string;
  note: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiVoiceMemory = {
  kind: "suggestion";
  phrases: string[];
  signature: string;
  draft: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiLongLetterDraft = {
  kind: "draft";
  title: string;
  body: string;
  sections: Array<{ title: string; body: string }>;
  originalLines: string[];
  confidence: number;
  certainty: AiCertainty;
};

export type AiQuestionCard = {
  kind: "suggestion";
  question: string;
  reason: string;
  tags: string[];
  confidence: number;
  certainty: AiCertainty;
};

export type AiRepairReview = {
  kind: "curation";
  neutralSummary: string;
  facts: string[];
  repairSteps: string[];
  boundary: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiDraftPrivacyWarning = {
  kind: "warning";
  title: string;
  body: string;
  suggestedVisibility: "private" | "shared";
  confidence: number;
  certainty: AiCertainty;
};

export type AiExhibitAsset = {
  id: string;
  title: string;
  meta: string;
  body: string;
  cover?: string;
};

export type AiExhibitionTimelineItem = {
  id: string;
  title: string;
  date: string;
  meta: string;
  body: string;
  cover: string;
};

export type AiAnniversaryExhibition = {
  kind: "curation";
  title: string;
  subtitle: string;
  occasionTitle: string;
  cover: string;
  intro: string;
  timeline: AiExhibitionTimelineItem[];
  photos: AiExhibitAsset[];
  letters: AiExhibitAsset[];
  wishes: AiExhibitAsset[];
  confidence: number;
  certainty: AiCertainty;
};

export type AiMonthlyBooklet = {
  kind: "curation";
  month: string;
  title: string;
  cover: string;
  summary: string;
  directory: string[];
  chapters: Array<{ title: string; body: string; eventIds: string[] }>;
  photos: AiExhibitAsset[];
  letters: AiExhibitAsset[];
  wishes: AiExhibitAsset[];
  confidence: number;
  certainty: AiCertainty;
};

export type AiAnnualReview = {
  kind: "curation";
  year: string;
  title: string;
  subtitle: string;
  cover: string;
  savedTogether: string[];
  chapters: Array<{ title: string; body: string; eventIds: string[] }>;
  keywords: string[];
  closing: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiStoryTemplateKind = "firstMeet" | "trip" | "repair" | "birthday";

export type AiStoryExhibitTemplate = {
  kind: "curation";
  template: AiStoryTemplateKind;
  label: string;
  title: string;
  layout: string;
  hero?: AiExhibitionTimelineItem;
  slots: Array<{ title: string; body: string; assetType: "event" | "photo" | "letter" | "wish" | "journal" }>;
  confidence: number;
  certainty: AiCertainty;
};

export type AiWishGentleStep = {
  kind: "plan";
  wishId: string;
  wishTitle: string;
  stepTitle: string;
  todayStep: string;
  timeBox: string;
  reason: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiGiftIdea = {
  kind: "suggestion";
  id: string;
  title: string;
  subtitle: string;
  reason: string;
  materials: string[];
  linkedWishId?: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiWishEvidenceItem = {
  type: "photo" | "journal" | "letter" | "map" | "wish";
  id?: string;
  title: string;
  meta: string;
  body: string;
  cover?: string;
};

export type AiWishEvidenceChain = {
  kind: "curation";
  wishId: string;
  wishTitle: string;
  eventId?: string;
  eventTitle?: string;
  city: string;
  items: AiWishEvidenceItem[];
  confidence: number;
  certainty: AiCertainty;
};

export type AiSmallRitualTask = {
  kind: "plan";
  id: string;
  title: string;
  body: string;
  steps: string[];
  tags: string[];
  estimatedMinutes: number;
  confidence: number;
  certainty: AiCertainty;
};

export type AiCapsuleRitual = {
  kind: "curation";
  capsuleId: string;
  title: string;
  openingLine: string;
  body: string;
  steps: string[];
  prompts: string[];
  keepsakeTitle: string;
  confidence: number;
  certainty: AiCertainty;
};

export type AiExportBook = {
  kind: "curation";
  title: string;
  subtitle: string;
  cover: string;
  pages: Array<{ title: string; body: string; bullets: string[] }>;
  footer: string;
};

export type {
  AiLinkSuggestion,
  AiSignalDraft,
  MailDraft,
  MailLength,
  MailTone,
  MemoryCuration,
  OrganizerSuggestion,
  PlanSuggestion
};

const compact = (items: string[]) => items.map((item) => item.trim()).filter(Boolean);

const unique = (items: string[]) => Array.from(new Set(compact(items)));

const normalize = (text: string) => text.trim().toLowerCase();

const tokenize = (query: string) =>
  unique(normalize(query).split(/[\s,，。！？?；;、/]+/).filter((item) => item.length >= 2)).slice(0, 10);

const hasAny = (text: string, words: string[]) => words.some((word) => text.includes(word));

const certaintyFromScore = (score: number): AiCertainty => {
  if (score >= 14) return "strong";
  if (score >= 7) return "likely";
  return "possible";
};

const confidenceFromScore = (score: number) => Math.max(0.18, Math.min(0.98, score / 22));

const firstSentence = (text: string, fallback: string) => {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return fallback;
  const sentence = normalized.split(/[。！？!?]/)[0]?.trim() || normalized;
  return sentence.length > 84 ? `${sentence.slice(0, 82)}...` : sentence;
};

const dateSeed = (value: string) =>
  Array.from(value).reduce((sum, char) => sum + char.charCodeAt(0), 0);

const todayDateKey = () => new Date().toISOString().slice(0, 10);

const keywordSeeds = [
  "想念",
  "吃饭",
  "火锅",
  "成都",
  "重庆",
  "纪念日",
  "生日",
  "见面",
  "晚霞",
  "道歉",
  "和好",
  "旅行",
  "约定",
  "普通日子"
];

const keywordsFromText = (text: string) => {
  const normalizedText = normalize(text);
  const direct = keywordSeeds.filter((keyword) => normalizedText.includes(normalize(keyword)));
  const loose = tokenize(text).filter((token) => token.length >= 2 && token.length <= 8);
  return unique([...direct, ...loose]).slice(0, 6);
};

const inferDateFromText = (text: string, fallback = todayDateKey()) => {
  const normalizedText = text.replace(/[年/.]/g, "-").replace(/[月]/g, "-").replace(/[日号]/g, "");
  const match = normalizedText.match(/20\d{2}-\d{1,2}-\d{1,2}/);
  if (!match) return fallback;
  const [year, month, day] = match[0].split("-");
  return `${year ?? fallback.slice(0, 4)}-${(month ?? "01").padStart(2, "0")}-${(day ?? "01").padStart(2, "0")}`;
};

const sortEventsByDateAsc = (events: MemoryEvent[]) => [...events].sort((a, b) => a.date.localeCompare(b.date));

const sortEventsByDateDesc = (events: MemoryEvent[]) => [...events].sort((a, b) => b.date.localeCompare(a.date));

const commonRouteCities = [
  "成都",
  "重庆",
  "西安",
  "深圳",
  "北京",
  "上海",
  "广州",
  "杭州",
  "南京",
  "武汉",
  "长沙",
  "厦门",
  "青岛",
  "昆明"
];

const textForEvent = (event: MemoryEvent) =>
  `${event.title} ${event.summary} ${getEventCity(event)} ${event.location ?? ""} ${event.tags.join(" ")} ${event.mood ? moodMeta[event.mood].label : ""}`;

const textForLetter = (letter: MailboxLetter) => `${letter.author} ${letter.body} ${letter.date}`;

const textForWish = (wish: Wish) =>
  `${wish.title} ${wish.note} ${wish.category} ${wish.status} ${wishCategoryLabels[wish.category]} ${wishStatusLabels[wish.status]}`;

const textForJournal = (entry: JournalEntry) =>
  `${entry.title} ${entry.body} ${entry.tags.join(" ")} ${entry.weather} ${moodMeta[entry.mood].label}`;

const textForPhoto = (photo: Photo) =>
  `${photo.title} ${photo.caption} ${photo.story ?? ""} ${photo.location ?? ""} ${photo.category ?? ""} ${photo.archiveTags?.join(" ") ?? ""}`;

const textForOccasion = (occasion: Occasion) =>
  `${occasion.title} ${occasion.note} ${occasion.displayDate ?? ""} ${occasion.blessing ?? ""} ${occasion.giftPlan ?? ""}`;

const conceptScore = (query: string, text: string, event?: MemoryEvent) => {
  let score = 0;
  const q = normalize(query);
  const t = normalize(text);
  const tokens = tokenize(q);

  for (const token of tokens) {
    if (t.includes(token)) score += token.length >= 3 ? 4 : 3;
  }

  if (hasAny(q, ["想念", "想你", "想我", "思念", "miss"]) && hasAny(t, ["想念", "想你", "想我", "思念", "miss"])) {
    score += 9;
  }
  if (hasAny(q, ["吃饭", "火锅", "晚饭", "吃", "餐", "奶茶"]) && hasAny(t, ["吃饭", "火锅", "晚饭", "吃", "餐", "奶茶"])) {
    score += 9;
  }
  if (hasAny(q, ["纪念日", "生日", "周年", "节日", "惊喜", "礼物"]) && hasAny(t, ["纪念日", "生日", "周年", "节日", "惊喜", "礼物"])) {
    score += 9;
  }
  if (hasAny(q, ["去年", "今年"]) && event) {
    const year = new Date().getFullYear();
    if (q.includes("去年") && event.date.startsWith(String(year - 1))) score += 7;
    if (q.includes("今年") && event.date.startsWith(String(year))) score += 7;
  }
  const explicitYears: string[] = q.match(/20\d{2}/g) ?? [];
  if (event && explicitYears.includes(event.date.slice(0, 4))) score += 7;

  return score;
};

const makeItem = (
  item: Omit<AiSearchItem, "confidence" | "certainty"> & { score: number }
): AiSearchItem => ({
  ...item,
  confidence: confidenceFromScore(item.score),
  certainty: certaintyFromScore(item.score)
});

const buildSearch = (query: string, content: CoupleContent): AiSearchResult => {
  const q = query.trim();
  const fallbackQuery = q || "最近有什么值得回看的记忆";
  const cityNames = unique([
    ...content.events.map(getEventCity),
    ...content.albums.map((album) => album.city),
    ...content.photos.map((photo) => photo.location ?? "")
  ]);
  const results: AiSearchItem[] = [];

  for (const event of content.events) {
    const city = getEventCity(event);
    const score =
      (q ? conceptScore(fallbackQuery, textForEvent(event), event) : 2) +
      (city !== "日常" && normalize(fallbackQuery).includes(normalize(city)) ? 8 : 0) +
      (event.pinned ? 2 : 0);
    if (score > 0) {
      results.push(
        makeItem({
          id: `event-${event.id}`,
          kind: "curation",
          target: { type: "event", id: event.id },
          channel: "故事",
          title: event.title,
          body: event.summary,
          meta: `${formatDate(event.date)} · ${city} · ${eventKindLabels[event.kind]}`,
          action: "打开故事",
          reason: score >= 14 ? "高度匹配你的提问" : "可能和问题里的地点、心情或标签有关",
          score
        })
      );
    }
  }

  for (const city of cityNames) {
    const count = content.events.filter((event) => getEventCity(event) === city).length;
    const score = normalize(fallbackQuery).includes(normalize(city)) ? 16 : q ? 0 : Math.min(6, count + 1);
    if (score > 0) {
      results.push(
        makeItem({
          id: `city-${city}`,
          kind: "route",
          target: { type: "city", city },
          channel: "地图",
          title: city,
          body: `${count} 段记忆在这里发生，可以直接切到城市路线。`,
          meta: "城市轨道",
          action: "打开地图",
          reason: score >= 14 ? "问题里点名了这座城市" : "最近的城市记忆入口",
          score
        })
      );
    }
  }

  for (const letter of content.mailbox) {
    const score = q ? conceptScore(fallbackQuery, textForLetter(letter)) + (letter.pinned ? 2 : 0) : letter.pinned ? 5 : 1;
    if (score > 0) {
      results.push(
        makeItem({
          id: `letter-${letter.id}`,
          kind: "draft",
          target: { type: "letter", id: letter.id },
          channel: "信箱",
          title: `${letter.author} 的信`,
          body: letter.body,
          meta: formatDate(letter.date),
          action: "进入信箱",
          reason: score >= 14 ? "信里的表达直接命中你的问题" : "可能是相关表达",
          score
        })
      );
    }
  }

  for (const wish of content.wishes) {
    const score = q ? conceptScore(fallbackQuery, textForWish(wish)) : wish.status !== "done" ? 4 : 1;
    if (score > 0) {
      results.push(
        makeItem({
          id: `wish-${wish.id}`,
          kind: "plan",
          target: { type: "wish", id: wish.id },
          channel: "愿望",
          title: wish.title,
          body: wish.note,
          meta: `${wishStatusLabels[wish.status]} · ${formatDate(wish.targetDate)}`,
          action: "进入愿望",
          reason: score >= 14 ? "愿望内容和问题高度贴合" : "可能是后续可以接上的安排",
          score
        })
      );
    }
  }

  for (const entry of content.journalEntries) {
    const score = q ? conceptScore(fallbackQuery, textForJournal(entry)) : entry.isPrivate ? 0 : 1;
    if (score > 0) {
      results.push(
        makeItem({
          id: `journal-${entry.id}`,
          kind: entry.isPrivate ? "warning" : "suggestion",
          target: { type: "journal", id: entry.id, eventId: entry.eventId },
          channel: "日记",
          title: entry.title,
          body: entry.body,
          meta: `${formatDate(entry.date)} · ${moodMeta[entry.mood].label}`,
          action: entry.eventId ? "打开故事" : "查看故事页",
          reason: entry.isPrivate ? "这条内容较私密，只给提醒不自动公开" : "日记里有相关描述",
          score
        })
      );
    }
  }

  for (const photo of content.photos) {
    const score = q ? conceptScore(fallbackQuery, textForPhoto(photo)) : photo.eventId ? 1 : 0;
    if (score > 0) {
      results.push(
        makeItem({
          id: `photo-${photo.id}`,
          kind: "suggestion",
          target: { type: "photo", id: photo.id, eventId: photo.eventId },
          channel: "照片",
          title: photo.title,
          body: photo.caption,
          meta: [formatDate(photo.date), photo.location, photo.category].filter(Boolean).join(" · "),
          action: photo.eventId ? "打开关联故事" : "进入故事页",
          reason: "照片标题、地点或标签可能相关",
          score
        })
      );
    }
  }

  for (const occasion of content.occasions) {
    const score = q ? conceptScore(fallbackQuery, textForOccasion(occasion)) : 1;
    if (score > 0) {
      results.push(
        makeItem({
          id: `occasion-${occasion.id}`,
          kind: "plan",
          target: { type: "occasion", id: occasion.id },
          channel: "纪念日",
          title: occasion.title,
          body: occasion.note,
          meta: occasion.displayDate ?? formatDate(occasion.date),
          action: "进入我的",
          reason: score >= 14 ? "问题指向纪念日或惊喜准备" : "可能适合作为近期安排",
          score
        })
      );
    }
  }

  const sorted = results
    .sort((a, b) => b.confidence - a.confidence || b.meta.localeCompare(a.meta, "zh-CN"))
    .slice(0, q ? 12 : 10);
  const topConfidence = sorted[0]?.confidence ?? 0.18;
  const topCertainty = sorted[0]?.certainty ?? "possible";

  return {
    kind: "suggestion",
    query: q,
    answer: sorted.length
      ? topCertainty === "possible"
        ? `我找到了 ${sorted.length} 个可能相关的入口，先按线索强弱排好。`
        : `我找到了 ${sorted.length} 个相关入口，最前面的结果更接近你的问题。`
      : "暂时没有找到明确结果，可以换一个城市、心情、年份或事件类型试试。",
    confidence: topConfidence,
    certainty: topCertainty,
    chips: ["想念", "吃饭", "成都", "纪念日", "去年约定"],
    results: sorted
  };
};

const buildRoute = (query: string, content: CoupleContent): AiRouteResult => {
  const base = searchMemoryMap(query, content);
  const normalizedQuery = normalize(query);
  const cityNames = unique(content.events.map(getEventCity)).filter((city) => city !== "日常");
  const requestedCities = unique([...cityNames, ...commonRouteCities])
    .filter((city) => normalizedQuery.includes(normalize(city)))
    .sort((a, b) => normalizedQuery.indexOf(normalize(a)) - normalizedQuery.indexOf(normalize(b)));

  const missingCities = requestedCities.filter((city) => !cityNames.includes(city));
  if (requestedCities.length >= 2 && missingCities.length > 0) {
    const routeEvents = requestedCities.flatMap((city) =>
      sortEventsByDateAsc(content.events.filter((event) => getEventCity(event) === city)).slice(0, 3)
    );
    const matchedEventIds = routeEvents.map((event) => event.id);
    const tags = unique(routeEvents.flatMap((event) => event.tags)).slice(0, 6);
    return {
      kind: "route",
      answer: `我按你点名的城市顺序整理了 ${requestedCities.join(" → ")}。其中 ${missingCities.join("、")} 暂时没有明确记录，所以先把已有城市和可能相关节点接起来。`,
      routeTitle: `${requestedCities.join(" → ")} 的故事线`,
      matchedEventIds,
      matchedCities: requestedCities.filter((city) => cityNames.includes(city)),
      tags,
      routeNarration: routeEvents.length
        ? routeEvents.map((event) => `${getEventCity(event)} · ${formatDate(event.date)}：${event.title}`)
        : [`${requestedCities.join(" → ")} · 暂时缺少可串联事件`],
      relationLine: "这是可能相关的路线草稿：缺少明确记录的城市不会被假装成已发生。",
      confidence: 0.64,
      certainty: "likely"
    };
  }

  if (requestedCities.length >= 2) {
    const routeEvents = requestedCities.flatMap((city) =>
      sortEventsByDateAsc(content.events.filter((event) => getEventCity(event) === city)).slice(0, 3)
    );
    const matchedEventIds = routeEvents.map((event) => event.id);
    const tags = unique(routeEvents.flatMap((event) => event.tags)).slice(0, 6);
    return {
      kind: "route",
      answer: `我按你点名的城市顺序，把 ${requestedCities.join(" → ")} 串成了一条故事线。`,
      routeTitle: `${requestedCities.join(" → ")} 的故事线`,
      matchedEventIds,
      matchedCities: requestedCities,
      tags,
      routeNarration: routeEvents.map((event) => `${getEventCity(event)} · ${formatDate(event.date)}：${event.title}`),
      relationLine: "这是按城市点名顺序整理的路线，不代表唯一叙事。",
      confidence: 0.92,
      certainty: "strong"
    };
  }

  const confidence = base.matchedEventIds.length ? Math.min(0.9, 0.28 + base.matchedEventIds.length * 0.11) : 0.22;
  return {
    ...base,
    kind: "route",
    confidence,
    certainty: certaintyFromScore(confidence * 22),
    relationLine: confidence < 0.5 ? "这些只是可能相关的地点线索。" : "已按时间把相关地点串成路线。"
  };
};

const buildBlindBox = (content: CoupleContent, todayKey = new Date().toISOString().slice(0, 10)): AiBlindBox | null => {
  const events = sortEventsByDateDesc(content.events);
  if (!events.length) return null;
  const event = events[dateSeed(todayKey) % events.length];
  if (!event) return null;
  return {
    kind: "curation",
    event,
    title: `今天抽到：${event.title}`,
    line: firstSentence(event.summary, "这是一段适合今天重新打开的记忆。"),
    meta: `${formatDate(event.date)} · ${getEventCity(event)} · ${eventKindLabels[event.kind]}`,
    cover: getEventCover(content, event),
    confidence: 0.76,
    certainty: "likely"
  };
};

const buildTodayNudge = (content: CoupleContent): AiTodayNudge => {
  const nextOccasion = findNextOccasion(content.occasions);
  if (nextOccasion && nextOccasion.daysLeft <= (nextOccasion.occasion.surpriseLeadDays ?? 7)) {
    return {
      kind: "plan",
      title: "今天的小动作",
      body: `给「${nextOccasion.occasion.title}」先挑 3 张照片，晚点再慢慢写一句祝福。`,
      action: "去我的页准备",
      target: { type: "view", view: "more" },
      confidence: 0.86,
      certainty: "strong"
    };
  }

  const openLetter = content.mailbox.find((letter) => !letter.response && (letter.replies?.length ?? 0) === 0);
  if (openLetter) {
    return {
      kind: "plan",
      title: "今天的小动作",
      body: `给 ${openLetter.author} 的那封信先回 50 字就够了，不需要一次写得很完整。`,
      action: "去信箱",
      target: { type: "view", view: "interaction" },
      confidence: 0.78,
      certainty: "likely"
    };
  }

  const incomplete = sortEventsByDateDesc(content.events).find(
    (event) => !event.linkedPhotoIds.length || !event.linkedJournalIds.length
  );
  if (incomplete) {
    return {
      kind: "plan",
      title: "今天的小动作",
      body: `给「${incomplete.title}」补一句当时为什么重要，记忆会完整很多。`,
      action: "打开故事",
      target: { type: "event", id: incomplete.id },
      confidence: 0.72,
      certainty: "likely"
    };
  }

  return {
    kind: "plan",
    title: "今天的小动作",
    body: "写一句今天的天气，或者补一张普通但真实的照片就很好。",
    action: "记录一下",
    target: { type: "view", view: "today" },
    confidence: 0.48,
    certainty: "possible"
  };
};

const protectPrivateContent = (content: CoupleContent): AiPrivacyWarning[] =>
  content.journalEntries
    .filter((entry) => entry.isPrivate || hasAny(normalize(entry.body), ["委屈", "难过", "没说出口", "私密"]))
    .slice(0, 4)
    .map((entry) => ({
      kind: "warning",
      title: entry.title,
      body: "这条内容可能更适合先保持私密。这里只提醒，不会自动锁定或公开。",
      target: { type: "journal", id: entry.id, eventId: entry.eventId },
      confidence: entry.isPrivate ? 0.88 : 0.58,
      certainty: entry.isPrivate ? "strong" : "possible"
    }));

const softenTone = (text: string): AiToneNoiseResult => {
  const original = text.trim();
  const hardPatterns = [
    { pattern: /你总是/g, replacement: "我有时候会感觉" },
    { pattern: /你从来/g, replacement: "我会有一点担心，好像" },
    { pattern: /你怎么又/g, replacement: "这件事再次发生时，我有点不知道怎么办" },
    { pattern: /算了/g, replacement: "我想先缓一缓，晚点再好好说" },
    { pattern: /随便/g, replacement: "我现在有点乱，但我还是想认真听你说" },
    { pattern: /别烦我/g, replacement: "我需要安静一会儿，不是不在乎你" },
    { pattern: /没必要/g, replacement: "我还没想明白它对我为什么重要" },
    { pattern: /你应该/g, replacement: "我会希望" }
  ];
  let softened = original;
  let hits = 0;
  for (const item of hardPatterns) {
    if (item.pattern.test(softened)) {
      hits += 1;
      softened = softened.replace(item.pattern, item.replacement);
    }
  }
  if (!softened) {
    softened = "我还没整理好，但我想认真说出来。";
  }
  if (hits === 0 && original) {
    softened = `我想把这句话说得更轻一点：${original}`;
  }
  return {
    kind: "warning",
    title: hits ? "这句话可能有点硬" : "可以再柔软一点",
    original,
    softened,
    note: "这里只提示表达强度，不判断谁对谁错，也不会替你发送。",
    confidence: hits ? 0.78 : 0.46,
    certainty: hits ? "likely" : "possible"
  };
};

const buildVoiceMemory = (content: CoupleContent, seed: string): AiVoiceMemory => {
  const source = [
    ...content.mailbox.map((letter) => letter.body),
    ...content.mailbox.flatMap((letter) => letter.replies?.map((reply) => reply.body) ?? []),
    ...content.journalEntries.map((entry) => entry.body)
  ].join("\n");
  const phraseCandidates = [
    "我一直在",
    "慢慢说",
    "不用很完美",
    "记得喝水",
    "我想你",
    "普通但重要",
    "被好好记住",
    "先抱一下"
  ];
  const phrases = phraseCandidates.filter((phrase) => source.includes(phrase)).slice(0, 5);
  const fallbackPhrases = phrases.length ? phrases : ["我想认真说", "慢慢来", "我一直在"];
  const cleanSeed = seed.trim() || "我想把今天的心情说给你听";
  return {
    kind: "suggestion",
    phrases: fallbackPhrases,
    signature: `常见口吻：${fallbackPhrases.join("、")}`,
    draft: `${fallbackPhrases[0]}。${cleanSeed}。如果这句话还不够完整，我们可以晚一点再慢慢补。`,
    confidence: phrases.length ? 0.74 : 0.42,
    certainty: phrases.length ? "likely" : "possible"
  };
};

const buildLongLetter = (fragments: string, content: CoupleContent): AiLongLetterDraft => {
  const originalLines = compact(fragments.split(/\n+/).map((line) => line.replace(/^[-*]\s*/, "")));
  const lines = originalLines.length ? originalLines : ["我想把这些话慢慢说清楚。"];
  const voice = buildVoiceMemory(content, lines.join("。"));
  const sections = [
    { title: "先靠近", body: `我想先认真告诉你：${lines[0]}` },
    { title: "把事情说清楚", body: lines.slice(1, 4).join("。") || "有些细节我还在整理，但我不想让它们被随便带过。" },
    { title: "留一个温柔的收尾", body: `${voice.phrases[0]}，也希望我们可以继续慢慢说。` }
  ];
  return {
    kind: "draft",
    title: "一封整理过的长信",
    body: sections.map((section) => `${section.title}\n${section.body}`).join("\n\n"),
    sections,
    originalLines: lines,
    confidence: originalLines.length >= 2 ? 0.78 : 0.48,
    certainty: originalLines.length >= 2 ? "likely" : "possible"
  };
};

const buildQuestionCards = (content: CoupleContent): AiQuestionCard[] => {
  const latestEvent = sortEventsByDateDesc(content.events)[0];
  const activeWish = content.wishes.find((wish) => wish.status !== "done");
  const openLetter = content.mailbox.find((letter) => !letter.response && (letter.replies?.length ?? 0) === 0);
  return [
    {
      kind: "suggestion",
      question: latestEvent ? `如果只留住《${latestEvent.title}》里的一个瞬间，你会选哪一个？` : "今天最想被对方记住的一件小事是什么？",
      reason: "适合归档成一篇轻日记。",
      tags: ["回忆", "日记"],
      confidence: latestEvent ? 0.78 : 0.52,
      certainty: latestEvent ? "likely" : "possible"
    },
    {
      kind: "suggestion",
      question: activeWish ? `关于「${activeWish.title}」，今晚能不能各写一个最期待的画面？` : "下次见面之前，最想一起完成的小动作是什么？",
      reason: "能把愿望从想法变成一点点可执行的期待。",
      tags: ["愿望", "期待"],
      confidence: activeWish ? 0.76 : 0.48,
      certainty: activeWish ? "likely" : "possible"
    },
    {
      kind: "suggestion",
      question: openLetter ? `读完这封信后，最想先回应对方的哪一句？` : "最近一次感到被靠近，是因为什么？",
      reason: "适合接到信箱回应里。",
      tags: ["信箱", "回应"],
      confidence: openLetter ? 0.76 : 0.5,
      certainty: openLetter ? "likely" : "possible"
    }
  ];
};

const buildRepairReview = (text: string): AiRepairReview => {
  const lines = compact(text.split(/\n+|[。！？!?]/).map((line) => line.trim())).slice(0, 5);
  const facts = lines.length ? lines : ["有一段情绪需要被重新整理。"];
  return {
    kind: "curation",
    neutralSummary: `这张卡只记录事实：${facts[0]}`,
    facts,
    repairSteps: ["先确认彼此都愿意继续说", "只补充自己感受到的部分", "约一个具体时间收尾，不在疲惫时硬聊"],
    boundary: "不判断谁对谁错，不给关系打分，只帮你们把发生了什么和后来怎么靠近放清楚。",
    confidence: text.trim() ? 0.72 : 0.32,
    certainty: text.trim() ? "likely" : "possible"
  };
};

const protectDraftPrivacy = (text: string): AiDraftPrivacyWarning => {
  const normalizedText = normalize(text);
  const sensitive = hasAny(normalizedText, ["委屈", "难过", "没说出口", "私密", "吵架", "崩溃", "害怕", "不想公开"]);
  return {
    kind: "warning",
    title: sensitive ? "这段内容更适合先私密锁住" : "目前没有明显私密风险",
    body: sensitive
      ? "里面可能有比较脆弱或未说出口的表达。建议先作为私密日记保存，等你确认后再决定是否分享。"
      : "可以继续编辑。系统只提醒，不会自动锁定、公开或发送。",
    suggestedVisibility: sensitive ? "private" : "shared",
    confidence: sensitive ? 0.78 : 0.38,
    certainty: sensitive ? "likely" : "possible"
  };
};

const toMonthLabel = (month: string) => {
  const [year, monthIndex] = month.split("-");
  return `${year} 年 ${Number(monthIndex ?? "1")} 月`;
};

const nearestMonth = (content: CoupleContent) =>
  sortEventsByDateDesc(content.events)[0]?.date.slice(0, 7) ??
  content.photos[0]?.date.slice(0, 7) ??
  todayDateKey().slice(0, 7);

const nearestYear = (content: CoupleContent) =>
  sortEventsByDateDesc(content.events)[0]?.date.slice(0, 4) ??
  content.photos[0]?.date.slice(0, 4) ??
  todayDateKey().slice(0, 4);

const eventToTimelineItem = (content: CoupleContent, event: MemoryEvent): AiExhibitionTimelineItem => ({
  id: event.id,
  title: event.title,
  date: event.date,
  meta: `${formatDate(event.date)} · ${getEventCity(event)} · ${eventKindLabels[event.kind]}`,
  body: firstSentence(event.summary, "这是一段已经保存下来的记忆。"),
  cover: getEventCover(content, event)
});

const photoToAsset = (photo: Photo): AiExhibitAsset => ({
  id: photo.id,
  title: photo.title,
  meta: [formatDate(photo.date), photo.location, photo.category].filter(Boolean).join(" · "),
  body: firstSentence(photo.caption || photo.story || "", "这张照片适合放进展厅作为视觉证据。"),
  cover: photo.url
});

const letterToAsset = (letter: MailboxLetter): AiExhibitAsset => ({
  id: letter.id,
  title: `${letter.author} 的信`,
  meta: formatDate(letter.date),
  body: firstSentence(letter.body, "这封信可以作为展厅里的文字证据。")
});

const wishToAsset = (wish: Wish): AiExhibitAsset => ({
  id: wish.id,
  title: wish.title,
  meta: `${wishStatusLabels[wish.status]} · ${formatDate(wish.targetDate)}`,
  body: firstSentence(wish.note, "这个愿望可以作为展厅里的未完待续。")
});

const getEventsByIds = (content: CoupleContent, eventIds: string[]) => {
  const idSet = new Set(eventIds);
  return sortEventsByDateAsc(content.events.filter((event) => idSet.has(event.id)));
};

const relatedPhotosForEvents = (content: CoupleContent, events: MemoryEvent[], limit = 6) => {
  const eventIds = new Set(events.map((event) => event.id));
  const linkedPhotoIds = new Set(events.flatMap((event) => event.linkedPhotoIds));
  return content.photos
    .filter((photo) => linkedPhotoIds.has(photo.id) || (photo.eventId ? eventIds.has(photo.eventId) : false))
    .slice(0, limit)
    .map(photoToAsset);
};

const relatedLettersForEvents = (content: CoupleContent, events: MemoryEvent[], limit = 4) => {
  const eventIds = new Set(events.map((event) => event.id));
  const linkedLetterIds = new Set(events.flatMap((event) => event.linkedMailboxIds));
  return content.mailbox
    .filter((letter) => linkedLetterIds.has(letter.id) || (letter.eventId ? eventIds.has(letter.eventId) : false))
    .slice(0, limit)
    .map(letterToAsset);
};

const relatedWishesForEvents = (content: CoupleContent, events: MemoryEvent[], limit = 4) => {
  const eventIds = new Set(events.map((event) => event.id));
  const linkedWishIds = new Set(events.flatMap((event) => event.linkedWishIds));
  return content.wishes
    .filter((wish) => linkedWishIds.has(wish.id) || (wish.eventId ? eventIds.has(wish.eventId) : false))
    .slice(0, limit)
    .map(wishToAsset);
};

const buildAnniversaryExhibition = (content: CoupleContent, occasionId?: string): AiAnniversaryExhibition => {
  const nextOccasion = findNextOccasion(content.occasions);
  const occasion = content.occasions.find((item) => item.id === occasionId) ?? nextOccasion?.occasion ?? content.occasions[0];
  const occasionText = occasion ? normalize(textForOccasion(occasion)) : "纪念日 生日 周年";
  const occasionMonthDay = occasion?.date.slice(5) ?? "";
  const scored = content.events
    .map((event) => {
      const text = normalize(textForEvent(event));
      const score =
        (event.date.slice(5) === occasionMonthDay ? 10 : 0) +
        (event.kind === "festival" ? 8 : 0) +
        (hasAny(text, ["纪念日", "生日", "周年", "礼物", "惊喜"]) ? 6 : 0) +
        (tokenize(occasionText).filter((token) => text.includes(token)).length * 3) +
        (event.pinned ? 2 : 0) +
        (event.linkedPhotoIds.length || event.linkedJournalIds.length || event.linkedMailboxIds.length ? 2 : 0);
      return { event, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.event.date.localeCompare(b.event.date));

  const events = sortEventsByDateAsc((scored.length ? scored.map((item) => item.event) : content.events).slice(0, 6));
  const timeline = events.map((event) => eventToTimelineItem(content, event));
  const fallbackCover = timeline[0]?.cover ?? content.photos[0]?.url ?? content.config.heroImage;
  const photos = relatedPhotosForEvents(content, events, 6);
  const letters = relatedLettersForEvents(content, events, 4);
  const wishes = relatedWishesForEvents(content, events, 4);
  const evidenceCount = timeline.length + photos.length + letters.length + wishes.length;

  return {
    kind: "curation",
    title: `${occasion?.title ?? "我们的纪念日"}展厅`,
    subtitle: occasion?.displayDate ?? (occasion ? formatDate(occasion.date) : "纪念日展览"),
    occasionTitle: occasion?.title ?? "纪念日",
    cover: occasion?.heroImage ?? fallbackCover,
    intro: `这次展览把 ${timeline.length} 段事件、${photos.length} 张照片、${letters.length} 封信和 ${wishes.length} 个愿望排成一条可回看的线。这里只负责整理素材，不会替你决定哪些内容必须公开。`,
    timeline,
    photos: photos.length ? photos : content.photos.slice(0, 3).map(photoToAsset),
    letters: letters.length ? letters : content.mailbox.slice(0, 3).map(letterToAsset),
    wishes: wishes.length ? wishes : content.wishes.slice(0, 3).map(wishToAsset),
    confidence: evidenceCount >= 8 ? 0.84 : evidenceCount >= 4 ? 0.62 : 0.36,
    certainty: evidenceCount >= 8 ? "strong" : evidenceCount >= 4 ? "likely" : "possible"
  };
};

const buildMonthlyBooklet = (content: CoupleContent, month = nearestMonth(content)): AiMonthlyBooklet => {
  const events = sortEventsByDateAsc(content.events.filter((event) => event.date.startsWith(month)));
  const photos = content.photos.filter((photo) => photo.date.startsWith(month)).slice(0, 6).map(photoToAsset);
  const letters = content.mailbox.filter((letter) => letter.date.startsWith(month)).slice(0, 4).map(letterToAsset);
  const wishes = content.wishes.filter((wish) => wish.targetDate.startsWith(month)).slice(0, 4).map(wishToAsset);
  const cover = events[0] ? getEventCover(content, events[0]) : content.photos.find((photo) => photo.date.startsWith(month))?.url ?? content.config.heroImage;
  const cityNames = unique(events.map(getEventCity)).filter((city) => city !== "日常");
  const directory = ["封面", "本月时间线", "照片页", "信件页", "愿望页", "未完待续"];
  const chapters = [
    {
      title: "本月时间线",
      body: events.length
        ? `这个月留下了 ${events.length} 段故事，${cityNames.length ? `从 ${cityNames.join("、")} 开始显影。` : "多数发生在日常里。"}`
        : "这个月还没有明确事件，可以先从照片、信件或素材篮补一段。",
      eventIds: events.map((event) => event.id)
    },
    {
      title: "照片页",
      body: photos.length ? `${photos.length} 张照片可以先作为这个月的视觉目录。` : "照片页暂时留白，适合补一张最普通但真实的画面。",
      eventIds: []
    },
    {
      title: "信件页",
      body: letters.length ? `${letters.length} 封信可以放在小册子的中段，让文字慢慢接住照片。` : "这个月没有明确关联的信，可以保留一页空白给后来补写。",
      eventIds: []
    },
    {
      title: "未完待续",
      body: wishes.length ? `有 ${wishes.length} 个愿望可以接到下个月。` : "这一页只留一个很轻的尾巴：下个月再补一句也可以。",
      eventIds: []
    }
  ];

  return {
    kind: "curation",
    month,
    title: `${toMonthLabel(month)} · 我们这个月`,
    cover,
    summary: events.length
      ? `这个月不是报表，而是一本文字和照片一起显影的小册子：${firstSentence(events[0]?.summary ?? "", "从一段保存下来的日常开始。")}`
      : "这个月的小册子还比较安静，可以先用一张照片、一封信或一句日记作为封面。",
    directory,
    chapters,
    photos,
    letters,
    wishes,
    confidence: events.length ? 0.76 : 0.32,
    certainty: events.length ? "likely" : "possible"
  };
};

const buildAnnualReview = (content: CoupleContent, year = nearestYear(content)): AiAnnualReview => {
  const events = sortEventsByDateAsc(content.events.filter((event) => event.date.startsWith(year)));
  const photos = content.photos.filter((photo) => photo.date.startsWith(year));
  const letters = content.mailbox.filter((letter) => letter.date.startsWith(year));
  const journals = content.journalEntries.filter((entry) => entry.date.startsWith(year) && !entry.isPrivate);
  const wishes = content.wishes.filter((wish) => wish.targetDate.startsWith(year) || (wish.status === "done" && wish.eventId));
  const cities = unique(events.map(getEventCity)).filter((city) => city !== "日常");
  const keywords = unique([
    ...events.flatMap((event) => event.tags),
    ...journals.flatMap((entry) => entry.tags),
    ...wishes.map((wish) => wishCategoryLabels[wish.category])
  ]).slice(0, 10);
  const byKind = (kind: MemoryEvent["kind"]) => events.filter((event) => event.kind === kind).map((event) => event.id);
  const chapters = [
    {
      title: "一起走过的地方",
      body: cities.length ? `${cities.join("、")} 成了这一年的坐标。` : "这一年的很多记忆发生在日常里，坐标不明显，但很耐看。",
      eventIds: events.filter((event) => getEventCity(event) !== "日常").map((event) => event.id).slice(0, 5)
    },
    {
      title: "被保存的普通日子",
      body: "不是每一页都要重大，普通日子被保存下来，才会让这一年有纹理。",
      eventIds: byKind("daily").slice(0, 5)
    },
    {
      title: "被认真接住的时刻",
      body: "修复、安慰和再次靠近的内容只按事实整理，不做关系评分。",
      eventIds: byKind("comfort").slice(0, 5)
    },
    {
      title: "还在往前的愿望",
      body: wishes.length ? `这一年有 ${wishes.length} 个愿望留下了方向，适合放在年末的最后一页。` : "愿望页可以先留白，等下一次约定被写下来。",
      eventIds: events.filter((event) => event.kind === "promise").map((event) => event.id).slice(0, 5)
    }
  ];

  return {
    kind: "curation",
    year,
    title: `${year} 年度回顾`,
    subtitle: "今年我们一起保存了什么",
    cover: events[0] ? getEventCover(content, events[0]) : content.photos[0]?.url ?? content.config.heroImage,
    savedTogether: [
      `${events.length} 段被命名的故事`,
      `${photos.length} 张可以回看的照片`,
      `${letters.length} 封留在信箱里的话`,
      `${journals.length} 篇可公开回看的日记`
    ],
    chapters,
    keywords: keywords.length ? keywords : ["普通日子", "想念", "约定"],
    closing: events.length
      ? `这一年最重要的不是数量，而是你们真的把一些瞬间保存了下来。`
      : "这一年还没有太多可回看的内容，可以先从一段最新记忆开始。",
    confidence: events.length >= 6 ? 0.82 : events.length >= 2 ? 0.58 : 0.28,
    certainty: events.length >= 6 ? "strong" : events.length >= 2 ? "likely" : "possible"
  };
};

const templateConfig: Record<AiStoryTemplateKind, { label: string; layout: string; words: string[]; kinds: MemoryEvent["kind"][]; slots: AiStoryExhibitTemplate["slots"] }> = {
  firstMeet: {
    label: "第一次见面",
    layout: "单张封面 + 三格时间线 + 一封补写信",
    words: ["第一次", "见面", "初见", "开始"],
    kinds: ["date"],
    slots: [
      { title: "封面底片", body: "放最能代表第一次靠近的照片。", assetType: "photo" },
      { title: "当天发生了什么", body: "保留事实顺序，不需要写得很宏大。", assetType: "event" },
      { title: "后来才懂的那一句", body: "适合补一封短信或一句旁白。", assetType: "letter" }
    ]
  },
  trip: {
    label: "一次旅行",
    layout: "路线封面 + 城市票根 + 照片墙",
    words: ["旅行", "路线", "出发", "城市", "酒店"],
    kinds: ["trip"],
    slots: [
      { title: "路线页", body: "按城市或日期串起来。", assetType: "event" },
      { title: "票根照片", body: "放路上最有现场感的 3 张。", assetType: "photo" },
      { title: "旅行里的愿望", body: "把还想再去的地方留到最后。", assetType: "wish" }
    ]
  },
  repair: {
    label: "一次修复",
    layout: "事实卡 + 靠近卡 + 温柔收尾",
    words: ["和好", "修复", "道歉", "抱抱", "安慰"],
    kinds: ["comfort"],
    slots: [
      { title: "发生了什么", body: "只写事实，不写判责。", assetType: "event" },
      { title: "后来怎么靠近", body: "放修复动作和被接住的句子。", assetType: "journal" },
      { title: "保留边界", body: "适合放私密提醒，不自动公开。", assetType: "letter" }
    ]
  },
  birthday: {
    label: "一个生日",
    layout: "生日封面 + 惊喜清单 + 留言页",
    words: ["生日", "礼物", "惊喜", "蛋糕"],
    kinds: ["festival"],
    slots: [
      { title: "生日封面", body: "用最亮的一张照片开场。", assetType: "photo" },
      { title: "惊喜清单", body: "把愿望、礼物和当天事件放在一起。", assetType: "wish" },
      { title: "留言页", body: "信箱里的祝福适合放在最后。", assetType: "letter" }
    ]
  }
};

const buildStoryTemplates = (content: CoupleContent): AiStoryExhibitTemplate[] =>
  (Object.keys(templateConfig) as AiStoryTemplateKind[]).map((template) => {
    const config = templateConfig[template];
    const scored = content.events
      .map((event) => {
        const text = normalize(textForEvent(event));
        const score =
          (config.kinds.includes(event.kind) ? 9 : 0) +
          (config.words.some((word) => text.includes(word)) ? 8 : 0) +
          (event.linkedPhotoIds.length ? 2 : 0) +
          (event.linkedMailboxIds.length || event.linkedJournalIds.length ? 2 : 0);
        return { event, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || b.event.date.localeCompare(a.event.date));
    const top = scored[0];
    const hero = top?.event;
    const confidence = hero && top ? confidenceFromScore(top.score + 4) : 0.24;
    return {
      kind: "curation",
      template,
      label: config.label,
      title: hero ? `${config.label} · ${hero.title}` : `${config.label}模板`,
      layout: config.layout,
      hero: hero ? eventToTimelineItem(content, hero) : undefined,
      slots: config.slots,
      confidence,
      certainty: hero && top ? certaintyFromScore(top.score + 4) : "possible"
    };
  });

const wishTextForMatch = (wish: Wish) => normalize(`${wish.title} ${wish.note} ${wishCategoryLabels[wish.category]}`);

const scoreAgainstWish = (wish: Wish, text: string) => {
  const normalizedWish = wishTextForMatch(wish);
  const normalizedText = normalize(text);
  const tokens = tokenize(normalizedWish);
  let score = 0;
  for (const token of tokens) {
    if (normalizedText.includes(token)) score += token.length >= 3 ? 4 : 3;
  }
  if (wish.category === "place" && hasAny(normalizedText, ["旅行", "城市", "散步", "路线", "见面"])) score += 5;
  if (wish.category === "food" && hasAny(normalizedText, ["吃", "饭", "火锅", "奶茶", "咖啡"])) score += 5;
  if (wish.category === "movie" && hasAny(normalizedText, ["电影", "晚上", "票", "一起看"])) score += 5;
  if (wish.category === "ritual" && hasAny(normalizedText, ["纪念", "生日", "仪式", "拍照", "约定"])) score += 5;
  if (wish.category === "life" && hasAny(normalizedText, ["日常", "家", "普通", "生活"])) score += 5;
  return score;
};

const buildWishSteps = (content: CoupleContent): AiWishGentleStep[] =>
  content.wishes
    .filter((wish) => wish.status !== "done")
    .slice(0, 6)
    .map((wish) => {
      const categoryStep: Record<Wish["category"], string> = {
        place: "今天只挑一个可能去的地点，存一张路线或店铺截图。",
        food: "今天只选一家想吃的店，先不订时间。",
        movie: "今天只把想看的片名放进清单，晚点再决定哪天看。",
        ritual: "今天只写一句这个仪式想留下什么感觉。",
        life: "今天只做一个 10 分钟以内的小动作，让它往前一点点。"
      };
      const score = wish.note ? 11 : 6;
      return {
        kind: "plan",
        wishId: wish.id,
        wishTitle: wish.title,
        stepTitle: `给「${wish.title}」的一小步`,
        todayStep: categoryStep[wish.category],
        timeBox: wish.status === "planned" ? "10 分钟内" : "5 分钟就够",
        reason: "不把愿望拆成任务清单，只给今天能轻轻做的一步。",
        confidence: confidenceFromScore(score),
        certainty: certaintyFromScore(score)
      };
    });

const buildGiftIdeas = (content: CoupleContent): AiGiftIdea[] => {
  const nextOccasion = findNextOccasion(content.occasions);
  const activeWishes = content.wishes.filter((wish) => wish.status !== "done");
  const recentText = [
    ...content.mailbox.slice(0, 4).map((letter) => letter.body),
    ...sortEventsByDateDesc(content.events).slice(0, 4).map((event) => event.summary),
    ...content.journalEntries.slice(0, 4).map((entry) => entry.body)
  ].join(" ");
  const baseIdeas: AiGiftIdea[] = activeWishes.slice(0, 3).map((wish) => ({
    kind: "suggestion",
    id: `gift-${wish.id}`,
    title: wish.category === "place" ? "一张手写路线卡" : wish.category === "food" ? "一份同款味道清单" : wish.category === "movie" ? "今晚电影票根页" : "愿望小信封",
    subtitle: wish.title,
    reason: `来自愿望「${wish.title}」，更像温柔提醒，不是必须完成的采购清单。`,
    materials: wish.category === "place"
      ? ["一张地图截图", "一张想去的照片", "一句出发前留言"]
      : wish.category === "food"
        ? ["一家店名", "一张菜单截图", "一句“下次一起吃”"]
        : wish.category === "movie"
          ? ["片名", "一张海报", "一段 50 字观后约定"]
          : ["一张照片", "一张小卡片", "一个不用很贵的小物件"],
    linkedWishId: wish.id,
    confidence: wish.note ? 0.72 : 0.48,
    certainty: wish.note ? "likely" : "possible"
  }));

  if (nextOccasion) {
    baseIdeas.unshift({
      kind: "suggestion",
      id: `gift-occasion-${nextOccasion.occasion.id}`,
      title: `${nextOccasion.occasion.title}小惊喜盒`,
      subtitle: nextOccasion.daysLeft <= 7 ? "近期纪念日" : "提前慢慢准备",
      reason: `${nextOccasion.occasion.title}还有 ${nextOccasion.daysLeft} 天，可以先准备很小的一件事。`,
      materials: ["3 张照片", "一封 150 字短信", nextOccasion.occasion.giftPlan || "一个不用昂贵但有来处的小礼物"],
      confidence: nextOccasion.daysLeft <= 7 ? 0.86 : 0.64,
      certainty: nextOccasion.daysLeft <= 7 ? "strong" : "likely"
    });
  }

  if (hasAny(normalize(recentText), ["累", "疲惫", "难过", "委屈"])) {
    baseIdeas.push({
      kind: "suggestion",
      id: "gift-comfort-kit",
      title: "低负担安慰包",
      subtitle: "来自最近的疲惫线索",
      reason: "最近文字里出现了疲惫或委屈，可以准备不用解释太多的小安慰。",
      materials: ["一句不催促的话", "一杯热饮", "一个晚点再说的时间"],
      confidence: 0.7,
      certainty: "likely"
    });
  }

  return baseIdeas.slice(0, 5);
};

const buildWishEvidenceChain = (content: CoupleContent, wish: Wish): AiWishEvidenceChain => {
  const linkedEvent =
    content.events.find((event) => event.id === wish.eventId || event.id === wish.completedMemoryId || event.linkedWishIds.includes(wish.id)) ?? null;
  const scoredPhotos = content.photos
    .map((photo) => ({
      photo,
      score:
        (wish.evidencePhotoIds?.includes(photo.id) ? 12 : 0) +
        (linkedEvent && (linkedEvent.linkedPhotoIds.includes(photo.id) || photo.eventId === linkedEvent.id) ? 10 : 0) +
        scoreAgainstWish(wish, textForPhoto(photo))
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const scoredJournals = content.journalEntries
    .map((entry) => ({
      entry,
      score:
        (wish.evidenceJournalIds?.includes(entry.id) ? 12 : 0) +
        (linkedEvent && (linkedEvent.linkedJournalIds.includes(entry.id) || entry.eventId === linkedEvent.id) ? 10 : 0) +
        scoreAgainstWish(wish, textForJournal(entry))
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  const scoredLetters = content.mailbox
    .map((letter) => ({
      letter,
      score:
        (wish.evidenceMailboxIds?.includes(letter.id) ? 12 : 0) +
        (linkedEvent && (linkedEvent.linkedMailboxIds.includes(letter.id) || letter.eventId === linkedEvent.id) ? 10 : 0) +
        scoreAgainstWish(wish, textForLetter(letter))
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  const city = linkedEvent ? getEventCity(linkedEvent) : scoredPhotos[0]?.photo.location ?? "日常";
  const items: AiWishEvidenceItem[] = [
    {
      type: "wish",
      id: wish.id,
      title: wish.title,
      meta: `${wishStatusLabels[wish.status]} · ${formatDate(wish.targetDate)}`,
      body: wish.note || "这是愿望证据链的起点。"
    },
    ...(city
      ? [{
          type: "map" as const,
          title: `${city} 线索`,
          meta: city === "日常" ? "日常坐标" : "地图坐标",
          body: linkedEvent ? `关联到事件「${linkedEvent.title}」。` : "暂时没有明确事件，先保留可能地点。"
        }]
      : []),
    ...scoredPhotos.map(({ photo }) => ({
      type: "photo" as const,
      id: photo.id,
      title: photo.title,
      meta: [formatDate(photo.date), photo.location, photo.category].filter(Boolean).join(" · "),
      body: firstSentence(photo.caption || photo.story || "", "这张照片可能适合作为愿望证据。"),
      cover: photo.url
    })),
    ...scoredJournals.map(({ entry }) => ({
      type: "journal" as const,
      id: entry.id,
      title: entry.title,
      meta: `${formatDate(entry.date)} · ${moodMeta[entry.mood].label}`,
      body: firstSentence(entry.body, "这篇日记可以补足当时的心情。")
    })),
    ...scoredLetters.map(({ letter }) => ({
      type: "letter" as const,
      id: letter.id,
      title: `${letter.author} 的信`,
      meta: formatDate(letter.date),
      body: firstSentence(letter.body, "这封信可以作为愿望完成后的文字回声。")
    }))
  ];
  const score = items.length * 4 + (linkedEvent ? 6 : 0);
  return {
    kind: "curation",
    wishId: wish.id,
    wishTitle: wish.title,
    eventId: linkedEvent?.id,
    eventTitle: linkedEvent?.title,
    city,
    items,
    confidence: confidenceFromScore(score),
    certainty: certaintyFromScore(score)
  };
};

const buildSmallRitualTasks = (content: CoupleContent): AiSmallRitualTask[] => {
  const latestEvent = sortEventsByDateDesc(content.events)[0];
  const activeWish = content.wishes.find((wish) => wish.status !== "done");
  const recentPhoto = content.photos[0];
  return [
    {
      kind: "plan",
      id: "same-sky",
      title: "拍同一片天空",
      body: "不用约很久，只在今天各自拍一张天空，晚点放在一起。",
      steps: ["各自拍一张天空", "各写 10 个字", "放进素材篮或日记"],
      tags: ["照片", "日常", "轻仪式"],
      estimatedMinutes: 3,
      confidence: 0.74,
      certainty: "likely"
    },
    {
      kind: "plan",
      id: "fifty-words",
      title: "各写 50 字",
      body: latestEvent ? `围绕「${latestEvent.title}」各写 50 字，不需要写得完整。` : "各写 50 字今天想留下的东西。",
      steps: ["只写 50 字", "不互相修改", "愿意的话再归档成日记"],
      tags: ["日记", "双人", "不评判"],
      estimatedMinutes: 8,
      confidence: latestEvent ? 0.78 : 0.52,
      certainty: latestEvent ? "likely" : "possible"
    },
    {
      kind: "plan",
      id: "pick-photo",
      title: "互相选一张照片",
      body: recentPhoto ? `先从「${recentPhoto.title}」附近的照片开始选。` : "各自选一张最普通但想保存的照片。",
      steps: ["各选一张照片", "说一句为什么选它", "以后可放进拍立得墙"],
      tags: ["照片", "回忆", "拍立得"],
      estimatedMinutes: 5,
      confidence: recentPhoto ? 0.76 : 0.46,
      certainty: recentPhoto ? "likely" : "possible"
    },
    {
      kind: "plan",
      id: "wish-note",
      title: "给愿望补一句",
      body: activeWish ? `只给「${activeWish.title}」补一句今天能做的小动作。` : "从一个很小的新愿望开始。",
      steps: ["补一句", "不定 deadline", "需要时再拆下一步"],
      tags: ["愿望", "不催办", "轻安排"],
      estimatedMinutes: 4,
      confidence: activeWish ? 0.74 : 0.38,
      certainty: activeWish ? "likely" : "possible"
    }
  ];
};

const buildCapsuleRitual = (capsule: TimeCapsule, content: CoupleContent): AiCapsuleRitual => {
  const relatedEvent = sortEventsByDateDesc(content.events)
    .map((event) => ({ event, score: conceptScore(`${capsule.title} ${capsule.body}`, textForEvent(event), event) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)[0]?.event;
  const score = capsule.opened ? 16 : capsule.openDate <= todayDateKey() ? 12 : 5;
  return {
    kind: "curation",
    capsuleId: capsule.id,
    title: `${capsule.title} · 开封小仪式`,
    openingLine: capsule.opened ? "这颗胶囊已经开封，可以慢慢回看。" : "到了打开时间，先不要急着读完。",
    body: firstSentence(capsule.body, "这是一段以前留给现在的文字。"),
    steps: [
      "先一起读第一遍，不急着回应",
      "各自说一句现在最想留下的感受",
      relatedEvent ? `把它和「${relatedEvent.title}」放在一起回看` : "愿意的话补一张今天的照片",
      "最后决定要不要归档成新的日记"
    ],
    prompts: ["现在读到这段话，最意外的是什么？", "如果给当时的我们回一句，会写什么？"],
    keepsakeTitle: relatedEvent ? `和「${relatedEvent.title}」并排保存` : "生成一页开封纪念",
    confidence: confidenceFromScore(score),
    certainty: certaintyFromScore(score)
  };
};

const recommendPhotos = (content: CoupleContent, event?: MemoryEvent): AiPhotoRecommendation[] => {
  const targetText = event ? textForEvent(event) : "";
  return content.photos
    .map((photo) => {
      const score =
        (event?.linkedPhotoIds.includes(photo.id) ? 10 : 0) +
        (event && photo.location && normalize(targetText).includes(normalize(photo.location)) ? 5 : 0) +
        (photo.archiveTags?.some((tag) => event?.tags.includes(tag)) ? 4 : 0) +
        (photo.url ? 2 : 0);
      return { photo, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ photo, score }) => ({
      kind: "suggestion",
      photo,
      title: photo.title,
      reason: score >= 10 ? "已经和这段记忆关联，适合做封面。" : "地点或标签接近，适合放进同组照片。",
      confidence: confidenceFromScore(score),
      certainty: certaintyFromScore(score)
    }));
};

const buildPhotoRecommendation = (photo: Photo, score: number, reason: string): AiPhotoRecommendation => ({
  kind: "suggestion",
  photo,
  title: photo.title,
  reason,
  confidence: confidenceFromScore(score),
  certainty: certaintyFromScore(score)
});

const recommendPhotoSet = (content: CoupleContent): AiPhotoSelection => {
  const scored = content.photos
    .map((photo) => {
      const event = photo.eventId ? content.events.find((item) => item.id === photo.eventId) : null;
      const score =
        (photo.url ? 3 : 0) +
        (photo.eventId ? 5 : 0) +
        (photo.story ? 2 : 0) +
        (photo.archiveTags?.length ? 2 : 0) +
        (event?.pinned ? 2 : 0);
      return { photo, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.photo.date.localeCompare(a.photo.date));

  const coverBase = scored[0];
  const cover = coverBase
    ? buildPhotoRecommendation(coverBase.photo, coverBase.score + 4, "信息最完整，适合先作为故事封面。")
    : undefined;
  const groupKey = coverBase?.photo.location || coverBase?.photo.category || coverBase?.photo.albumId || "";
  const group = scored
    .filter((item) => {
      if (!groupKey) return true;
      return item.photo.location === groupKey || item.photo.category === groupKey || item.photo.albumId === coverBase?.photo.albumId;
    })
    .slice(0, 6)
    .map((item) => buildPhotoRecommendation(item.photo, item.score, "地点、相册或标签接近，适合放进同一组。"));
  const polaroidWall = scored
    .slice(0, 3)
    .map((item) => buildPhotoRecommendation(item.photo, item.score + 2, "画面和说明都比较完整，适合拍立得墙。"));

  return {
    kind: "suggestion",
    cover,
    group,
    polaroidWall,
    reason: cover ? "先挑封面，再补同组照片，最后给拍立得墙留 3 张最稳的。" : "还没有可推荐的照片，可以先从素材收件箱上传一张。",
    confidence: cover ? 0.78 : 0.24,
    certainty: cover ? "likely" : "possible"
  };
};

const extractScreenshot = (item: Pick<MaterialInboxItem, "title" | "body" | "date" | "sourceName" | "tags">): AiScreenshotExtraction => {
  const text = `${item.title} ${item.body} ${item.sourceName ?? ""} ${item.tags.join(" ")}`;
  const keywords = keywordsFromText(text);
  const date = inferDateFromText(text, item.date || todayDateKey());
  const title = keywords.includes("吃饭") || keywords.includes("火锅")
    ? "一次关于吃饭的聊天"
    : keywords.includes("想念")
      ? "一次互相想念的聊天"
      : "一段可以归档的聊天";
  const summary = firstSentence(item.body, "这张截图里有一段值得保存的对话，可以先整理成事件草稿。");

  return {
    kind: "suggestion",
    title,
    date,
    keywords: keywords.length ? keywords : ["聊天截图", "待整理"],
    eventSummary: summary,
    draftSeed: `${date} ${title}：${summary}`,
    confidence: item.body.trim() ? 0.72 : 0.42,
    certainty: item.body.trim() ? "likely" : "possible"
  };
};

const buildVoiceDiaryDraft = (transcript: string, date = todayDateKey()): AiVoiceDiaryDraft => {
  const text = transcript.trim();
  const keywords = keywordsFromText(text);
  const title = keywords.includes("想念")
    ? "一段想念的声音日记"
    : keywords.includes("晚霞")
      ? "关于晚霞的声音日记"
      : "今天的声音日记";
  const summary = firstSentence(text, "这段声音还需要补一句文字，我再帮你整理成事件草稿。");
  return {
    kind: "draft",
    title,
    date,
    transcript: text,
    keywords: keywords.length ? keywords : ["声音日记", "待整理"],
    draftSeed: `${date} ${title}：${summary}`,
    confidence: text ? 0.76 : 0.22,
    certainty: text ? "likely" : "possible"
  };
};

const buildIncompleteReminders = (content: CoupleContent): AiIncompleteReminder[] =>
  sortEventsByDateDesc(content.events)
    .filter((event) => !event.linkedPhotoIds.length || !event.linkedJournalIds.length)
    .slice(0, 6)
    .map((event) => {
      const needsPhoto = !event.linkedPhotoIds.length;
      return {
        kind: "warning",
        target: { type: "event", id: event.id },
        title: needsPhoto ? "这段记忆差一张照片会更完整" : "这段记忆差一句日记会更完整",
        body: `《${event.title}》已经有事件骨架，补上${needsPhoto ? "一张现场照片或截图" : "一句当时的心情"}，以后回看会更有画面。`,
        action: needsPhoto ? "去素材篮找照片" : "补一句日记",
        confidence: 0.74,
        certainty: "likely"
      };
    });

const contentDigest = (content: CoupleContent) => ({
  today: todayDateKey(),
  config: {
    coupleName: content.config.coupleName,
    heroTitle: content.config.heroTitle,
    heroSubtitle: content.config.heroSubtitle,
    heroImage: content.config.heroImage
  },
  events: content.events.slice(0, 24).map((event) => ({
    id: event.id,
    kind: event.kind,
    title: event.title,
    date: event.date,
    summary: event.summary,
    city: getEventCity(event),
    location: event.location,
    mood: event.mood,
    tags: event.tags,
    cover: getEventCover(content, event),
    linkedPhotoIds: event.linkedPhotoIds,
    linkedJournalIds: event.linkedJournalIds,
    linkedMailboxIds: event.linkedMailboxIds,
    linkedWishIds: event.linkedWishIds
  })),
  photos: content.photos.slice(0, 30).map((photo) => ({
    id: photo.id,
    title: photo.title,
    caption: photo.caption,
    date: photo.date,
    url: photo.url,
    category: photo.category,
    location: photo.location,
    story: photo.story,
    albumId: photo.albumId,
    eventId: photo.eventId,
    archiveTags: photo.archiveTags
  })),
  journals: content.journalEntries.slice(0, 20).map((entry) => ({
    id: entry.id,
    title: entry.title,
    body: entry.body,
    date: entry.date,
    mood: entry.mood,
    tags: entry.tags,
    isPrivate: entry.isPrivate,
    eventId: entry.eventId
  })),
  mailbox: content.mailbox.slice(0, 20).map((letter) => ({
    id: letter.id,
    author: letter.author,
    body: letter.body,
    date: letter.date,
    eventId: letter.eventId,
    response: letter.response,
    pinned: letter.pinned
  })),
  wishes: content.wishes.slice(0, 20).map((wish) => ({
    id: wish.id,
    title: wish.title,
    category: wish.category,
    status: wish.status,
    targetDate: wish.targetDate,
    note: wish.note,
    eventId: wish.eventId,
    completedMemoryId: wish.completedMemoryId
  })),
  occasions: content.occasions.slice(0, 12).map((occasion) => ({
    id: occasion.id,
    title: occasion.title,
    date: occasion.date,
    displayDate: occasion.displayDate,
    note: occasion.note,
    giftPlan: occasion.giftPlan,
    heroImage: occasion.heroImage
  })),
  timeCapsules: content.timeCapsules.slice(0, 12).map((capsule) => ({
    id: capsule.id,
    title: capsule.title,
    author: capsule.author,
    body: capsule.body,
    openDate: capsule.openDate,
    opened: capsule.opened
  })),
  quests: content.quests.slice(0, 12).map((quest) => ({
    id: quest.id,
    title: quest.title,
    body: quest.body,
    status: quest.status,
    proof: quest.proof
  }))
});

const modelInstructions =
  "这是情侣私密记忆应用。输出要具体、温柔、可编辑；不要关系打分，不要替用户做决定，不要自动公开或发送内容。所有推荐必须能追溯到 payload 中的现有数据。";

const normalizeModelError = (error: unknown) => (error instanceof Error ? error.message : String(error));

const requestDeepSeekObject = async <T extends object>(
  task: string,
  payload: unknown,
  fallback: T,
  instructions = modelInstructions,
  maxTokens = 3200
): Promise<T> => {
  try {
    const result = await askDeepSeekJson<T>({ task, instructions, payload, example: fallback, maxTokens });
    return { ...fallback, ...(result && typeof result === "object" ? result : {}) } as T;
  } catch (error) {
    console.warn(`[DeepSeek] ${task} failed: ${normalizeModelError(error)}`);
    return fallback;
  }
};

const requestDeepSeekArray = async <T>(
  task: string,
  payload: unknown,
  fallback: T[],
  instructions = modelInstructions,
  maxTokens = 3200
): Promise<T[]> => {
  const result = await requestDeepSeekObject(task, payload, { items: fallback }, instructions, maxTokens);
  return Array.isArray(result.items) ? result.items as T[] : fallback;
};

const firstEventForAi = (content: CoupleContent) => sortEventsByDateDesc(content.events)[0] ?? content.events[0] ?? null;
const firstPhotoForAi = (content: CoupleContent) => content.photos[0] ?? null;
const viewTarget = (view: AppView): AiTarget => ({ type: "view", view });

const fallbackSearch = (query: string, _content: CoupleContent): AiSearchResult => ({
  kind: "suggestion",
  query,
  answer: "正在分析这批记忆，稍等一下就会给出线索。",
  confidence: 0.2,
  certainty: "possible",
  chips: ["最近一次想念", "成都有哪些记忆", "和吃饭有关的旅行", "今年的愿望"],
  results: []
});

const fallbackRoute = (_query: string, _content: CoupleContent): AiRouteResult => ({
  kind: "route",
  answer: "正在整理路线。",
  routeTitle: "路线整理中",
  matchedEventIds: [],
  matchedCities: [],
  tags: ["路线"],
  routeNarration: [],
  confidence: 0.2,
  certainty: "possible",
  relationLine: "正在等待城市和事件关系。"
});

const fallbackSignalDraft = (seed: string, content: CoupleContent): AiSignalDraft => ({
  title: "记忆草稿",
  date: todayDateKey(),
  kind: "daily",
  city: "日常",
  summary: seed.trim() || "正在把这段内容整理成可编辑事件。",
  tags: "待整理",
  author: "我们",
  mood: "happy",
  photoTitle: "",
  journalBody: "",
  letterBody: "",
  wishTitle: "",
  relatedPhotos: [],
  relatedJournals: [],
  relatedLetters: [],
  relatedWishes: [],
  completionTips: content.photos.length ? ["可以稍后再确认关联照片。"] : ["可以先补一张真实照片。"]
});

const fallbackMailDraft = (body: string): MailDraft => ({
  body: body.trim() || "正在生成草稿，请稍后再试。",
  note: "草稿暂未返回，内容没有自动发送。"
});

const fallbackMemoryCuration = (event: MemoryEvent, content: CoupleContent): MemoryCuration => ({
  filmTitle: `回忆策展 · ${event.title}`,
  polaroidLine: event.summary,
  narration: "正在重新整理这段记忆的叙事、关键词和隐藏关联。",
  relationKeywords: event.tags.slice(0, 6),
  hiddenLinks: [],
  storyLine: [`${formatDate(event.date)}：${event.title}`]
});

const fallbackBlindBox = (content: CoupleContent): AiBlindBox | null => {
  const event = firstEventForAi(content);
  if (!event) return null;
  return {
    kind: "curation",
    event,
    title: "回忆盲盒整理中",
    line: event.summary,
    meta: `${formatDate(event.date)} · ${getEventCity(event)}`,
    cover: getEventCover(content, event),
    confidence: 0.22,
    certainty: "possible"
  };
};

const fallbackTodayNudge = (content: CoupleContent): AiTodayNudge => ({
  kind: "plan",
  title: "今日小安排",
  body: "正在根据最近的信件、愿望和纪念日整理一个轻量建议。",
  action: "稍后查看",
  target: content.wishes[0] ? { type: "wish", id: content.wishes[0].id } : viewTarget("interaction"),
  confidence: 0.2,
  certainty: "possible"
});

const fallbackPrivacyWarnings = (_content: CoupleContent): AiPrivacyWarning[] => [];

const fallbackPhotoRecommendation = (photo: Photo): AiPhotoRecommendation => ({
  kind: "suggestion",
  photo,
  title: photo.title,
  reason: "正在判断这张照片适合放在哪里。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackPhotoSet = (content: CoupleContent): AiPhotoSelection => {
  const photos = content.photos.slice(0, 3).map(fallbackPhotoRecommendation);
  return {
    kind: "suggestion",
    cover: photos[0],
    group: photos,
    polaroidWall: photos,
    reason: "正在从真实照片里挑封面、同组照片和拍立得墙。",
    confidence: 0.22,
    certainty: "possible"
  };
};

const fallbackScreenshot = (item: Pick<MaterialInboxItem, "title" | "body" | "date" | "sourceName" | "tags">): AiScreenshotExtraction => ({
  kind: "suggestion",
  title: item.title || "截图整理",
  date: item.date || todayDateKey(),
  keywords: item.tags.length ? item.tags : ["截图", "待整理"],
  eventSummary: item.body || "正在识别截图里的事件线索。",
  draftSeed: item.body || "正在生成记录草稿。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackVoiceDiary = (transcript: string, date = todayDateKey()): AiVoiceDiaryDraft => ({
  kind: "draft",
  title: "声音日记",
  date,
  transcript,
  keywords: ["声音日记", "待整理"],
  draftSeed: transcript || "正在把声音转写整理成日记草稿。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackTone = (text: string): AiToneNoiseResult => ({
  kind: "warning",
  title: "语气分析中",
  original: text,
  softened: text || "先写一句想说的话。",
  note: "这里只调整表达强度，不判断谁对谁错。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackVoiceMemory = (_content: CoupleContent, seed: string): AiVoiceMemory => ({
  kind: "suggestion",
  phrases: ["慢慢说", "我会认真听", "先抱一下"],
  signature: "正在学习常用表达",
  draft: seed || "正在生成更贴近你们口吻的草稿。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackLongLetter = (fragments: string): AiLongLetterDraft => {
  const originalLines = compact(fragments.split(/\n+/));
  const sections = [
    { title: "先说重点", body: originalLines[0] ?? "正在整理这封长信。" }
  ];
  return {
    kind: "draft",
    title: "长信草稿",
    body: sections.map((section) => `${section.title}\n${section.body}`).join("\n\n"),
    sections,
    originalLines,
    confidence: 0.22,
    certainty: "possible"
  };
};

const fallbackQuestions = (_content: CoupleContent): AiQuestionCard[] => [
  {
    kind: "suggestion",
    question: "今晚最想一起保存哪一个小瞬间？",
    reason: "正在生成更贴合当前素材的问题。",
    tags: ["回忆", "双人问答"],
    confidence: 0.22,
    certainty: "possible"
  }
];

const fallbackRepair = (text: string): AiRepairReview => ({
  kind: "curation",
  neutralSummary: text || "正在整理事实摘要。",
  facts: text ? [text] : ["等待输入"],
  repairSteps: ["先把事实说清楚", "再说各自感受", "最后约定一个轻收尾"],
  boundary: "这里只整理事实和修复动作，不做关系评分。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackDraftPrivacy = (_text: string): AiDraftPrivacyWarning => ({
  kind: "warning",
  title: "私密判断中",
  body: "正在判断这段内容更适合私密保存还是共享。",
  suggestedVisibility: "private",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackAnniversary = (content: CoupleContent, occasionId?: string): AiAnniversaryExhibition => {
  const occasion = content.occasions.find((item) => item.id === occasionId) ?? content.occasions[0];
  const event = firstEventForAi(content);
  const timeline = content.events.slice(0, 4).map((item) => eventToTimelineItem(content, item));
  return {
    kind: "curation",
    title: `${occasion?.title ?? "纪念日"}展厅`,
    subtitle: occasion?.displayDate ?? "纪念日展厅",
    occasionTitle: occasion?.title ?? "纪念日",
    cover: occasion?.heroImage ?? (event ? getEventCover(content, event) : content.config.heroImage),
    intro: "正在根据事件、照片、信件和愿望重新排布展厅。",
    timeline,
    photos: content.photos.slice(0, 3).map(photoToAsset),
    letters: content.mailbox.slice(0, 3).map(letterToAsset),
    wishes: content.wishes.slice(0, 3).map(wishToAsset),
    confidence: 0.22,
    certainty: "possible"
  };
};

const fallbackMonthly = (content: CoupleContent, month = nearestMonth(content)): AiMonthlyBooklet => ({
  kind: "curation",
  month,
  title: `${toMonthLabel(month)} · 月度小册子`,
  cover: firstEventForAi(content) ? getEventCover(content, firstEventForAi(content) as MemoryEvent) : content.config.heroImage,
  summary: "正在生成这个月的小册子摘要。",
  directory: ["封面", "时间线", "照片", "信件", "愿望"],
  chapters: [
    { title: "本月时间线", body: "正在整理章节。", eventIds: content.events.filter((event) => event.date.startsWith(month)).map((event) => event.id).slice(0, 4) }
  ],
  photos: content.photos.filter((photo) => photo.date.startsWith(month)).slice(0, 3).map(photoToAsset),
  letters: content.mailbox.filter((letter) => letter.date.startsWith(month)).slice(0, 3).map(letterToAsset),
  wishes: content.wishes.filter((wish) => wish.targetDate.startsWith(month)).slice(0, 3).map(wishToAsset),
  confidence: 0.22,
  certainty: "possible"
});

const fallbackAnnual = (content: CoupleContent, year = nearestYear(content)): AiAnnualReview => ({
  kind: "curation",
  year,
  title: `${year} 年度回顾`,
  subtitle: "年度回顾整理中",
  cover: firstEventForAi(content) ? getEventCover(content, firstEventForAi(content) as MemoryEvent) : content.config.heroImage,
  savedTogether: [`${content.events.filter((event) => event.date.startsWith(year)).length} 段故事`, `${content.photos.filter((photo) => photo.date.startsWith(year)).length} 张照片`],
  chapters: [
    { title: "今年的记忆", body: "正在重新归纳这一年的线索。", eventIds: content.events.filter((event) => event.date.startsWith(year)).map((event) => event.id).slice(0, 4) }
  ],
  keywords: ["回忆", "整理"],
  closing: "正在生成年度收尾。",
  confidence: 0.22,
  certainty: "possible"
});

const fallbackTemplates = (content: CoupleContent): AiStoryExhibitTemplate[] => [
  {
    kind: "curation",
    template: "firstMeet",
    label: "第一次见面",
    title: "模板整理中",
    layout: "封面 + 时间线 + 文字证据",
    hero: firstEventForAi(content) ? eventToTimelineItem(content, firstEventForAi(content) as MemoryEvent) : undefined,
    slots: [
      { title: "封面底片", body: "等待匹配最合适的照片。", assetType: "photo" },
      { title: "事件证据", body: "等待匹配事件。", assetType: "event" },
      { title: "文字回声", body: "等待匹配信件或日记。", assetType: "letter" }
    ],
    confidence: 0.22,
    certainty: "possible"
  }
];

const fallbackOrganizer = (_content: CoupleContent): OrganizerSuggestion[] => [
  {
    id: "deepseek-organizer",
    title: "正在整理",
    body: "稍等一下，会根据缺照片、未回应信件和愿望生成建议。",
    action: "等待建议返回",
    tone: "blue"
  }
];

const fallbackIncomplete = (_content: CoupleContent): AiIncompleteReminder[] => [];

const fallbackWishSteps = (content: CoupleContent): AiWishGentleStep[] =>
  content.wishes.filter((wish) => wish.status !== "done").slice(0, 3).map((wish) => ({
    kind: "plan",
    wishId: wish.id,
    wishTitle: wish.title,
    stepTitle: `拆解「${wish.title}」`,
    todayStep: "正在把这个愿望拆成今天能做的一小步。",
    timeBox: "5 分钟",
    reason: "等待建议返回。",
    confidence: 0.22,
    certainty: "possible"
  }));

const fallbackGiftIdeas = (_content: CoupleContent): AiGiftIdea[] => [
  {
    kind: "suggestion",
    id: "deepseek-gift",
    title: "礼物灵感整理中",
    subtitle: "等待建议返回",
    reason: "会结合愿望、纪念日和最近信件生成更贴近的灵感。",
    materials: ["照片", "一句话", "一个小动作"],
    confidence: 0.22,
    certainty: "possible"
  }
];

const fallbackWishEvidence = (content: CoupleContent, wish: Wish): AiWishEvidenceChain => ({
  kind: "curation",
  wishId: wish.id,
  wishTitle: wish.title,
  city: "日常",
  items: [
    {
      type: "wish",
      id: wish.id,
      title: wish.title,
      meta: `${wishStatusLabels[wish.status]} · ${formatDate(wish.targetDate)}`,
      body: wish.note || "正在查找愿望证据链。"
    },
    ...content.photos.slice(0, 1).map((photo) => ({
      type: "photo" as const,
      id: photo.id,
      title: photo.title,
      meta: formatDate(photo.date),
      body: photo.caption,
      cover: photo.url
    }))
  ],
  confidence: 0.22,
  certainty: "possible"
});

const fallbackSmallTasks = (_content: CoupleContent): AiSmallRitualTask[] => [
  {
    kind: "plan",
    id: "deepseek-small-task",
    title: "小仪式整理中",
    body: "正在生成一个低负担、可归档的小动作。",
    steps: ["等候生成", "确认后再归档"],
    tags: ["小仪式"],
    estimatedMinutes: 5,
    confidence: 0.22,
    certainty: "possible"
  }
];

const fallbackCapsule = (capsule: TimeCapsule): AiCapsuleRitual => ({
  kind: "curation",
  capsuleId: capsule.id,
  title: `${capsule.title} · 开封仪式`,
  openingLine: "正在生成开封仪式。",
  body: capsule.body,
  steps: ["先一起读一遍", "各自说一句现在的感受"],
  prompts: ["现在读到这段话，最想回应什么？"],
  keepsakeTitle: "开封纪念",
  confidence: 0.22,
  certainty: "possible"
});

const jsonTask = <T extends object>(task: string, payload: unknown, fallback: T, maxTokens?: number) =>
  requestDeepSeekObject(task, payload, fallback, modelInstructions, maxTokens);

const jsonArrayTask = <T>(task: string, payload: unknown, fallback: T[], maxTokens?: number) =>
  requestDeepSeekArray(task, payload, fallback, modelInstructions, maxTokens);

const remoteAiEngine = {
  search: (query: string, content: CoupleContent): Promise<AiSearchResult> =>
    jsonTask("全站回忆语义搜索。返回 answer、chips 和最多 8 个 results；result.target 必须使用 payload 中真实存在的 id。", { query, content: contentDigest(content) }, fallbackSearch(query, content), 3600),
  route: {
    memoryMap: (query: string, content: CoupleContent): Promise<AiRouteResult> =>
      jsonTask("地图路线导游。根据 query 找相关城市和事件，返回 matchedEventIds、matchedCities、routeNarration、relationLine。", { query, content: contentDigest(content) }, fallbackRoute(query, content), 2600)
  },
  write: {
    recordDraft: (seed: string, content: CoupleContent): Promise<AiSignalDraft> =>
      jsonTask("把一句记忆碎片整理成可编辑事件草稿，并推荐可关联的照片、日记、信件和愿望。", { seed, content: contentDigest(content) }, fallbackSignalDraft(seed, content), 3800),
    mailboxLetter: (body: string, tone: MailTone, length: MailLength = "medium"): Promise<MailDraft> =>
      jsonTask("根据用户原句、语气和篇幅生成一封可编辑信箱草稿，不要自动发送。", { body, tone, length, toneLabel: mailToneLabels[tone], lengthLabel: mailLengthLabels[length] }, fallbackMailDraft(body), 1800),
    mailboxReply: (letter: MailboxLetter, tone: MailTone, length: MailLength = "short"): Promise<MailDraft> =>
      jsonTask("根据来信生成可编辑回应草稿，不要自动发送。", { letter, tone, length, toneLabel: mailToneLabels[tone], lengthLabel: mailLengthLabels[length] }, fallbackMailDraft(letter.body), 1800)
  },
  expression: {
    softenTone: (text: string): Promise<AiToneNoiseResult> =>
      jsonTask("语气降噪。把可能过硬的表达改写为更清楚、更不伤人的表达，只调整表达强度。", { text }, fallbackTone(text), 1400),
    voiceMemory: (content: CoupleContent, seed: string): Promise<AiVoiceMemory> =>
      jsonTask("学习现有信件和日记里的常用口吻，生成本次表达草稿。", { seed, content: contentDigest(content) }, fallbackVoiceMemory(content, seed), 2000),
    longLetter: (fragments: string, content: CoupleContent): Promise<AiLongLetterDraft> =>
      jsonTask("把多行碎片整理成长信，返回 sections、body 和保留 originalLines。", { fragments, content: contentDigest(content) }, fallbackLongLetter(fragments), 2600),
    questionCards: (content: CoupleContent): Promise<AiQuestionCard[]> =>
      jsonArrayTask("生成 3 张双人问答卡，问题要能自然归档成日记。", { content: contentDigest(content) }, fallbackQuestions(content), 2000),
    repairReview: (text: string): Promise<AiRepairReview> =>
      jsonTask("复盘卡片。只整理事实、修复步骤和边界，不判断对错。", { text }, fallbackRepair(text), 1800),
    draftPrivacy: (text: string): Promise<AiDraftPrivacyWarning> =>
      jsonTask("私密内容保护。判断内容更适合 private 还是 shared，并解释原因。", { text }, fallbackDraftPrivacy(text), 1300)
  },
  curate: {
    event: (event: MemoryEvent, content: CoupleContent): Promise<MemoryCuration> =>
      jsonTask("单个事件策展。生成 filmTitle、polaroidLine、narration、relationKeywords、hiddenLinks、storyLine。", { event, content: contentDigest(content) }, fallbackMemoryCuration(event, content), 2600),
    blindBox: (content: CoupleContent): Promise<AiBlindBox | null> => {
      const fallback = fallbackBlindBox(content);
      return fallback ? jsonTask("回忆盲盒。选一段最适合今天打开的真实事件，返回完整 AiBlindBox。", { content: contentDigest(content) }, fallback, 2200) : Promise.resolve(null);
    },
    anniversaryExhibition: (content: CoupleContent, occasionId?: string): Promise<AiAnniversaryExhibition> =>
      jsonTask("纪念日展厅。围绕指定 occasion 生成展览标题、intro、timeline、photos、letters、wishes。", { occasionId, content: contentDigest(content) }, fallbackAnniversary(content, occasionId), 4200),
    monthlyBooklet: (content: CoupleContent, month = nearestMonth(content)): Promise<AiMonthlyBooklet> =>
      jsonTask("月度小册子。根据指定月份生成摘要、目录、章节和可展示资产。", { month, content: contentDigest(content) }, fallbackMonthly(content, month), 4200),
    annualReview: (content: CoupleContent, year = nearestYear(content)): Promise<AiAnnualReview> =>
      jsonTask("年度回顾。根据指定年份生成 savedTogether、chapters、keywords 和 closing。", { year, content: contentDigest(content) }, fallbackAnnual(content, year), 4200),
    storyTemplates: (content: CoupleContent): Promise<AiStoryExhibitTemplate[]> =>
      jsonArrayTask("故事展厅模板。返回 firstMeet、trip、repair、birthday 四类模板，尽量匹配真实事件。", { content: contentDigest(content) }, fallbackTemplates(content), 3600)
  },
  clean: {
    organizerSuggestions: (content: CoupleContent): Promise<OrganizerSuggestion[]> =>
      jsonArrayTask("整理管家。找缺照片、未归档素材、未回应信件和愿望证据链，返回最多 4 条建议。", { content: contentDigest(content) }, fallbackOrganizer(content), 2200),
    incompleteReminders: (content: CoupleContent): Promise<AiIncompleteReminder[]> =>
      jsonArrayTask("未完成提醒。找最值得补照片、日记或信件的事件，返回最多 6 条。", { content: contentDigest(content) }, fallbackIncomplete(content), 2200)
  },
  protect: {
    privateContent: (content: CoupleContent): Promise<AiPrivacyWarning[]> =>
      jsonArrayTask("私密内容扫描。只提示潜在隐私风险，不自动公开或修改。", { content: contentDigest(content) }, fallbackPrivacyWarnings(content), 2200)
  },
  recommend: {
    photos: (content: CoupleContent, event?: MemoryEvent): Promise<AiPhotoRecommendation[]> =>
      jsonArrayTask("照片推荐。为指定事件挑选真实照片，返回 photo 对象和 reason。", { event, content: contentDigest(content) }, event && content.photos.length ? content.photos.slice(0, 3).map(fallbackPhotoRecommendation) : [], 2200),
    photoSet: (content: CoupleContent): Promise<AiPhotoSelection> =>
      jsonTask("照片选片师。根据真实照片挑封面、同组照片和拍立得墙。", { content: contentDigest(content) }, fallbackPhotoSet(content), 2600)
  },
  ritual: {
    wishSteps: (content: CoupleContent): Promise<AiWishGentleStep[]> =>
      jsonArrayTask("愿望温柔拆解。每个未完成愿望给今天能做的一小步。", { content: contentDigest(content) }, fallbackWishSteps(content), 2600),
    giftIdeas: (content: CoupleContent): Promise<AiGiftIdea[]> =>
      jsonArrayTask("礼物灵感库。结合愿望、纪念日和最近表达生成礼物灵感。", { content: contentDigest(content) }, fallbackGiftIdeas(content), 2600),
    wishEvidenceChain: (content: CoupleContent, wish: Wish): Promise<AiWishEvidenceChain> =>
      jsonTask("愿望证据链。为指定愿望串起真实照片、日记、信件、地图和事件线索。", { wish, content: contentDigest(content) }, fallbackWishEvidence(content, wish), 3000),
    smallTasks: (content: CoupleContent): Promise<AiSmallRitualTask[]> =>
      jsonArrayTask("双人小仪式任务。生成低负担、可归档的小动作。", { content: contentDigest(content) }, fallbackSmallTasks(content), 2600),
    capsuleRitual: (capsule: TimeCapsule, content: CoupleContent): Promise<AiCapsuleRitual> =>
      jsonTask("时间胶囊开封仪式。根据胶囊内容和上下文生成步骤、prompt 和纪念标题。", { capsule, content: contentDigest(content) }, fallbackCapsule(capsule), 2400)
  },
  extract: {
    screenshot: (item: Pick<MaterialInboxItem, "title" | "body" | "date" | "sourceName" | "tags">): Promise<AiScreenshotExtraction> =>
      jsonTask("聊天截图文字整理。根据截图标题、摘录和来源名生成事件标题、日期、关键词、摘要和草稿 seed。", { item }, fallbackScreenshot(item), 1800),
    voiceDiary: (transcript: string, date = todayDateKey()): Promise<AiVoiceDiaryDraft> =>
      jsonTask("声音日记整理。根据转写文本生成标题、关键词和可归档草稿。", { transcript, date }, fallbackVoiceDiary(transcript, date), 1800)
  },
  plan: {
    gentle: (content: CoupleContent): Promise<PlanSuggestion[]> =>
      jsonArrayTask("轻量安排。把愿望、纪念日和最近信件拆成不催办的计划建议。", { content: contentDigest(content) }, fallbackOrganizer(content).map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.action,
        steps: [item.body],
        note: "正在生成更完整的小安排。",
        tone: item.tone
      })), 2600),
    todayNudge: (content: CoupleContent): Promise<AiTodayNudge> =>
      jsonTask("今日轻提醒。只给一个适合今天做的小建议，并返回可打开的 target。", { content: contentDigest(content) }, fallbackTodayNudge(content), 2000)
  }
};

export const aiFallbacks = {
  search: fallbackSearch,
  route: {
    memoryMap: fallbackRoute
  },
  write: {
    recordDraft: fallbackSignalDraft,
    mailboxLetter: fallbackMailDraft,
    mailboxReply: (letter: MailboxLetter) => fallbackMailDraft(letter.body)
  },
  expression: {
    softenTone: fallbackTone,
    voiceMemory: fallbackVoiceMemory,
    longLetter: fallbackLongLetter,
    questionCards: fallbackQuestions,
    repairReview: fallbackRepair,
    draftPrivacy: fallbackDraftPrivacy
  },
  curate: {
    event: fallbackMemoryCuration,
    blindBox: fallbackBlindBox,
    anniversaryExhibition: fallbackAnniversary,
    monthlyBooklet: fallbackMonthly,
    annualReview: fallbackAnnual,
    storyTemplates: fallbackTemplates
  },
  clean: {
    organizerSuggestions: fallbackOrganizer,
    incompleteReminders: fallbackIncomplete
  },
  protect: {
    privateContent: fallbackPrivacyWarnings
  },
  recommend: {
    photos: (_content: CoupleContent, event?: MemoryEvent) => event ? [] : [],
    photoSet: fallbackPhotoSet
  },
  ritual: {
    wishSteps: fallbackWishSteps,
    giftIdeas: fallbackGiftIdeas,
    wishEvidenceChain: fallbackWishEvidence,
    smallTasks: fallbackSmallTasks,
    capsuleRitual: fallbackCapsule
  },
  extract: {
    screenshot: fallbackScreenshot,
    voiceDiary: fallbackVoiceDiary
  },
  plan: {
    gentle: (content: CoupleContent): PlanSuggestion[] =>
      fallbackOrganizer(content).map((item) => ({
        id: item.id,
        title: item.title,
        subtitle: item.action,
        steps: [item.body],
        note: "正在生成更完整的小安排。",
        tone: item.tone
      })),
    todayNudge: fallbackTodayNudge
  }
};

export const aiEngine = remoteAiEngine;
