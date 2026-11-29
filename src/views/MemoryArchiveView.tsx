import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ErrorInfo, FocusEvent, PointerEvent, ReactNode, SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import {
  BadgeCheck,
  ArrowLeft,
  ArrowRight,
  BookHeart,
  CakeSlice,
  CalendarDays,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  Gift,
  HeartHandshake,
  ImageDown,
  Images,
  LayoutTemplate,
  LockKeyhole,
  Mail,
  MapPinned,
  MessageCircle,
  Route,
  Search,
  Sparkles,
  X
} from "lucide-react";
import type {
  ConfirmationRole,
  CoupleContent,
  MemoryAlbum,
  MemoryEvent,
  MemoryEventKind,
  Photo,
  PhotoBatchImportDraft,
  VisibilityScope
} from "../content";
import {
  aiEngine,
  aiFallbacks,
  type AiAnnualReview,
  type AiAnniversaryExhibition,
  type AiExhibitAsset,
  type AiExportBook,
  type AiMonthlyBooklet,
  type AiStoryExhibitTemplate,
  type AiStoryTemplateKind
} from "../aiEngine";
import {
  eventKindLabels,
  buildActionableReport,
  findNextOccasion,
  formatDate,
  formatDateKey,
  getAllTags,
  getEventCity,
  getEventCover,
  getRelated,
  type NextOccasion
} from "../domain";
import { useAiResult } from "../hooks/useAiResult";
import { useBodyScrollLock, useDialogFocusTrap } from "../hooks/useDialogFocusTrap";
import { isHostedSpace } from "../hostedSpace";
import { cityThemeVars, coverPaletteVars } from "../theme";
import { EmptyState, Field, SectionHeader, SelectField, Tag } from "../components/Primitives";
import "./MemoryArchiveView.css";

const uniqueText = (items: string[]) => Array.from(new Set(items.filter(Boolean)));
const uniqueByUrl = <T extends { url?: string; coverUrl?: string }>(items: T[]) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.url || item.coverUrl || "";
    if (!key || seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};
const thumbUrl = (url: string) => {
  const marker = "/love-photos/";
  if (!url.includes(marker) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }

  return url.replace(marker, "/love-photo-thumbs/");
};

const restorePhotoSource = (event: SyntheticEvent<HTMLImageElement>, url: string) => {
  if (event.currentTarget.getAttribute("src") !== url) {
    event.currentTarget.src = url;
  }
};

type PreviewPhoto = Pick<Photo, "id" | "title" | "url"> & Partial<Pick<Photo, "caption" | "story" | "date" | "location">>;

const getAlbumEvent = (events: MemoryEvent[], album: MemoryAlbum) =>
  events.find((event) => event.id === album.eventId) ??
  events.find((event) => event.linkedAlbumIds.includes(album.id));

const archiveAlbumLabel = (album: MemoryAlbum) =>
  album.city && album.title === `${album.city}${album.date.replaceAll("-", "")}` ? album.city : album.title;

const archiveImprintDate = (value: string) => formatDate(value).replaceAll("/", ".");

function focusArchiveSection(section: HTMLElement | null) {
  if (!section) {
    return;
  }
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  section.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth", block: "start" });
  section.focus({ preventScroll: true });
}

function keepArchiveSummaryVisible(event: FocusEvent<HTMLElement>) {
  if (event.currentTarget.matches(":focus-visible")) {
    event.currentTarget.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
}
const maxBatchImportPhotos = 24;

const imageFilePattern = /\.(png|jpe?g|webp|gif|avif)$/i;

const isImageFile = (file: File) => file.type.startsWith("image/") || imageFilePattern.test(file.name);

const toDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const guessDateFromFile = (file: File) => {
  const normalized = file.name.replace(/[年月]/g, "-").replace(/[日号]/g, "");
  const match = normalized.match(/(20\d{2})[-_.\s]?(0?[1-9]|1[0-2])[-_.\s]?(0?[1-9]|[12]\d|3[01])?/);
  if (match) {
    const year = match[1];
    const month = String(Number(match[2])).padStart(2, "0");
    const day = String(Number(match[3] ?? "1")).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  return toDateKey(new Date(file.lastModified || Date.now()));
};

const guessCityFromFile = (fileName: string, cities: string[], fallback: string) => {
  const source = fileName.toLowerCase();
  const candidates = uniqueText([...cities, fallback, "成都", "重庆", "深圳", "西安", "嘉峪关"]);
  return candidates.find((item) => item && source.includes(item.toLowerCase())) || fallback || "日常";
};

const guessKindFromFiles = (files: File[]): MemoryEventKind => {
  const text = files.map((file) => file.name).join(" ").toLowerCase();
  if (/trip|travel|旅行|出游|航班|酒店/.test(text)) {
    return "trip";
  }
  if (/food|meal|dinner|lunch|火锅|吃饭|晚餐|午餐/.test(text)) {
    return "meal";
  }
  if (/birthday|anniversary|festival|newyear|生日|纪念|跨年|新年|节日/.test(text)) {
    return "festival";
  }
  return "daily";
};

const formatImportTitle = (city: string, date: string) => {
  const [year, month] = date.split("-");
  return `${city || "日常"} ${year}年${month}月相册`;
};

const visibilityLabels: Record<Extract<VisibilityScope, "private" | "shared">, string> = {
  private: "仅自己可见",
  shared: "双方可见"
};

const confirmationLabels: Record<ConfirmationRole, string> = {
  mine: "我已确认",
  partner: "对方确认"
};

const confirmationRoles: ConfirmationRole[] = ["mine", "partner"];

const confirmationCount = (event?: MemoryEvent | null) =>
  confirmationRoles.filter((role) => Boolean(event?.confirmation?.[role])).length;

const missingPiecesForEvent = (event: MemoryEvent) => {
  const pieces = [];
  if (!event.linkedPhotoIds.length) {
    pieces.push("照片");
  }
  if (!event.linkedJournalIds.length) {
    pieces.push("日记");
  }
  if (!event.linkedMailboxIds.length) {
    pieces.push("信件");
  }
  return pieces;
};

const currentMonthKey = () => formatDateKey(new Date()).slice(0, 7);
const compactAlbumWallQuery = "(max-width: 640px)";

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window === "undefined" ? false : window.matchMedia(query).matches
  );

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);

    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const compressImageFile = (file: File) =>
  new Promise<string>((resolve) => {
    if (file.type === "image/gif") {
      readFileAsDataUrl(file).then(resolve).catch(() => resolve(""));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const maxSize = 1600;
      const scale = Math.min(1, maxSize / Math.max(image.naturalWidth || maxSize, image.naturalHeight || maxSize));
      const width = Math.max(1, Math.round((image.naturalWidth || maxSize) * scale));
      const height = Math.max(1, Math.round((image.naturalHeight || maxSize) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        readFileAsDataUrl(file).then(resolve).catch(() => resolve(""));
        return;
      }
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL("image/jpeg", 0.86));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      readFileAsDataUrl(file).then(resolve).catch(() => resolve(""));
    };
    image.src = objectUrl;
  });

type AiBookletChapter = AiMonthlyBooklet["chapters"][number];
type AiTemplateSlot = AiStoryExhibitTemplate["slots"][number];

