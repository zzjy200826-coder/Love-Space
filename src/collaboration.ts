import type { AppView, NextOccasion } from "./domain";
import type { CoupleContent, JournalEntry, MailboxLetter, MemoryEvent, Photo, VisibilityScope, Wish } from "./content";
import { formatDate, getEventCity } from "./domain";

export type PermissionLayer = {
  id: VisibilityScope;
  title: string;
  subtitle: string;
  description: string;
  count: number;
  tone: "private" | "shared" | "letter";
  items: Array<{
    id: string;
    title: string;
    meta: string;
    body: string;
  }>;
};

export type CollaborationPresenceItem = {
  id: string;
  actor: string;
  action: string;
  targetTitle: string;
  meta: string;
  target: { type: "event"; id: string } | { type: "view"; view: AppView };
};

export type CleanIssue = {
  id: string;
  title: string;
  body: string;
  action: string;
  severity: "high" | "medium" | "low";
  count: number;
  items: Array<{ id: string; title: string; meta: string }>;
};

export type CleanReport = {
  score: number;
  totalIssues: number;
  duplicateEvents: CleanIssue;
  emptyTitleEvents: CleanIssue;
  disconnectedPhotos: CleanIssue;
  orphanJournals: CleanIssue;
  unlinkedWishes: CleanIssue;
  issues: CleanIssue[];
};

export type DesktopWidgetItem = {
  id: "occasion" | "letter" | "question";
  label: string;
  title: string;
  body: string;
  action: string;
  target: { type: "view"; view: AppView } | { type: "event"; id: string };
};

const normalizeText = (value = "") => value.trim().toLowerCase();

const compact = <T,>(items: Array<T | undefined | null | false>) =>
  items.filter((item): item is T => Boolean(item));

const isPrivateJournal = (entry: JournalEntry) =>
  entry.visibility === "private" || entry.isPrivate || entry.category === "mine" || entry.category === "unsaid" || entry.category === "comfort";

const isSharedEvent = (event: MemoryEvent) => event.visibility !== "private";

const letterNeedsResponse = (letter: MailboxLetter) => !letter.response && (letter.replies?.length ?? 0) === 0;

export const buildPermissionLayers = (content: CoupleContent): PermissionLayer[] => {
  const privateJournals = content.journalEntries.filter(isPrivateJournal);
  const sharedEvents = content.events.filter(isSharedEvent);
  const letters = content.mailbox;

  return [
    {
      id: "private",
      title: "我的私密日记",
      subtitle: "只给自己先放好",
      description: "委屈、没说出口、需要慢慢整理的内容默认进入私密层。系统只提醒，不自动公开。",
      count: privateJournals.length,
      tone: "private",
      items: privateJournals.slice(0, 5).map((entry) => ({
        id: entry.id,
        title: entry.title,
        meta: `${formatDate(entry.date)} · ${entry.author}`,
        body: entry.aiSummary || entry.body.slice(0, 72)
      }))
    },
    {
      id: "shared",
      title: "我们的共同事件",
      subtitle: "两个人都能补一句",
      description: "共同事件、照片、地图和愿望证据链默认属于双人空间，适合协作补全。",
      count: sharedEvents.length,
      tone: "shared",
      items: sharedEvents.slice(0, 5).map((event) => ({
        id: event.id,
        title: event.title,
        meta: `${formatDate(event.date)} · ${getEventCity(event)}`,
        body: event.summary.slice(0, 72)
      }))
    },
    {
      id: "letter",
      title: "给对方的信",
      subtitle: "草稿和发送分开",
      description: "信箱内容属于表达层：可以共写草稿，但永远不自动发送。",
      count: letters.length,
      tone: "letter",
      items: letters.slice(0, 5).map((letter) => ({
        id: letter.id,
        title: `${letter.author} 的信`,
        meta: `${formatDate(letter.date)} · ${letterNeedsResponse(letter) ? "待回应" : "已归档"}`,
        body: letter.body.slice(0, 72)
      }))
    }
  ];
};