const storyTemplateKinds: AiStoryTemplateKind[] = ["firstMeet", "trip", "repair", "birthday"];
const certaintyValues = new Set(["possible", "likely", "strong"]);
const templateSlotAssetTypes = new Set(["event", "photo", "letter", "wish", "journal"]);
const pendingExhibitAsset: AiExhibitAsset = {
  id: "pending-asset",
  title: "等待整理",
  meta: "可能相关",
  body: "正在整理这条素材。"
};
const pendingTimelineItem: AiAnniversaryExhibition["timeline"][number] = {
  id: "pending-timeline",
  title: "等待整理",
  date: new Date().toISOString().slice(0, 10),
  meta: "可能相关",
  body: "正在整理时间线。",
  cover: ""
};
const pendingChapter: AiBookletChapter = {
  title: "等待整理",
  body: "正在整理章节。",
  eventIds: []
};
const pendingTemplateSlot: AiTemplateSlot = {
  title: "等待整理",
  body: "正在匹配合适素材。",
  assetType: "event"
};
const pendingStoryTemplate: AiStoryExhibitTemplate = {
  kind: "curation",
  template: "firstMeet",
  label: "第一次见面",
  title: "模板整理中",
  layout: "封面 + 时间线 + 文字证据",
  slots: [pendingTemplateSlot],
  confidence: 0.22,
  certainty: "possible"
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const stringOr = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim() ? value : fallback;

const numberOr = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

const certaintyOr = (value: unknown, fallback: AiAnniversaryExhibition["certainty"]) =>
  typeof value === "string" && certaintyValues.has(value) ? value as AiAnniversaryExhibition["certainty"] : fallback;

const stringArrayOr = (value: unknown, fallback: string[]) => {
  const items = asArray(value).filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  return items.length ? items : fallback;
};

const normalizeExhibitAsset = (value: unknown, fallback: AiExhibitAsset, index: number): AiExhibitAsset => {
  const raw = isRecord(value) ? value : {};
  return {
    id: stringOr(raw.id, fallback.id || `asset-${index}`),
    title: stringOr(raw.title, fallback.title),
    meta: stringOr(raw.meta, fallback.meta),
    body: stringOr(raw.body, fallback.body),
    cover: typeof raw.cover === "string" && raw.cover ? raw.cover : fallback.cover
  };
};

const normalizeExhibitAssets = (value: unknown, fallback: AiExhibitAsset[]) => {
  const source = asArray(value);
  const base = fallback.length ? fallback : [pendingExhibitAsset];
  const baseFirst = base[0] ?? pendingExhibitAsset;
  return (source.length ? source : base).slice(0, 8).map((item, index) => normalizeExhibitAsset(item, base[index] ?? baseFirst, index));
};

const normalizeTimelineItem = (
  value: unknown,
  fallback: AiAnniversaryExhibition["timeline"][number],
  index: number
): AiAnniversaryExhibition["timeline"][number] => {
  const raw = isRecord(value) ? value : {};
  return {
    id: stringOr(raw.id, fallback.id || `timeline-${index}`),
    title: stringOr(raw.title, fallback.title),
    date: stringOr(raw.date, fallback.date),
    meta: stringOr(raw.meta, fallback.meta),
    body: stringOr(raw.body, fallback.body),
    cover: stringOr(raw.cover, fallback.cover)
  };
};

const normalizeTimeline = (value: unknown, fallback: AiAnniversaryExhibition["timeline"]) => {
  const source = asArray(value);
  const base = fallback.length ? fallback : [pendingTimelineItem];
  const baseFirst = base[0] ?? pendingTimelineItem;
  return (source.length ? source : base).slice(0, 8).map((item, index) => normalizeTimelineItem(item, base[index] ?? baseFirst, index));
};

const normalizeChapter = (value: unknown, fallback: AiBookletChapter, index: number): AiBookletChapter => {
  const raw = isRecord(value) ? value : {};
  return {
    title: stringOr(raw.title, fallback.title || `章节 ${index + 1}`),
    body: stringOr(raw.body, fallback.body),
    eventIds: stringArrayOr(raw.eventIds, fallback.eventIds)
  };
};

const normalizeChapters = (value: unknown, fallback: AiBookletChapter[]) => {
  const source = asArray(value);
  const base = fallback.length ? fallback : [pendingChapter];
  const baseFirst = base[0] ?? pendingChapter;
  return (source.length ? source : base).slice(0, 8).map((item, index) => normalizeChapter(item, base[index] ?? baseFirst, index));
};

const normalizeAnniversary = (value: unknown, fallback: AiAnniversaryExhibition): AiAnniversaryExhibition => {
  const raw = isRecord(value) ? value : {};
  return {
    ...fallback,
    kind: "curation",
    title: stringOr(raw.title, fallback.title),
    subtitle: stringOr(raw.subtitle, fallback.subtitle),
    occasionTitle: stringOr(raw.occasionTitle, fallback.occasionTitle),
    cover: stringOr(raw.cover, fallback.cover),
    intro: stringOr(raw.intro, fallback.intro),
    timeline: normalizeTimeline(raw.timeline, fallback.timeline),
    photos: normalizeExhibitAssets(raw.photos, fallback.photos),
    letters: normalizeExhibitAssets(raw.letters, fallback.letters),
    wishes: normalizeExhibitAssets(raw.wishes, fallback.wishes),
    confidence: numberOr(raw.confidence, fallback.confidence),
    certainty: certaintyOr(raw.certainty, fallback.certainty)
  };
};

const normalizeMonthly = (value: unknown, fallback: AiMonthlyBooklet): AiMonthlyBooklet => {
  const raw = isRecord(value) ? value : {};
  return {
    ...fallback,
    kind: "curation",
    month: stringOr(raw.month, fallback.month),
    title: stringOr(raw.title, fallback.title),
    cover: stringOr(raw.cover, fallback.cover),
    summary: stringOr(raw.summary, fallback.summary),
    directory: stringArrayOr(raw.directory, fallback.directory),
    chapters: normalizeChapters(raw.chapters, fallback.chapters),
    photos: normalizeExhibitAssets(raw.photos, fallback.photos),
    letters: normalizeExhibitAssets(raw.letters, fallback.letters),
    wishes: normalizeExhibitAssets(raw.wishes, fallback.wishes),
    confidence: numberOr(raw.confidence, fallback.confidence),
    certainty: certaintyOr(raw.certainty, fallback.certainty)
  };
};

const normalizeAnnual = (value: unknown, fallback: AiAnnualReview): AiAnnualReview => {
  const raw = isRecord(value) ? value : {};
  return {
    ...fallback,
    kind: "curation",
    year: stringOr(raw.year, fallback.year),
    title: stringOr(raw.title, fallback.title),
    subtitle: stringOr(raw.subtitle, fallback.subtitle),
    cover: stringOr(raw.cover, fallback.cover),
    savedTogether: stringArrayOr(raw.savedTogether, fallback.savedTogether),
    chapters: normalizeChapters(raw.chapters, fallback.chapters),
    keywords: stringArrayOr(raw.keywords, fallback.keywords),
    closing: stringOr(raw.closing, fallback.closing),
    confidence: numberOr(raw.confidence, fallback.confidence),
    certainty: certaintyOr(raw.certainty, fallback.certainty)
  };
};

const normalizeTemplateKind = (value: unknown, fallback: AiStoryTemplateKind): AiStoryTemplateKind =>
  typeof value === "string" && storyTemplateKinds.includes(value as AiStoryTemplateKind)
    ? value as AiStoryTemplateKind
    : fallback;

const normalizeTemplateSlot = (value: unknown, fallback: AiTemplateSlot, index: number): AiTemplateSlot => {
  const raw = isRecord(value) ? value : {};
  return {
    title: stringOr(raw.title, fallback.title || `模板位 ${index + 1}`),
    body: stringOr(raw.body, fallback.body),
    assetType: typeof raw.assetType === "string" && templateSlotAssetTypes.has(raw.assetType)
      ? raw.assetType as AiTemplateSlot["assetType"]
      : fallback.assetType
  };
};

const normalizeTemplateSlots = (value: unknown, fallback: AiTemplateSlot[]) => {
  const source = asArray(value);
  const base = fallback.length ? fallback : [pendingTemplateSlot];
  const baseFirst = base[0] ?? pendingTemplateSlot;
  return (source.length ? source : base).slice(0, 6).map((item, index) => normalizeTemplateSlot(item, base[index] ?? baseFirst, index));
};

const normalizeStoryTemplate = (value: unknown, fallback: AiStoryExhibitTemplate, index: number): AiStoryExhibitTemplate => {
  const raw = isRecord(value) ? value : {};
  return {
    ...fallback,
    kind: "curation",
    template: normalizeTemplateKind(raw.template, fallback.template ?? storyTemplateKinds[index % storyTemplateKinds.length]),
    label: stringOr(raw.label, fallback.label),
    title: stringOr(raw.title, fallback.title),
    layout: stringOr(raw.layout, fallback.layout),
    hero: isRecord(raw.hero) && fallback.hero ? normalizeTimelineItem(raw.hero, fallback.hero, 0) : fallback.hero,
    slots: normalizeTemplateSlots(raw.slots, fallback.slots),
    confidence: numberOr(raw.confidence, fallback.confidence),
    certainty: certaintyOr(raw.certainty, fallback.certainty)
  };
};

const normalizeStoryTemplates = (value: unknown, fallback: AiStoryExhibitTemplate[]) => {
  const source = asArray(value);
  const base = fallback.length ? fallback : [pendingStoryTemplate];
  const baseFirst = base[0] ?? pendingStoryTemplate;
  const seen = new Set<AiStoryTemplateKind>();
  const normalized = (source.length ? source : base)
    .map((item, index) => normalizeStoryTemplate(item, base[index] ?? baseFirst, index))
    .filter((item) => {
      if (seen.has(item.template)) {
        return false;
      }
      seen.add(item.template);
      return true;
    });
  return normalized.length ? normalized : base;
};

class ExhibitionErrorBoundary extends Component<
  { children: ReactNode; onReset: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("Memory exhibition render failed", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <section className="workspace-panel exhibition-panel exhibition-panel--error">
        <SectionHeader eyebrow="Book Studio" title="纪念册暂时卡住">
          刚刚有一段整理结果不完整，纪念册工具已经被隔离，没有影响故事页和相册。
        </SectionHeader>
        <button
          type="button"
          className="exhibition-open-button"
          onClick={() => {
            this.setState({ hasError: false });
            this.props.onReset();
          }}
        >
          <X size={18} />
          关闭展厅工具
        </button>
      </section>
    );
  }
}

const monthLabel = (month: string) => {
  const [year, monthValue] = month.split("-");
  return `${year} 年 ${Number(monthValue ?? "1")} 月`;
};

const safeFileName = (value: string) => value.replace(/[\\/:*?"<>|]/g, "-").slice(0, 42);

const bookFromAnniversary = (exhibition: AiAnniversaryExhibition): AiExportBook => ({
  kind: "curation",
  title: exhibition.title,
  subtitle: exhibition.subtitle,
  cover: exhibition.cover,
  pages: [
    {
      title: "封面旁白",
      body: exhibition.intro,
      bullets: exhibition.timeline.slice(0, 4).map((item) => `${formatDate(item.date)} · ${item.title}`)
    },
    {
      title: "照片和信件",
      body: "这页把视觉证据和文字证据放在一起，适合生日或周年时导出。",
      bullets: [...exhibition.photos.slice(0, 3).map((item) => item.title), ...exhibition.letters.slice(0, 3).map((item) => item.title)]
    },
    {
      title: "愿望和未完待续",
      body: "纪念册不只回看已经发生的事，也给下一次约定留位置。",
      bullets: exhibition.wishes.slice(0, 4).map((item) => `${item.title} · ${item.meta}`)
    }
  ],
  footer: "系统只整理素材，所有内容仍由你们确认。"
});

const bookFromMonthly = (booklet: AiMonthlyBooklet, summary: string, directory: string[]): AiExportBook => ({
  kind: "curation",
  title: booklet.title,
  subtitle: "我们这个月",
  cover: booklet.cover,
  pages: [
    { title: "可编辑摘要", body: summary, bullets: directory },
    ...booklet.chapters.map((chapter) => ({
      title: chapter.title,
      body: chapter.body,
      bullets: chapter.eventIds.length ? [`${chapter.eventIds.length} 段故事已入册`] : []
    }))
  ],
  footer: `${booklet.month} · 月度小册子`
});

const bookFromAnnual = (review: AiAnnualReview): AiExportBook => ({
  kind: "curation",
  title: review.title,
  subtitle: review.subtitle,
  cover: review.cover,
  pages: [
    { title: "今年我们一起保存了什么", body: review.closing, bullets: review.savedTogether },
    ...review.chapters.map((chapter) => ({
      title: chapter.title,
      body: chapter.body,
      bullets: chapter.eventIds.slice(0, 4).map((id) => `故事 ${id.slice(-5)}`)
    })),
    { title: "年度关键词", body: "这些词不是评分，只是这一年反复出现的线索。", bullets: review.keywords }
  ],
  footer: `${review.year} · 年度回顾`
});

const drawWrappedText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) => {
  let line = "";
  let nextY = y;
  for (const char of text) {
    const testLine = line + char;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, nextY);
      line = char;
      nextY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, nextY);
    nextY += lineHeight;
  }
  return nextY;
};