export const buildCollaborationPresence = (content: CoupleContent, view: AppView, enabled = false): CollaborationPresenceItem[] => {
  if (!enabled) {
    return [];
  }

  const incompleteEvent =
    content.events.find((event) => isSharedEvent(event) && (!event.linkedJournalIds.length || !event.linkedPhotoIds.length)) ??
    content.events[0];
  const openLetter = content.mailbox.find(letterNeedsResponse);
  const activeWish = content.wishes.find((wish) => wish.status !== "done");

  return compact<CollaborationPresenceItem>([
    incompleteEvent
      ? {
          id: `presence-event-${incompleteEvent.id}`,
          actor: "对方",
          action: "正在补一句",
          targetTitle: incompleteEvent.title,
          meta: view === "memory" ? "同一页协作中" : "共同事件",
          target: { type: "event", id: incompleteEvent.id }
        }
      : null,
    openLetter
      ? {
          id: `presence-letter-${openLetter.id}`,
          actor: "对方",
          action: "正在读信",
          targetTitle: `${openLetter.author} 的信`,
          meta: "信箱表达层",
          target: { type: "view", view: "interaction" }
        }
      : null,
    activeWish
      ? {
          id: `presence-wish-${activeWish.id}`,
          actor: "对方",
          action: "正在看愿望",
          targetTitle: activeWish.title,
          meta: "愿望证据链",
          target: { type: "view", view: "interaction" }
        }
      : null
  ]).slice(0, 3);
};

const makeIssue = (
  id: string,
  title: string,
  body: string,
  action: string,
  severity: CleanIssue["severity"],
  items: CleanIssue["items"]
): CleanIssue => ({
  id,
  title,
  body,
  action,
  severity,
  count: items.length,
  items
});

const eventSignature = (event: MemoryEvent) =>
  [event.date, normalizeText(event.title), normalizeText(getEventCity(event))].join("|");

const isEmptyTitle = (title = "") => {
  const text = normalizeText(title);
  return !text || text.includes("未命名") || text.includes("untitled") || text.includes("无标题");
};

const photoLinked = (photo: Photo, eventIds: Set<string>, linkedPhotoIds: Set<string>, albumIds: Set<string>) => {
  if (photo.eventId && eventIds.has(photo.eventId)) return true;
  if (photo.albumId && albumIds.has(photo.albumId)) return true;
  return linkedPhotoIds.has(photo.id);
};

const journalLinked = (entry: JournalEntry, eventIds: Set<string>, linkedJournalIds: Set<string>) => {
  if (entry.eventId && eventIds.has(entry.eventId)) return true;
  return linkedJournalIds.has(entry.id);
};

const wishLinked = (wish: Wish, eventIds: Set<string>, linkedWishIds: Set<string>) => {
  if (wish.eventId && eventIds.has(wish.eventId)) return true;
  if (linkedWishIds.has(wish.id)) return true;
  return Boolean((wish.evidencePhotoIds?.length ?? 0) + (wish.evidenceJournalIds?.length ?? 0) + (wish.evidenceMailboxIds?.length ?? 0));
};