const downloadBookImage = (book: AiExportBook) => {
  const canvas = document.createElement("canvas");
  const width = 1200;
  const height = 520 + book.pages.reduce((sum, page) => sum + 190 + page.bullets.length * 34, 0);
  canvas.width = width;
  canvas.height = Math.max(height, 1300);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  const gradient = ctx.createLinearGradient(0, 0, width, canvas.height);
  gradient.addColorStop(0, "#fff7f0");
  gradient.addColorStop(0.48, "#f8fbff");
  gradient.addColorStop(1, "#ffeef4");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillRect(80, 80, width - 160, canvas.height - 160);
  ctx.fillStyle = "#9b3f5e";
  ctx.font = "700 34px sans-serif";
  ctx.fillText(book.subtitle, 120, 160);
  ctx.fillStyle = "#201923";
  ctx.font = "900 64px sans-serif";
  let y = drawWrappedText(ctx, book.title, 120, 240, width - 240, 76);
  ctx.fillStyle = "#6f5b6c";
  ctx.font = "400 28px sans-serif";
  y = drawWrappedText(ctx, book.footer, 120, y + 14, width - 240, 38) + 40;

  for (const page of book.pages) {
    ctx.fillStyle = "rgba(255,255,255,0.76)";
    ctx.fillRect(120, y, width - 240, 120 + page.bullets.length * 34);
    ctx.fillStyle = "#9b3f5e";
    ctx.font = "800 30px sans-serif";
    ctx.fillText(page.title, 150, y + 48);
    ctx.fillStyle = "#4c424b";
    ctx.font = "400 24px sans-serif";
    let pageY = drawWrappedText(ctx, page.body, 150, y + 88, width - 300, 34);
    ctx.fillStyle = "#201923";
    ctx.font = "600 22px sans-serif";
    for (const bullet of page.bullets.filter(Boolean)) {
      pageY = drawWrappedText(ctx, `• ${bullet}`, 170, pageY + 10, width - 340, 32);
    }
    y = pageY + 42;
  }

  const link = document.createElement("a");
  link.download = `${safeFileName(book.title)}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
};

export function MemoryArchiveView({
  content,
  selectedEventId,
  onCityOpen,
  onLetterDraft,
  onEventOpen,
  onPhotoBatchImport,
  onEventConfirm,
  onEventVisibilityChange
}: {
  content: CoupleContent;
  selectedEventId: string | null;
  onCityOpen: (city: string) => void;
  onLetterDraft: (event: MemoryEvent) => void;
  onEventOpen: (eventId: string) => void;
  onPhotoBatchImport: (draft: PhotoBatchImportDraft) => string | void;
  onEventConfirm: (eventId: string, role: ConfirmationRole) => void;
  onEventVisibilityChange: (eventId: string, visibility: Extract<VisibilityScope, "private" | "shared">) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | MemoryEventKind>("all");
  const [city, setCity] = useState("all");
  const [tag, setTag] = useState("all");
  const [browseMode, setBrowseMode] = useState<"albums" | "timeline">(selectedEventId ? "timeline" : "albums");
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [coverPhotoIndex, setCoverPhotoIndex] = useState<number | null>(null);
  const [showExhibition, setShowExhibition] = useState(false);
  const [importCity, setImportCity] = useState("");
  const [photoImportDraft, setPhotoImportDraft] = useState<PhotoBatchImportDraft | null>(null);
  const [isReadingPhotos, setIsReadingPhotos] = useState(false);
  const isCompactMemoryArchive = useMediaQuery(compactAlbumWallQuery);
  const [isAlbumDetailOpen, setIsAlbumDetailOpen] = useState(() => !isCompactMemoryArchive);
  const browseRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const exhibitionRef = useRef<HTMLDivElement>(null);
  const photoIntakeRef = useRef<HTMLElement>(null);
  const photoPickerRef = useRef<HTMLInputElement>(null);
  const hasFilters = Boolean(query.trim() || kind !== "all" || city !== "all" || tag !== "all");
  const tags = uniqueText([...getAllTags(content), ...content.albums.flatMap((album) => album.tags)])
    .sort((a, b) => a.localeCompare(b, "zh-CN"));
  const cities = uniqueText([...content.events.map(getEventCity), ...content.albums.map((album) => album.city)])
    .sort((a, b) => a.localeCompare(b, "zh-CN"));
  const nextOccasion = useMemo(() => findNextOccasion(content.occasions), [content.occasions]);
  const monthlyReport = useMemo(() => buildActionableReport(content), [content]);
  const anniversaryCard = useMemo(
    () => aiFallbacks.curate.anniversaryExhibition(content, nextOccasion?.occasion.id),
    [content, nextOccasion?.occasion.id]
  );
  const currentBooklet = useMemo(() => aiFallbacks.curate.monthlyBooklet(content, currentMonthKey()), [content]);
  const annualReview = useMemo(() => aiFallbacks.curate.annualReview(content), [content]);
  const selectedEvent = selectedEventId ? content.events.find((event) => event.id === selectedEventId) ?? null : null;
  const selectedEventAlbumId = selectedEvent?.linkedAlbumIds[0] ?? null;
  const featuredAlbums = uniqueByUrl(content.albums).slice(0, 5);

  const visibleEvents = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return content.events.filter((event) => {
      const text = `${event.title} ${event.summary} ${event.tags.join(" ")} ${getEventCity(event)}`.toLowerCase();
      return (
        (!keyword || text.includes(keyword)) &&
        (kind === "all" || event.kind === kind) &&
        (city === "all" || getEventCity(event) === city) &&
        (tag === "all" || event.tags.includes(tag))
      );
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [city, content.events, kind, query, tag]);

  const visibleAlbums = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return content.albums.filter((album) => {
      const text = `${album.title} ${album.summary} ${album.tags.join(" ")} ${album.city}`.toLowerCase();
      const matchesKind = kind === "all" || content.events.some((event) =>
        event.kind === kind && (event.id === album.eventId || event.linkedAlbumIds.includes(album.id))
      );
      return (
        (!keyword || text.includes(keyword)) &&
        (city === "all" || album.city === city) &&
        (tag === "all" || album.tags.includes(tag)) &&
        matchesKind
      );
    });
  }, [city, content.albums, content.events, kind, query, tag]);

  const activeAlbum =
    content.albums.find((album) => album.id === selectedAlbumId) ??
    content.albums.find((album) => album.id === selectedEventAlbumId) ??
    visibleAlbums[0] ??
    content.albums[0] ??
    null;
  const activeAlbumEvent = activeAlbum ? getAlbumEvent(content.events, activeAlbum) ?? null : null;
  const activeAlbumPhotos = useMemo(
    () => (activeAlbum ? content.photos.filter((photo) => photo.albumId === activeAlbum.id) : []),
    [activeAlbum, content.photos]
  );
  const browsedAlbum = visibleAlbums.find((album) => album.id === activeAlbum?.id) ?? visibleAlbums[0];
  const browsedEvent = selectedEvent;
  const activeAlbumCover = activeAlbum?.coverUrl || activeAlbumPhotos[0]?.url || content.config.heroImage;
  const activeAlbumCoverIndex = activeAlbumPhotos.findIndex((photo) =>
    photo.url === activeAlbumCover || photo.id === activeAlbum?.coverPhotoId
  );
  const activeAlbumStory = activeAlbum?.summary || activeAlbumEvent?.summary;
  const activeAlbumTitle = activeAlbum ? archiveAlbumLabel(activeAlbum) : "";
  const activeWorkflowAlbum = browseMode === "albums" ? browsedAlbum ?? null : null;
  const activeWorkflowEvent = activeWorkflowAlbum
    ? getAlbumEvent(content.events, activeWorkflowAlbum) ?? null
    : browsedEvent ?? visibleEvents[0] ?? null;
  const closeCoverPreview = useCallback(() => setCoverPhotoIndex(null), []);
  const completionReminders = useMemo(
    () => content.events
      .map((event) => ({ event, missing: missingPiecesForEvent(event) }))
      .filter((item) => item.missing.length > 0)
      .slice(0, 3),
    [content.events]
  );

  const clearFilters = useCallback(() => {
    setQuery("");
    setKind("all");
    setCity("all");
    setTag("all");
  }, []);

  useEffect(() => {
    setBrowseMode(selectedEventId ? "timeline" : "albums");
    if (!selectedEventId) {
      return;
    }
    const frame = window.requestAnimationFrame(() => focusArchiveSection(detailRef.current));
    return () => window.cancelAnimationFrame(frame);
  }, [selectedEventId]);

  useEffect(() => {
    if (!importCity && cities[0]) {
      setImportCity(cities[0]);
    }
  }, [cities, importCity]);

  useEffect(() => {
    setIsAlbumDetailOpen(!isCompactMemoryArchive);
  }, [isCompactMemoryArchive]);

  const openAlbumDetail = (albumId?: string) => {
    if (albumId) {
      setSelectedAlbumId(albumId);
    }
    if (albumId && !visibleAlbums.some((album) => album.id === albumId)) {
      clearFilters();
    }
    setBrowseMode("albums");
    setIsAlbumDetailOpen(true);
    window.requestAnimationFrame(() => {
      focusArchiveSection(detailRef.current);
    });
  };

  const openTimelineEvent = (eventId: string) => {
    if (!visibleEvents.some((event) => event.id === eventId)) {
      clearFilters();
    }
    setBrowseMode("timeline");
    if (eventId === selectedEventId) {
      window.requestAnimationFrame(() => focusArchiveSection(detailRef.current));
      return;
    }
    onEventOpen(eventId);
  };

  const openBookStudio = () => {
    setShowExhibition(true);
    window.requestAnimationFrame(() => focusArchiveSection(exhibitionRef.current));
  };

  const handlePhotoFiles = async (files: FileList | null) => {
    const imageFiles = Array.from(files ?? []).filter(isImageFile).slice(0, maxBatchImportPhotos);
    if (!imageFiles.length) {
      return;
    }

    setIsReadingPhotos(true);
    try {
      const guessedCities = imageFiles.map((file) => guessCityFromFile(file.name, cities, importCity || cities[0] || "日常"));
      const draftCity = guessedCities.sort((a, b) =>
        guessedCities.filter((item) => item === b).length - guessedCities.filter((item) => item === a).length
      )[0] || importCity || cities[0] || "日常";
      const photos = await Promise.all(imageFiles.map(async (file, index) => {
        const date = guessDateFromFile(file);
        const title = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || `照片 ${index + 1}`;
        return {
          title,
          caption: `${draftCity} 的第 ${index + 1} 张候选照片`,
          date,
          url: await compressImageFile(file),
          sourceName: file.name,
          mimeType: file.type
        };
      }));
      const validPhotos = photos.filter((photo) => photo.url);
      const sortedDates = validPhotos.map((photo) => photo.date).sort((a, b) => a.localeCompare(b));
      const draftDate = sortedDates[0] || toDateKey(new Date());
      const draftKind = guessKindFromFiles(imageFiles);
      const draftTags = uniqueText([
        "照片整理",
        draftCity,
        draftKind === "trip" ? "旅行" : "",
        draftKind === "meal" ? "吃饭" : "",
        draftKind === "festival" ? "纪念日" : ""
      ]);

      setImportCity(draftCity);
      setPhotoImportDraft({
        title: formatImportTitle(draftCity, draftDate),
        city: draftCity,
        date: draftDate,
        kind: draftKind,
        summary: `从 ${validPhotos.length} 张照片里自动整理出的相册，先保留地点、日期和照片顺序，后面可以继续补故事。`,
        tags: draftTags,
        photos: validPhotos
      });
      window.requestAnimationFrame(() => focusArchiveSection(photoIntakeRef.current));
    } finally {
      setIsReadingPhotos(false);
    }
  };

  const confirmPhotoImport = () => {
    if (!photoImportDraft || !photoImportDraft.photos.length) {
      return;
    }
    const albumId = onPhotoBatchImport(photoImportDraft);
    if (albumId) {
      openAlbumDetail(albumId);
    }
    setPhotoImportDraft(null);
  };

  return (
    <div className="view-stack archive-layout memory-darkroom memory-journal">
      <header className="memory-journal-masthead">
        <h1>回忆档案</h1>
        <div className="memory-journal-masthead__actions">
          <div className="memory-journal-browser__modes" role="group" aria-label="浏览方式">
            <button type="button" aria-pressed={browseMode === "albums"} onClick={() => setBrowseMode("albums")}>
              <Images size={17} aria-hidden="true" /> 相册
            </button>
            <button type="button" aria-pressed={browseMode === "timeline"} onClick={() => setBrowseMode("timeline")}>
              <CalendarDays size={17} aria-hidden="true" /> 时间线
            </button>
          </div>
          <button
            className="memory-journal-masthead__import"
            type="button"
            disabled={isReadingPhotos}
            onClick={() => photoPickerRef.current?.click()}
          >
            <ImageDown size={17} aria-hidden="true" /> {isReadingPhotos ? "正在整理…" : "导入照片"}
          </button>
        </div>
      </header>
      {browseMode === "albums" && activeAlbum ? (
        <div className="memory-journal-sequence">
          <section className="memory-journal-cover" aria-labelledby="memory-cover-title">
            <figure className="memory-journal-cover__image">
              <button
                className="memory-journal-cover__print"
                type="button"
                aria-label={activeAlbumPhotos.length ? `放大「${activeAlbum.title}」的照片` : `打开「${activeAlbum.title}」相册`}
                onClick={() => activeAlbumPhotos.length ? setCoverPhotoIndex(Math.max(0, activeAlbumCoverIndex)) : openAlbumDetail(activeAlbum.id)}
              >
                <img
                  src={activeAlbumCover}
                  alt=""
                  decoding="async"
                  fetchPriority="high"
                  onError={(event) => restorePhotoSource(event, thumbUrl(activeAlbumCover))}
                />
              </button>
              {activeAlbumPhotos.length ? (
                <figcaption className="memory-journal-cover__photos" aria-label="照片预览">
                  {activeAlbumPhotos.slice(0, 4).map((photo, index) => (
                    <button key={photo.id} type="button" aria-label={`预览 ${photo.title}`} onClick={() => setCoverPhotoIndex(index)}>
                      <img src={thumbUrl(photo.url)} alt="" onError={(event) => restorePhotoSource(event, photo.url)} />
                    </button>
                  ))}
                  <span><b>{activeAlbumPhotos.length}</b> 张照片</span>
                </figcaption>
              ) : null}
            </figure>
            <div className="memory-journal-cover__copy">
              <div className="memory-journal-cover__editorial">
                <h2 id="memory-cover-title">{activeAlbumTitle}</h2>
                <div className="memory-journal-cover__meta">
                  <time dateTime={activeAlbum.date}>{archiveImprintDate(activeAlbum.date)}</time>
                  {activeAlbum.city && activeAlbumTitle !== activeAlbum.city ? (
                    <span><MapPinned size={14} aria-hidden="true" /> {activeAlbum.city}</span>
                  ) : null}
                </div>
                {activeAlbumStory ? <p>{activeAlbumStory}</p> : null}
              </div>
              <div className="memory-journal-cover__actions">
                <button type="button" data-testid="magazine-open-album" onClick={() => openAlbumDetail(activeAlbum.id)}>
                  <Images size={17} aria-hidden="true" />
                  打开相册
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
                {activeAlbum.city ? (
                  <button type="button" data-testid="magazine-open-map" onClick={() => onCityOpen(activeAlbum.city)}>
                    <MapPinned size={16} aria-hidden="true" />
                    地图
                  </button>
                ) : null}
                {activeAlbumEvent ? (
                  <button type="button" data-testid="magazine-write-letter" onClick={() => onLetterDraft(activeAlbumEvent)}>
                    <Mail size={16} aria-hidden="true" />
                    写信
                  </button>
                ) : null}
              </div>
            </div>
          </section>
          {featuredAlbums.length > 1 ? (
            <aside className="memory-journal-reel" aria-labelledby="archive-reel-title">
              <h2 id="archive-reel-title">精选相册</h2>
              <div className="memory-journal-shelf" role="group" aria-label="切换精选相册">
                {featuredAlbums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    aria-pressed={activeAlbum.id === album.id}
                    onClick={() => setSelectedAlbumId(album.id)}
                  >
                    <img src={thumbUrl(album.coverUrl)} alt="" loading="lazy" onError={(event) => restorePhotoSource(event, album.coverUrl)} />
                    <span>
                      <strong>{archiveAlbumLabel(album)}</strong>
                      <small><time dateTime={album.date}>{archiveImprintDate(album.date)}</time><span>{album.photoCount} 张</span></small>
                    </span>
                  </button>
                ))}
              </div>
            </aside>
          ) : null}
        </div>
      ) : null}

      <section className="memory-journal-browser" ref={browseRef} tabIndex={-1} aria-labelledby="memory-browser-title">
        <header className="memory-journal-browser__header">
          <h2 id="memory-browser-title">{browseMode === "albums" ? "相册索引" : "事件时间线"}</h2>
          <span role="status">{browseMode === "albums" ? `${visibleAlbums.length} 本相册` : `${visibleEvents.length} 段回忆`}</span>
        </header>
        <div className="memory-journal-filters">
          <div className="memory-journal-filters__search">
            <Search size={17} aria-hidden="true" />
            <Field label="搜索回忆" type="search" value={query} onChange={setQuery} placeholder="标题、地点、关键词" />
          </div>
          <SelectField
            label="类型"
            value={kind}
            options={[["all", "全部类型"], ...(Object.keys(eventKindLabels) as MemoryEventKind[]).map((item) => [item, eventKindLabels[item]] as [string, string])]}
            onChange={(value) => setKind(value as "all" | MemoryEventKind)}
          />
          <SelectField
            label="地点"
            value={city}
            options={[["all", "全部地点"], ...cities.map((item) => [item, item] as [string, string])]}
            onChange={setCity}
          />
          <SelectField
            label="标签"
            value={tag}
            options={[["all", "全部标签"], ...tags.map((item) => [item, item] as [string, string])]}
            onChange={setTag}
          />
        </div>

        {hasFilters ? (
          <div className="memory-journal-browser__status"><button type="button" onClick={clearFilters}><X size={16} aria-hidden="true" /> 清除筛选</button></div>
        ) : null}

        <div className="memory-journal-columns" data-browse={browseMode}>
          <div className="memory-journal-results">
            {browseMode === "albums" ? (
              visibleAlbums.length ? visibleAlbums.map((album) => (
                <button
                  className="memory-journal-result"
                  aria-current={browsedAlbum?.id === album.id || undefined}
                  key={album.id}
                  type="button"
                  onClick={() => openAlbumDetail(album.id)}
                >
                  <img
                    src={thumbUrl(album.coverUrl)}
                    alt=""
                    loading="lazy"
                    onError={(event) => restorePhotoSource(event, album.coverUrl)}
                  />
                  <span>
                    <strong>{archiveAlbumLabel(album)}</strong>
                    <small><time dateTime={album.date}>{archiveImprintDate(album.date)}</time> · {album.city} · {album.photoCount} 张</small>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              )) : <EmptyState title="没有匹配的相册">{hasFilters ? "试试换一个关键词或清除筛选。" : "导入照片后，就可以在这里翻阅相册。"}</EmptyState>
            ) : (
              visibleEvents.length ? visibleEvents.map((event, index) => {
                const year = event.date.slice(0, 4);
                const startsYear = year !== visibleEvents[index - 1]?.date.slice(0, 4);
                const eventCover = getEventCover(content, event);
                return (
                  <div className="memory-journal-year-entry" key={event.id}>
                    {startsYear ? <h3>{year}</h3> : null}
                    <button
                      className="memory-journal-result"
                      aria-current={browsedEvent?.id === event.id || undefined}
                      type="button"
                      onClick={() => openTimelineEvent(event.id)}
                    >
                      <img src={thumbUrl(eventCover)} alt="" loading="lazy" onError={(error) => restorePhotoSource(error, eventCover)} />
                      <span>
                        <strong>{event.title}</strong>
                        <small><time dateTime={event.date}>{archiveImprintDate(event.date)}</time> · {getEventCity(event)} · {eventKindLabels[event.kind]}</small>
                      </span>
                      <ChevronRight size={16} aria-hidden="true" />
                    </button>
                  </div>
                );
              }) : <EmptyState title="没有匹配的回忆">{hasFilters ? "试试换一个关键词或清除筛选。" : "记下的回忆会按日期出现在这里。"}</EmptyState>
            )}
          </div>

          <div className="memory-journal-detail" ref={detailRef} tabIndex={-1} hidden={browseMode === "albums" ? !browsedAlbum : !browsedEvent}>
            {browseMode === "albums" && browsedAlbum ? (
              !isCompactMemoryArchive || isAlbumDetailOpen ? (
                <>
                  {isCompactMemoryArchive ? (
                    <button className="memory-journal-detail__back" type="button" onClick={() => {
                      setIsAlbumDetailOpen(false);
                      focusArchiveSection(browseRef.current);
                    }}>
                      <ArrowLeft size={16} aria-hidden="true" /> 返回相册列表
                    </button>
                  ) : null}
                  <AlbumDetail
                    key={browsedAlbum.id}
                    content={content}
                    album={browsedAlbum}
                    onCityOpen={onCityOpen}
                    onLetterDraft={onLetterDraft}
                    onEventOpen={openTimelineEvent}
                  />
                </>
              ) : (
                <section className="memory-journal-detail__entry">
                  <button type="button" data-testid="album-open-detail" onClick={() => openAlbumDetail(browsedAlbum.id)}>
                    <Images size={17} aria-hidden="true" /> 打开当前相册详情
                  </button>
                </section>
              )
            ) : browsedEvent && browseMode === "timeline" ? (
              <>
                {isCompactMemoryArchive ? (
                  <button className="memory-journal-detail__back" type="button" onClick={() => focusArchiveSection(browseRef.current)}>
                    <ArrowLeft size={16} aria-hidden="true" /> 返回时间线
                  </button>
                ) : null}
                <EventDetail
                  key={browsedEvent.id}
                  content={content}
                  event={browsedEvent}
                  onCityOpen={onCityOpen}
                  onLetterDraft={onLetterDraft}
                  onEventOpen={openTimelineEvent}
                />
              </>
            ) : null}
          </div>
        </div>
      </section>

      <div className="memory-journal-tools">
        <div ref={exhibitionRef} tabIndex={-1}>
          {showExhibition ? (
            <ExhibitionErrorBoundary onReset={() => setShowExhibition(false)}>
              <MemoryExhibitionPanel content={content} onEventOpen={onEventOpen} />
            </ExhibitionErrorBoundary>
          ) : (
            <section className="workspace-panel exhibition-panel exhibition-panel--collapsed">
              <header className="archive-tool-heading">
                <h2>纪念册</h2>
                <p>制作月度小册子、年度回顾或纪念日展厅。</p>
              </header>
              <button type="button" className="exhibition-open-button" onClick={openBookStudio}>
                <Sparkles size={18} />
                打开纪念册
              </button>
            </section>
          )}
        </div>

        <section className="workspace-panel photo-intake-panel photo-intake-panel--compact" ref={photoIntakeRef} tabIndex={-1}>
          <div className="photo-intake-panel__copy">
            <header className="archive-tool-heading">
              <h2>整理新照片</h2>
              <p>一次最多选 {maxBatchImportPhotos} 张，压缩后生成可编辑的相册草稿和关联事件。</p>
            </header>
          </div>
          <label className={isReadingPhotos ? "photo-intake-dropzone is-loading" : "photo-intake-dropzone"}>
            <ImageDown size={22} />
            <strong>{isReadingPhotos ? "正在整理照片..." : "选择照片"}</strong>
            <span>支持 jpg、png、webp、gif；文件名里带城市或日期会更准。</span>
            <input
              ref={photoPickerRef}
              type="file"
              accept="image/*"
              multiple
              disabled={isReadingPhotos}
              onChange={(event) => {
                void handlePhotoFiles(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
          </label>
          {photoImportDraft ? (
            <div className="photo-import-review">
              <div className="photo-import-review__fields">
                <Field
                  label="相册标题"
                  value={photoImportDraft.title}
                  onChange={(value) => setPhotoImportDraft({ ...photoImportDraft, title: value })}
                />
                <Field
                  label="城市/地点"
                  value={photoImportDraft.city}
                  onChange={(value) => {
                    setImportCity(value);
                    setPhotoImportDraft({ ...photoImportDraft, city: value });
                  }}
                />
                <Field
                  label="日期"
                  type="date"
                  value={photoImportDraft.date}
                  onChange={(value) => setPhotoImportDraft({ ...photoImportDraft, date: value })}
                />
              </div>
              <label className="photo-import-review__summary">
                <span>故事摘要</span>
                <textarea
                  value={photoImportDraft.summary}
                  onChange={(event) => setPhotoImportDraft({ ...photoImportDraft, summary: event.currentTarget.value })}
                />
              </label>
              <div className="photo-import-strip" aria-label="待入库照片预览">
                {photoImportDraft.photos.slice(0, 8).map((photo, index) => (
                  <figure key={`${photo.sourceName}-${index}`}>
                    <img src={photo.url} alt={photo.title} />
                    <figcaption>{formatDate(photo.date)}</figcaption>
                  </figure>
                ))}
              </div>
              <div className="photo-import-review__actions">
                <span>{photoImportDraft.photos.length} 张照片 · {photoImportDraft.city} · {eventKindLabels[photoImportDraft.kind]}</span>
                <button type="button" onClick={() => setPhotoImportDraft(null)}>
                  <X size={16} />
                  放弃
                </button>
                <button type="button" className="is-primary" onClick={confirmPhotoImport}>
                  <Sparkles size={16} />
                  确认入库
                </button>
              </div>
            </div>
          ) : null}
        </section>

        <details className="memory-journal-management">
          <summary onFocus={keepArchiveSummaryVisible}>
            <BookHeart size={17} aria-hidden="true" /> 整理回忆 <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <MemoryWorkflowPanel
            content={content}
            activeAlbum={activeWorkflowAlbum}
            activeEvent={activeWorkflowEvent}
            nextOccasion={nextOccasion}
            monthlyReport={monthlyReport}
            currentBooklet={currentBooklet}
            annualReview={annualReview}
            anniversaryCard={anniversaryCard}
            completionReminders={completionReminders}
            onBookStudioOpen={openBookStudio}
            onCityOpen={onCityOpen}
            onEventOpen={openTimelineEvent}
            onLetterDraft={onLetterDraft}
            onEventConfirm={onEventConfirm}
            onEventVisibilityChange={onEventVisibilityChange}
            onSearchIdea={(value) => {
              clearFilters();
              setQuery(value);
              focusArchiveSection(browseRef.current);
            }}
          />
        </details>
      </div>
      {coverPhotoIndex !== null && activeAlbumPhotos[coverPhotoIndex] ? (
        <MemoryPhotoLightbox photos={activeAlbumPhotos} initialIndex={coverPhotoIndex} onClose={closeCoverPreview} />
      ) : null}
    </div>
  );
}

function MemoryWorkflowPanel({
  content,
  activeAlbum,
  activeEvent,
  nextOccasion,
  monthlyReport,
  currentBooklet,
  annualReview,
  anniversaryCard,
  completionReminders,
  onBookStudioOpen,
  onCityOpen,
  onEventOpen,
  onLetterDraft,
  onEventConfirm,
  onEventVisibilityChange,
  onSearchIdea
}: {
  content: CoupleContent;
  activeAlbum: MemoryAlbum | null;
  activeEvent: MemoryEvent | null;
  nextOccasion: NextOccasion | null;
  monthlyReport: ReturnType<typeof buildActionableReport>;
  currentBooklet: AiMonthlyBooklet;
  annualReview: AiAnnualReview;
  anniversaryCard: AiAnniversaryExhibition;
  completionReminders: Array<{ event: MemoryEvent; missing: string[] }>;
  onBookStudioOpen: () => void;
  onCityOpen: (city: string) => void;
  onEventOpen: (eventId: string) => void;
  onLetterDraft: (event: MemoryEvent) => void;
  onEventConfirm: (eventId: string, role: ConfirmationRole) => void;
  onEventVisibilityChange: (eventId: string, visibility: Extract<VisibilityScope, "private" | "shared">) => void;
  onSearchIdea: (value: string) => void;
}) {
  const activeCity = activeAlbum?.city ?? (activeEvent ? getEventCity(activeEvent) : "日常");
  const timelineCity =
    activeCity && !["日常", "信箱"].includes(activeCity)
      ? activeCity
      : content.events.map((event) => getEventCity(event)).find((city) => city && !["日常", "信箱"].includes(city)) ?? "日常";
  const activeConfirmationCount = confirmationCount(activeEvent);
  const firstWish = content.wishes.find((wish) => wish.status !== "done") ?? content.wishes[0] ?? null;
  const activeSubject = activeAlbum?.title ?? activeEvent?.title ?? "当前回忆";
  const activeSummary = activeAlbum?.summary ?? activeEvent?.summary ?? "先选择一本相册或一段回忆，我会把下一步能做什么摆清楚。";
  const missingTarget = completionReminders[0] ?? null;
  const quickSearches = [
    timelineCity !== "日常" ? { label: `找 ${timelineCity} 的照片`, value: timelineCity } : null,
    activeSubject !== "当前回忆" ? { label: `找「${activeSubject}」素材`, value: activeSubject } : null,
    firstWish ? { label: `找愿望「${firstWish.title}」`, value: firstWish.title } : null,
    nextOccasion ? { label: `找纪念日「${nextOccasion.occasion.title}」`, value: nextOccasion.occasion.title } : null
  ].filter((item): item is { label: string; value: string } => Boolean(item)).slice(0, 4);

  return (
    <section className="workspace-panel memory-workflow-panel memory-workflow-panel--calm">
      <div className="memory-workflow-panel__header">
        <SectionHeader eyebrow="Quiet Actions" title="整理这段回忆">
          只保留当前最值得做的几件事，其余工具收在下面，避免打扰浏览。
        </SectionHeader>
        <div className="memory-workflow-panel__score" aria-label="当前整理状态">
          <strong>{activeConfirmationCount}/2</strong>
          <span>双方确认</span>
        </div>
      </div>

      <div className="memory-workflow-grid">
        <article className="workflow-card workflow-card--story">
          <span>正在整理</span>
          <strong>{activeSubject}</strong>
          <p>{activeSummary}</p>
          <div className="workflow-focus-meta" aria-label="当前回忆状态">
            <span>{timelineCity === "日常" ? "地点待补" : timelineCity}</span>
            <span>{activeEvent ? visibilityLabels[activeEvent.visibility ?? "shared"] : "未选择事件"}</span>
            <span>{completionReminders.length ? `${completionReminders.length} 段待补素材` : "素材完整"}</span>
          </div>
          <div className="workflow-card__actions">
            {activeEvent ? (
              <button type="button" className="workflow-primary-action" data-testid="workflow-open-story" onClick={() => onEventOpen(activeEvent.id)}>
                <BookHeart size={15} />
                查看详情
              </button>
            ) : null}
            {activeEvent ? (
              <button type="button" data-testid="workflow-write-letter" onClick={() => onLetterDraft(activeEvent)}>
                <Mail size={15} />
                用这段写信
              </button>
            ) : null}
          </div>
        </article>

        <article className="workflow-card workflow-card--quiet">
          <span>确认</span>
          <strong>{activeEvent ? `还差 ${Math.max(0, 2 - activeConfirmationCount)} 人` : "先选回忆"}</strong>
          <p>{activeEvent ? "重要回忆可以让双方各自点一次确认。" : "打开相册或事件后再确认。"}</p>
          <div className="workflow-toggle-row">
            {confirmationRoles.map((role) => (
              <button
                key={role}
                type="button"
                data-testid={`workflow-confirm-${role}`}
                className={activeEvent?.confirmation?.[role] ? "is-done" : ""}
                disabled={!activeEvent || Boolean(activeEvent.confirmation?.[role])}
                onClick={() => activeEvent && onEventConfirm(activeEvent.id, role)}
              >
                <BadgeCheck size={15} />
                {confirmationLabels[role]}
              </button>
            ))}
          </div>
        </article>

        <article className="workflow-card workflow-card--quiet">
          <span>地点</span>
          <strong>{timelineCity === "日常" ? "还没有明确城市" : `${timelineCity} 的时间线`}</strong>
          <p>{timelineCity === "日常" ? "补上城市后再看同城轨迹。" : "去地图看这座城市前后发生的事。"}</p>
          <button type="button" data-testid="workflow-open-map" disabled={timelineCity === "日常"} onClick={() => onCityOpen(timelineCity)}>
            <Route size={15} />
            去地图
          </button>
        </article>

        <article className="workflow-card workflow-card--quiet">
          <span>补全</span>
          <strong>{missingTarget ? missingTarget.event.title : "不急着补"}</strong>
          <p>{missingTarget ? `缺少 ${missingTarget.missing.join("、")}` : "照片、日记和信件连接得不错。"}</p>
          {missingTarget ? (
            <button type="button" data-testid="workflow-open-incomplete" onClick={() => onEventOpen(missingTarget.event.id)}>
              <FileText size={15} />
              查看缺口
            </button>
          ) : null}
        </article>
      </div>

      <div className="workflow-toolbelt" aria-label="更多整理工具">
        {activeEvent && !isHostedSpace ? (
          <div className="workflow-toolbelt__group" aria-label="可见范围">
            <span>可见范围</span>
            <div className="workflow-segmented">
              {(Object.keys(visibilityLabels) as Array<Extract<VisibilityScope, "private" | "shared">>).map((visibility) => (
                <button
                  key={visibility}
                  type="button"
                  data-testid={`workflow-visibility-${visibility}`}
                  className={(activeEvent.visibility ?? "shared") === visibility ? "is-active" : ""}
                  onClick={() => onEventVisibilityChange(activeEvent.id, visibility)}
                >
                  <LockKeyhole size={14} />
                  {visibilityLabels[visibility]}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="workflow-toolbelt__group">
          <span>回顾</span>
          <button type="button" data-testid="workflow-open-occasion" onClick={onBookStudioOpen}>
            <CakeSlice size={15} />
            {nextOccasion ? `${nextOccasion.occasion.title} · ${nextOccasion.daysLeft}天` : "纪念日"}
          </button>
          <button type="button" data-testid="workflow-open-monthly" onClick={onBookStudioOpen}>
            <FileText size={15} />
            本月
          </button>
          <button type="button" data-testid="workflow-open-annual" onClick={onBookStudioOpen}>
            <Gift size={15} />
            今年
          </button>
        </div>

        <div className="workflow-toolbelt__group workflow-toolbelt__group--search">
          <span>快速找</span>
          {firstWish ? (
            <button type="button" data-testid="workflow-search-wish" onClick={() => onSearchIdea(firstWish.title)}>
              <HeartHandshake size={15} />
              愿望素材
            </button>
          ) : null}
          {quickSearches.map((idea) => (
            <button key={idea.label} type="button" data-testid="workflow-search-chip" onClick={() => onSearchIdea(idea.value)}>
              {idea.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function MemoryExhibitionPanel({
  content,
  onEventOpen
}: {
  content: CoupleContent;
  onEventOpen: (eventId: string) => void;
}) {
  const occasionOptions = useMemo(
    () => content.occasions.map((occasion) => [occasion.id, occasion.title] as [string, string]),
    [content.occasions]
  );
  const monthOptions = useMemo(
    () =>
      uniqueText([
        ...content.events.map((event) => event.date.slice(0, 7)),
        ...content.photos.map((photo) => photo.date.slice(0, 7)),
        ...content.mailbox.map((letter) => letter.date.slice(0, 7))
      ])
        .sort((a, b) => b.localeCompare(a))
        .map((month) => [month, monthLabel(month)] as [string, string]),
    [content.events, content.mailbox, content.photos]
  );
  const yearOptions = useMemo(
    () =>
      uniqueText([
        ...content.events.map((event) => event.date.slice(0, 4)),
        ...content.photos.map((photo) => photo.date.slice(0, 4)),
        ...content.mailbox.map((letter) => letter.date.slice(0, 4))
      ])
        .sort((a, b) => b.localeCompare(a))
        .map((year) => [year, `${year} 年`] as [string, string]),
    [content.events, content.mailbox, content.photos]
  );
  const [occasionId, setOccasionId] = useState(occasionOptions[0]?.[0] ?? "");
  const [month, setMonth] = useState(monthOptions[0]?.[0] ?? new Date().toISOString().slice(0, 7));
  const [year, setYear] = useState(yearOptions[0]?.[0] ?? new Date().getFullYear().toString());
  const [template, setTemplate] = useState<AiStoryTemplateKind>("firstMeet");
  const [printBook, setPrintBook] = useState<AiExportBook | null>(null);

  const fallbackExhibition = useMemo(
    () => aiFallbacks.curate.anniversaryExhibition(content, occasionId),
    [content, occasionId]
  );
  const fallbackBooklet = useMemo(
    () => aiFallbacks.curate.monthlyBooklet(content, month),
    [content, month]
  );
  const fallbackAnnual = useMemo(
    () => aiFallbacks.curate.annualReview(content, year),
    [content, year]
  );
  const fallbackTemplates = useMemo(
    () => aiFallbacks.curate.storyTemplates(content),
    [content]
  );

  const exhibitionResult = useAiResult(
    () => aiEngine.curate.anniversaryExhibition(content, occasionId),
    fallbackExhibition,
    [content, occasionId],
    450
  );
  const bookletResult = useAiResult(
    () => aiEngine.curate.monthlyBooklet(content, month),
    fallbackBooklet,
    [content, month],
    450
  );
  const annualResult = useAiResult(
    () => aiEngine.curate.annualReview(content, year),
    fallbackAnnual,
    [content, year],
    450
  );
  const templateResult = useAiResult(
    () => aiEngine.curate.storyTemplates(content),
    fallbackTemplates,
    [content],
    450
  );

  const exhibition = useMemo(() => normalizeAnniversary(exhibitionResult, fallbackExhibition), [exhibitionResult, fallbackExhibition]);
  const booklet = useMemo(() => normalizeMonthly(bookletResult, fallbackBooklet), [bookletResult, fallbackBooklet]);
  const annual = useMemo(() => normalizeAnnual(annualResult, fallbackAnnual), [annualResult, fallbackAnnual]);
  const templates = useMemo(() => normalizeStoryTemplates(templateResult, fallbackTemplates), [templateResult, fallbackTemplates]);
  const activeTemplate = templates.find((item) => item.template === template) ?? templates[0];

  const print = (book: AiExportBook) => {
    setPrintBook(book);
    window.setTimeout(() => window.print(), 80);
  };

  return (
    <section className="workspace-panel exhibition-panel">
      <header className="archive-tool-heading">
        <h2>纪念册工作台</h2>
        <p>选择纪念日、月份或年份整理回忆，编辑小册子目录与摘要后可以导出。</p>
      </header>

      <div className="exhibition-controls">
        <SelectField label="纪念日展厅" value={occasionId} options={occasionOptions.length ? occasionOptions : [["", "默认展厅"]]} onChange={setOccasionId} />
        <SelectField label="月度小册子" value={month} options={monthOptions.length ? monthOptions : [[month, monthLabel(month)]]} onChange={setMonth} />
        <SelectField label="年度回顾" value={year} options={yearOptions.length ? yearOptions : [[year, `${year} 年`]]} onChange={setYear} />
      </div>

      <div className="exhibition-hero-grid">
        <article className="anniversary-showcase">
          <img src={thumbUrl(exhibition.cover)} alt="" onError={(event) => { event.currentTarget.src = exhibition.cover; }} />
          <div>
            <span>{exhibition.subtitle}</span>
            <h3>{exhibition.title}</h3>
            <p>{exhibition.intro}</p>
            <div className="exhibition-actions">
              <button type="button" onClick={() => print(bookFromAnniversary(exhibition))}>
                <FileText size={16} />
                导出 PDF
              </button>
              <button type="button" onClick={() => downloadBookImage(bookFromAnniversary(exhibition))}>
                <ImageDown size={16} />
                导出长图
              </button>
            </div>
          </div>
        </article>

        <div className="exhibition-timeline">
          {exhibition.timeline.map((item) => (
            <button key={item.id} type="button" onClick={() => onEventOpen(item.id)}>
              <img src={thumbUrl(item.cover)} alt="" onError={(event) => { event.currentTarget.src = item.cover; }} />
              <span>{item.meta}</span>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="exhibition-shelves">
        <ExhibitShelf icon={<Camera size={18} />} title="照片" items={exhibition.photos} />
        <ExhibitShelf icon={<Mail size={18} />} title="信件" items={exhibition.letters} />
        <ExhibitShelf icon={<Gift size={18} />} title="愿望" items={exhibition.wishes} />
      </div>

      <div className="booklet-review-grid">
        <MonthlyBookletEditor key={booklet.month} booklet={booklet} content={content} onPrint={print} onDownloadImage={downloadBookImage} />
        <AnnualReviewCard review={annual} content={content} onPrint={print} onDownloadImage={downloadBookImage} />
      </div>

      <section className="template-gallery">
        <header>
          <div>
            <LayoutTemplate size={18} />
            <span>故事展厅模板</span>
          </div>
          <strong>{activeTemplate?.title}</strong>
        </header>
        <div className="template-tabs">
          {templates.map((item) => (
            <button
              key={item.template}
              type="button"
              className={item.template === template ? "is-active" : ""}
              onClick={() => setTemplate(item.template)}
            >
              {templateIcon(item.template)}
              {item.label}
            </button>
          ))}
        </div>
        {activeTemplate ? <StoryTemplatePreview template={activeTemplate} onEventOpen={onEventOpen} /> : null}
      </section>

      {printBook ? <PrintMemoryBook book={printBook} /> : null}
    </section>
  );
}

function ExhibitShelf({ icon, title, items }: { icon: ReactNode; title: string; items: AiAnniversaryExhibition["photos"] }) {
  return (
    <article className="exhibit-shelf">
      <header>
        {icon}
        <span>{title}</span>
        <strong>{items.length}</strong>
      </header>
      <div>
        {items.slice(0, 3).map((item) => (
          <section key={item.id}>
            {item.cover ? <img src={thumbUrl(item.cover)} alt="" onError={(event) => { event.currentTarget.src = item.cover ?? ""; }} /> : null}
            <span>{item.meta}</span>
            <strong>{item.title}</strong>
            <p>{item.body}</p>
          </section>
        ))}
      </div>
    </article>
  );
}

function MonthlyBookletEditor({
  booklet,
  content,
  onPrint,
  onDownloadImage
}: {
  booklet: AiMonthlyBooklet;
  content: CoupleContent;
  onPrint: (book: AiExportBook) => void;
  onDownloadImage: (book: AiExportBook) => void;
}) {
  const [summary, setSummary] = useState(booklet.summary);
  const [directory, setDirectory] = useState(booklet.directory.join("\n"));
  useEffect(() => {
    setSummary(booklet.summary);
    setDirectory(booklet.directory.join("\n"));
  }, [booklet.summary, booklet.directory]);
  const eventTitleById = useMemo(
    () => new Map(content.events.map((event) => [event.id, event.title] as const)),
    [content.events]
  );
  const exportBook = {
    ...bookFromMonthly(booklet, summary, directory.split(/\n+/).map((line) => line.trim()).filter(Boolean)),
    pages: [
      { title: "可编辑摘要", body: summary, bullets: directory.split(/\n+/).map((line) => line.trim()).filter(Boolean) },
      ...booklet.chapters.map((chapter) => ({
        title: chapter.title,
        body: chapter.body,
        bullets: chapter.eventIds.slice(0, 4).map((id) => eventTitleById.get(id) ?? "未命名故事")
      }))
    ]
  };

  return (
    <article className="monthly-booklet" key={booklet.month}>
      <header>
        <CalendarDays size={18} />
        <div>
          <span>月度小册子</span>
          <strong>{booklet.title}</strong>
        </div>
      </header>
      <label>
        <span>可编辑摘要</span>
        <textarea value={summary} onChange={(event) => setSummary(event.target.value)} />
      </label>
      <label>
        <span>可编辑目录</span>
        <textarea value={directory} onChange={(event) => setDirectory(event.target.value)} />
      </label>
      <div className="booklet-chapters">
        {booklet.chapters.map((chapter) => (
          <section key={chapter.title}>
            <strong>{chapter.title}</strong>
            <p>{chapter.body}</p>
          </section>
        ))}
      </div>
      <div className="exhibition-actions">
        <button type="button" onClick={() => onPrint(exportBook)}>
          <FileText size={16} />
          导出 PDF
        </button>
        <button type="button" onClick={() => onDownloadImage(exportBook)}>
          <ImageDown size={16} />
          导出长图
        </button>
      </div>
    </article>
  );
}

function AnnualReviewCard({
  review,
  content,
  onPrint,
  onDownloadImage
}: {
  review: AiAnnualReview;
  content: CoupleContent;
  onPrint: (book: AiExportBook) => void;
  onDownloadImage: (book: AiExportBook) => void;
}) {
  const eventTitleById = useMemo(() => new Map(content.events.map((event) => [event.id, event.title] as const)), [content.events]);
  const exportBook: AiExportBook = {
    ...bookFromAnnual(review),
    pages: [
      { title: "今年我们一起保存了什么", body: review.closing, bullets: review.savedTogether },
      ...review.chapters.map((chapter) => ({
        title: chapter.title,
        body: chapter.body,
        bullets: chapter.eventIds.slice(0, 4).map((id) => eventTitleById.get(id) ?? "未命名故事")
      })),
      { title: "年度关键词", body: "这些词不是评分，只是这一年反复出现的线索。", bullets: review.keywords }
    ]
  };

  return (
    <article className="annual-review-card">
      <header>
        <Sparkles size={18} />
        <div>
          <span>年度回顾</span>
          <strong>{review.subtitle}</strong>
        </div>
      </header>
      <img src={thumbUrl(review.cover)} alt="" onError={(event) => { event.currentTarget.src = review.cover; }} />
      <div className="annual-saved-list">
        {review.savedTogether.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>
      <div className="booklet-chapters">
        {review.chapters.map((chapter) => (
          <section key={chapter.title}>
            <strong>{chapter.title}</strong>
            <p>{chapter.body}</p>
          </section>
        ))}
      </div>
      <div className="tag-row">
        {review.keywords.map((keyword) => <Tag key={keyword}>{keyword}</Tag>)}
      </div>
      <div className="exhibition-actions">
        <button type="button" onClick={() => onPrint(exportBook)}>
          <FileText size={16} />
          导出 PDF
        </button>
        <button type="button" onClick={() => onDownloadImage(exportBook)}>
          <ImageDown size={16} />
          导出长图
        </button>
      </div>
    </article>
  );
}

function templateIcon(template: AiStoryTemplateKind) {
  if (template === "birthday") return <CakeSlice size={16} />;
  if (template === "repair") return <HeartHandshake size={16} />;
  if (template === "trip") return <MapPinned size={16} />;
  return <BookHeart size={16} />;
}

function StoryTemplatePreview({
  template,
  onEventOpen
}: {
  template: AiStoryExhibitTemplate;
  onEventOpen: (eventId: string) => void;
}) {
  return (
    <div className="template-preview">
      {template.hero ? (
        <button type="button" className="template-hero" onClick={() => onEventOpen(template.hero?.id ?? "")}>
          <img src={thumbUrl(template.hero.cover)} alt="" onError={(event) => { event.currentTarget.src = template.hero?.cover ?? ""; }} />
          <span>{template.hero.meta}</span>
          <strong>{template.hero.title}</strong>
          <p>{template.hero.body}</p>
        </button>
      ) : (
        <div className="template-hero template-hero--empty">
          <span>可能相关</span>
          <strong>{template.label}</strong>
          <p>暂时没有找到明确事件，这个模板会先保留空位，不假装已经发生。</p>
        </div>
      )}
      <div className="template-slots">
        {template.slots.map((slot) => (
          <section key={slot.title}>
            <span>{slot.assetType}</span>
            <strong>{slot.title}</strong>
            <p>{slot.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}

function PrintMemoryBook({ book }: { book: AiExportBook }) {
  return (
    <article className="print-memory-book">
      <header>
        <span>{book.subtitle}</span>
        <h1>{book.title}</h1>
        <p>{book.footer}</p>
      </header>
      {book.pages.map((page) => (
        <section key={page.title}>
          <h2>{page.title}</h2>
          <p>{page.body}</p>
          <ul>
            {page.bullets.filter(Boolean).map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

function AlbumDetail({
  content,
  album,
  onCityOpen,
  onLetterDraft,
  onEventOpen
}: {
  content: CoupleContent;
  album: MemoryAlbum;
  onCityOpen: (city: string) => void;
  onLetterDraft: (event: MemoryEvent) => void;
  onEventOpen: (eventId: string) => void;
}) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const closePreview = useCallback(() => setPreviewIndex(null), []);
  const reduceMotion = useReducedMotion();
  const isCompactAlbumWall = useMediaQuery(compactAlbumWallQuery);
  const photoPageSize = isCompactAlbumWall ? 12 : 24;
  const [isPhotoWallOpen, setIsPhotoWallOpen] = useState(!isCompactAlbumWall);
  const [visiblePhotoCount, setVisiblePhotoCount] = useState(photoPageSize);
  const albumPhotos = useMemo(
    () => content.photos.filter((photo) => photo.albumId === album.id),
    [album.id, content.photos]
  );
  const compactPreviewPhotos = albumPhotos.slice(0, 4);
  const visiblePhotos = albumPhotos.slice(0, visiblePhotoCount);
  const event = getAlbumEvent(content.events, album);
  const coverUrl = album.coverUrl || albumPhotos[0]?.url || content.config.heroImage;
  const detailTheme = {
    ...coverPaletteVars(coverUrl),
    ...cityThemeVars(album.city)
  } as CSSProperties;
  const siblingAlbums = content.albums
    .filter((item) => item.id !== album.id && item.city === album.city)
    .slice(0, 3);

  useEffect(() => {
    setIsPhotoWallOpen(!isCompactAlbumWall);
    setVisiblePhotoCount(photoPageSize);
  }, [isCompactAlbumWall, photoPageSize]);

  return (
    <motion.aside
      className="event-detail darkroom-detail album-detail archive-reading-page"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      style={detailTheme}
    >
      <div className="event-detail__cover-wrap">
        <img className="event-detail__cover" src={thumbUrl(coverUrl)} alt="" onError={(event) => restorePhotoSource(event, coverUrl)} />
        <span>{album.city}</span>
      </div>
      <div className="event-detail__body">
        <span><time dateTime={album.date}>{archiveImprintDate(album.date)}</time> · {albumPhotos.length || album.photoCount} 张</span>
        <h3>{archiveAlbumLabel(album)}</h3>
        <p>{album.summary}</p>
        <div className="event-detail__actions">
          <button type="button" onClick={() => onCityOpen(album.city)}>
            <MapPinned size={16} />
            在地图上查看
          </button>
          {event ? (
            <button type="button" onClick={() => onEventOpen(event.id)}>
              <BookHeart size={16} />
              打开关联事件
            </button>
          ) : null}
          {event ? (
            <button type="button" onClick={() => onLetterDraft(event)}>
              <MessageCircle size={16} />
              写一封信
            </button>
          ) : null}
        </div>
        <div className="tag-row">
          {album.tags.map((item) => <Tag key={item}>{item}</Tag>)}
        </div>
        <section
          className={isPhotoWallOpen ? "album-contact-sheet" : "album-contact-sheet album-contact-sheet--collapsed"}
          aria-label={`${album.title} 的照片`}
        >
          <header>
            <div>
              <Images size={18} />
              <span>照片墙</span>
            </div>
            <strong>{albumPhotos.length || album.photoCount} 张照片</strong>
          </header>
          {!albumPhotos.length ? (
            <p>这本相册暂无可浏览的照片。</p>
          ) : isPhotoWallOpen ? (
            <>
              <div className="album-photo-wall">
                {visiblePhotos.map((photo, index) => (
                  <button key={photo.id} type="button" aria-label={`查看照片 ${photo.title}`} onClick={() => setPreviewIndex(index)}>
                    <img
                      src={thumbUrl(photo.url)}
                      alt={photo.title}
                      loading={index > 8 ? "lazy" : "eager"}
                      onError={(event) => restorePhotoSource(event, photo.url)}
                    />
                  </button>
                ))}
              </div>
              {visiblePhotoCount < albumPhotos.length ? (
                <button
                  type="button"
                  className="album-load-more"
                  onClick={() => setVisiblePhotoCount((count) => Math.min(count + photoPageSize, albumPhotos.length))}
                >
                  再加载 {Math.min(photoPageSize, albumPhotos.length - visiblePhotoCount)} 张
                </button>
              ) : null}
            </>
          ) : (
            <div className="album-photo-preview">
              <div className="album-photo-preview__strip" aria-label={`${album.title} 的照片预览`}>
                {compactPreviewPhotos.map((photo, index) => (
                  <button key={photo.id} type="button" aria-label={`查看照片 ${photo.title}`} onClick={() => setPreviewIndex(index)}>
                    <img
                      src={thumbUrl(photo.url)}
                      alt={photo.title}
                      loading="lazy"
                      onError={(event) => restorePhotoSource(event, photo.url)}
                    />
                  </button>
                ))}
              </div>
              <button type="button" className="album-photo-wall-toggle" onClick={() => setIsPhotoWallOpen(true)}>
                <Images size={16} />
                展开 {albumPhotos.length || album.photoCount} 张照片
              </button>
            </div>
          )}
        </section>
        <section className="album-context-panel">
          <RelatedBlock icon={<Camera size={18} />} title="照片" items={[`${albumPhotos.length || album.photoCount} 张`]} />
          <RelatedBlock icon={<BookHeart size={18} />} title="事件" items={event ? [event.title] : []} />
          <RelatedBlock icon={<Images size={18} />} title="同城相册" items={siblingAlbums.map((item) => item.title)} />
          <RelatedBlock icon={<MapPinned size={18} />} title="地点" items={[album.city]} />
        </section>
        {previewIndex !== null && albumPhotos[previewIndex] ? (
          <MemoryPhotoLightbox photos={albumPhotos} initialIndex={previewIndex} onClose={closePreview} />
        ) : null}
      </div>
    </motion.aside>
  );
}

export function EventDetail({
  content,
  event,
  onCityOpen,
  onLetterDraft,
  onEventOpen
}: {
  content: CoupleContent;
  event: MemoryEvent;
  onCityOpen: (city: string) => void;
  onLetterDraft: (event: MemoryEvent) => void;
  onEventOpen: (eventId: string) => void;
}) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [visibleWallPhotos, setVisibleWallPhotos] = useState(8);
  const closePreview = useCallback(() => setPreviewIndex(null), []);
  const reduceMotion = useReducedMotion();
  const related = getRelated(content, event);
  const curation = useMemo(
    () => aiFallbacks.curate.event(event, content),
    [content, event]
  );
  const city = getEventCity(event);
  const coverUrl = getEventCover(content, event);
  const detailTheme = {
    ...coverPaletteVars(coverUrl),
    ...cityThemeVars(city)
  } as CSSProperties;
  const photoStrip = related.photos.length
    ? related.photos
    : [
        {
          id: `${event.id}-cover`,
          title: event.title,
          caption: event.summary,
          url: coverUrl
        }
      ];
  const sameCityEvents = content.events
    .filter((item) => item.id !== event.id && getEventCity(item) === city)
    .slice(0, 3);

  return (
    <motion.aside
      className="event-detail darkroom-detail archive-reading-page"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      style={detailTheme}
    >
      <div className="event-detail__cover-wrap">
        <img className="event-detail__cover" src={thumbUrl(coverUrl)} alt="" onError={(error) => restorePhotoSource(error, coverUrl)} />
        <span>{getEventCity(event)}</span>
      </div>
      <div className="event-detail__body">
        <span>
          <time dateTime={event.date}>{archiveImprintDate(event.date)}</time> · {eventKindLabels[event.kind]}
          {event.visibility === "private" ? " · 仅自己可见" : null}
        </span>
        <h3>{event.title}</h3>
        <p>{event.summary}</p>
        <div className="event-detail__actions">
          <button type="button" onClick={() => onCityOpen(city)}>
            <MapPinned size={16} />
            在地图上查看
          </button>
          <button type="button" onClick={() => onLetterDraft(event)}>
            <MessageCircle size={16} />
            写一封信
          </button>
        </div>
        <div className="tag-row">
          {event.tags.map((item) => <Tag key={item}>{item}</Tag>)}
        </div>
        <details className="archive-curation">
          <summary onFocus={keepArchiveSummaryVisible}>
            <Sparkles size={17} aria-hidden="true" /> 回忆线索 <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="ai-curator-panel">
            <div className="ai-curator-grid">
              <article className="ai-curator-copy">
                <span>回忆剪影</span>
                <h4>{curation.filmTitle}</h4>
                <p>{curation.narration}</p>
                <blockquote>{curation.polaroidLine}</blockquote>
              </article>
              <article className="ai-storyline">
                <span>时间线索</span>
                {curation.storyLine.map((line) => (
                  <p key={line}>
                    <Route size={14} />
                    {line}
                  </p>
                ))}
              </article>
            </div>
            <div className="ai-curator-keywords">
              {curation.relationKeywords.map((keyword) => (
                <Tag key={keyword}>{keyword}</Tag>
              ))}
            </div>
            {curation.hiddenLinks.length ? (
              <div className="ai-hidden-links">
                {curation.hiddenLinks.map((link) => (
                  <button key={link.id} type="button" onClick={() => onEventOpen(link.id)}>
                    <span>{link.meta}</span>
                    <strong>{link.title}</strong>
                    <small>{link.reason}</small>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </details>
        <div className="event-story">
          {related.journals.map((entry) => (
            <article key={entry.id}>
              <strong>{entry.title}</strong>
              <p>{entry.body}</p>
            </article>
          ))}
          {related.wishes.map((wish) => (
            <article key={wish.id}>
              <strong>{wish.title}</strong>
              <p>{wish.note}</p>
            </article>
          ))}
        </div>
        <section className="memory-center" aria-label="照片与同城回忆">
          <header>
            <strong>照片与同城回忆</strong>
          </header>
          <div className="memory-center__photos">
            {photoStrip.slice(0, visibleWallPhotos).map((photo, index) => (
              <button key={photo.id} type="button" onClick={() => setPreviewIndex(index)}>
                <img src={thumbUrl(photo.url)} alt="" loading="lazy" onError={(error) => restorePhotoSource(error, photo.url)} />
                <strong>{photo.title}</strong>
              </button>
            ))}
          </div>
          {visibleWallPhotos < photoStrip.length ? (
            <button className="album-load-more" type="button" onClick={() => setVisibleWallPhotos((count) => count + 8)}>查看更多照片</button>
          ) : null}
          <div className="memory-center__routes">
            <button type="button" onClick={() => onCityOpen(city)}>
              <MapPinned size={16} />
              看 {city} 的所有记忆
            </button>
            {sameCityEvents.map((item) => (
              <button key={item.id} type="button" onClick={() => onEventOpen(item.id)}>
                <BookHeart size={16} />
                {item.title}
              </button>
            ))}
          </div>
        </section>
        <div className="related-grid" aria-label="关联素材">
          <RelatedBlock icon={<Images size={18} />} title="相册" items={related.albums.map((item) => item.title)} />
          <RelatedBlock icon={<Camera size={18} />} title="照片" items={related.photos.map((item) => item.title)} />
          <RelatedBlock icon={<BookHeart size={18} />} title="日记" items={related.journals.map((item) => item.title)} />
          <RelatedBlock icon={<Mail size={18} />} title="信件" items={related.letters.map((item) => item.body.slice(0, 18))} />
        </div>
        {previewIndex !== null && photoStrip[previewIndex] ? (
          <MemoryPhotoLightbox photos={photoStrip} initialIndex={previewIndex} onClose={closePreview} />
        ) : null}
      </div>
    </motion.aside>
  );
}

function MemoryPhotoLightbox({
  photos,
  initialIndex,
  onClose
}: {
  photos: PreviewPhoto[];
  initialIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const gestureStart = useRef<{ x: number; y: number } | null>(null);
  const photo = photos[index];
  useDialogFocusTrap(dialogRef, { onEscape: onClose });
  useBodyScrollLock();

  if (typeof document === "undefined" || !photo) {
    return null;
  }

  const caption = photo.caption || photo.story;
  const photoInfo = caption?.includes("???") && photo.url.startsWith("/love-photos/")
    ? [photo.location, photo.date ? formatDate(photo.date) : ""].filter(Boolean).join(" · ")
    : caption;
  const movePhoto = (step: number) => setIndex((current) => Math.min(photos.length - 1, Math.max(0, current + step)));
  const handleGestureStart = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch" && event.isPrimary) {
      gestureStart.current = { x: event.clientX, y: event.clientY };
    }
  };
  const handleGestureEnd = (event: PointerEvent<HTMLElement>) => {
    const start = gestureStart.current;
    gestureStart.current = null;
    if (!start || event.pointerType !== "touch" || !event.isPrimary) {
      return;
    }
    const distanceX = event.clientX - start.x;
    const distanceY = event.clientY - start.y;
    if (Math.abs(distanceX) > 40 && Math.abs(distanceX) > Math.abs(distanceY)) {
      movePhoto(distanceX > 0 ? -1 : 1);
    }
  };

  return createPortal(
    <div
      className="memory-lightbox memory-gallery"
      role="dialog"
      aria-modal="true"
      aria-label="照片预览"
      ref={dialogRef}
      tabIndex={-1}
      onClick={(event) => {
        if (event.currentTarget === event.target) {
          onClose();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          movePhoto(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
    >
      <button type="button" className="memory-gallery__close" onClick={onClose} aria-label="关闭照片预览">
        <X size={18} />
      </button>
      <figure
        className="memory-gallery__photo"
        onPointerDown={handleGestureStart}
        onPointerUp={handleGestureEnd}
        onPointerCancel={() => { gestureStart.current = null; }}
      >
        <img src={photo.url} alt={photo.title} draggable={false} />
      </figure>
      <footer className="memory-gallery__footer">
        <p className="memory-gallery__caption">
          <strong>{photo.title}</strong>
          {photoInfo ? <span>{photoInfo}</span> : null}
        </p>
        {photos.length > 1 ? (
          <div className="memory-gallery__navigation" aria-label="照片翻页">
            <button type="button" onClick={() => movePhoto(-1)} aria-label="上一张照片" disabled={index === 0}>
              <ChevronLeft size={19} />
            </button>
            <span role="status" aria-label={`第 ${index + 1} 张，共 ${photos.length} 张`}>{index + 1} / {photos.length}</span>
            <button type="button" onClick={() => movePhoto(1)} aria-label="下一张照片" disabled={index === photos.length - 1}>
              <ChevronRight size={19} />
            </button>
          </div>
        ) : null}
      </footer>
    </div>,
    document.body
  );
}

function RelatedBlock({ icon, title, items }: { icon: ReactNode; title: string; items: string[] }) {
  return (
    <article className="related-block">
      <div>
        {icon}
        <span>{title}</span>
      </div>
      <strong>{items.length}</strong>
      <p>{items.slice(0, 2).join(" / ") || "待补"}</p>
    </article>
  );
}