export const buildCleanReport = (content: CoupleContent): CleanReport => {
  const eventIds = new Set(content.events.map((event) => event.id));
  const albumIds = new Set(content.albums.map((album) => album.id));
  const linkedPhotoIds = new Set(content.events.flatMap((event) => event.linkedPhotoIds));
  const linkedJournalIds = new Set(content.events.flatMap((event) => event.linkedJournalIds));
  const linkedWishIds = new Set(content.events.flatMap((event) => event.linkedWishIds));
  const duplicateGroups = new Map<string, MemoryEvent[]>();

  for (const event of content.events) {
    const key = eventSignature(event);
    duplicateGroups.set(key, [...(duplicateGroups.get(key) ?? []), event]);
  }

  const duplicateItems = Array.from(duplicateGroups.values())
    .filter((group) => group.length > 1)
    .flatMap((group) =>
      group.map((event, index) => ({
        id: `${event.id}-${index}`,
        title: event.title,
        meta: `${formatDate(event.date)} · ${getEventCity(event)}`
      }))
    );

  const emptyTitleItems = content.events
    .filter((event) => isEmptyTitle(event.title))
    .map((event) => ({ id: event.id, title: event.title || "空标题事件", meta: `${formatDate(event.date)} · ${getEventCity(event)}` }));

  const disconnectedPhotoItems = content.photos
    .filter((photo) => !photoLinked(photo, eventIds, linkedPhotoIds, albumIds))
    .map((photo) => ({ id: photo.id, title: photo.title || "未命名照片", meta: `${formatDate(photo.date)} · ${photo.location || "未标地点"}` }));

  const orphanJournalItems = content.journalEntries
    .filter((entry) => !journalLinked(entry, eventIds, linkedJournalIds))
    .map((entry) => ({ id: entry.id, title: entry.title || "孤儿日记", meta: `${formatDate(entry.date)} · ${entry.author}` }));

  const unlinkedWishItems = content.wishes
    .filter((wish) => !wishLinked(wish, eventIds, linkedWishIds))
    .map((wish) => ({ id: wish.id, title: wish.title || "未关联愿望", meta: `${formatDate(wish.targetDate)} · ${wish.status}` }));

  const issues = [
    makeIssue("duplicate-events", "重复事件", "日期、标题和城市高度相似，适合合并或确认是否是同一段故事。", "合并重复项前先人工确认", "high", duplicateItems),
    makeIssue("empty-title-events", "空标题事件", "标题缺失会影响搜索、地图路线和纪念册目录。", "补一个能被未来搜到的标题", "medium", emptyTitleItems),
    makeIssue("disconnected-photos", "断联照片", "这些照片暂时没有稳定挂到事件或相册里，容易在故事线里消失。", "关联到事件或放入素材收件箱", "medium", disconnectedPhotoItems),
    makeIssue("orphan-journals", "孤儿日记", "日记没有连到事件时，回忆策展会少一层旁白。", "给日记找一个对应事件", "low", orphanJournalItems),
    makeIssue("unlinked-wishes", "未关联愿望", "愿望没有证据链时，完成后很难自动生成小仪式页面。", "关联照片、日记、信件或事件", "low", unlinkedWishItems)
  ];
  const totalIssues = issues.reduce((sum, issue) => sum + issue.count, 0);
  const score = Math.max(28, Math.round(100 - Math.min(72, totalIssues * 7)));

  return {
    score,
    totalIssues,
    duplicateEvents: issues[0]!,
    emptyTitleEvents: issues[1]!,
    disconnectedPhotos: issues[2]!,
    orphanJournals: issues[3]!,
    unlinkedWishes: issues[4]!,
    issues
  };
};

export const buildDesktopWidgets = (
  content: CoupleContent,
  nextOccasion: NextOccasion | null,
  question: string
): DesktopWidgetItem[] => {
  const openLetter = content.mailbox.find(letterNeedsResponse);
  const latestEvent = content.events[0];

  return [
    {
      id: "occasion",
      label: "下个纪念日",
      title: nextOccasion?.occasion.title ?? "还没有置顶纪念日",
      body: nextOccasion ? `${nextOccasion.daysLeft} 天后 · ${formatDate(nextOccasion.targetDate)}` : "去我的页补一个重要日子。",
      action: "打开保险柜",
      target: { type: "view", view: "more" }
    },
    {
      id: "letter",
      label: "未读信",
      title: openLetter ? `${openLetter.author} 的信` : "没有待回应的信",
      body: openLetter ? openLetter.body.slice(0, 52) : "今晚也可以主动写一句。",
      action: "去信箱",
      target: { type: "view", view: "interaction" }
    },
    {
      id: "question",
      label: "今日小问题",
      title: question,
      body: latestEvent ? `可归档到《${latestEvent.title}》` : "回答后可以保存成日记。",
      action: "今晚回答",
      target: latestEvent ? { type: "event", id: latestEvent.id } : { type: "view", view: "interaction" }
    }
  ];
};
