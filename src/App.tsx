import { FormEvent, lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookHeart,
  Camera,
  Heart,
  Home,
  ImagePlus,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  MapPinned,
  MessageCircle,
  MessageSquareText,
  Mic,
  PenLine,
  Plus,
  Search,
  Sparkles,
  UsersRound,
  X
} from "lucide-react";
import { createId, fallbackImage, seedContent } from "./content";
import { aiEngine, aiFallbacks, type AiLinkSuggestion, type AiSearchItem } from "./aiEngine";
import type {
  CoupleConfig,
  CoupleContent,
  ConfirmationRole,
  DailyMood,
  MailResponse,
  MailboxLetter,
  MemoryAlbum,
  MaterialInboxItem,
  MaterialInboxKind,
  MaterialInboxStatus,
  MemoryEvent,
  MemoryEventKind,
  MoodKey,
  Occasion,
  PhotoBatchImportDraft,
  VisibilityScope,
  Photo,
  JournalEntry,
  Wish,
  WishStatus
} from "./content";
import { useAiResult } from "./hooks/useAiResult";
import {
  createContentStore,
  loadContent,
  normalizeContent,
  type ContentStore,
  type ContentStoreStatus
} from "./storage";
import {
  daysBetween,
  eventKindLabels,
  findNextOccasion,
  formatDate,
  getEventCity,
  formatDateKey,
  moodMeta,
  navItems,
  type AppView
} from "./domain";
import { roomThemeVars } from "./theme";
import { buildCollaborationPresence, type CollaborationPresenceItem } from "./collaboration";
import { Field, Modal, SelectField, TextArea } from "./components/Primitives";
import { useBodyScrollLock, useDialogFocusTrap } from "./hooks/useDialogFocusTrap";
import { TodayView } from "./views/TodayView";
import { MemoryArchiveView } from "./views/MemoryArchiveView";
import { MapView } from "./views/MapView";
import { InteractionView, type MailboxDraftSeed } from "./views/InteractionView";
import { MoreView } from "./views/MoreView";
import type { AdminOccasionDraft } from "./views/AdminOccasions";
import type { AdminEventPatch } from "./views/AdminRecords";
import { chooseNativePhoto, isNativeApp, takeNativePhoto, type NativeImageAsset } from "./mobileRuntime";
import { createHostedStore, isHostedSpace, validateSharedContent, type SpaceMember } from "./hostedSpace";

const sessionKey = "love-space-unlocked-v4";
const mobileNavMediaQuery = "(max-width: 980px)";
const AdminView = lazy(() => import("./views/AdminView").then(({ AdminView }) => ({ default: AdminView })));
const isAdminLocation = () => window.location.pathname.replace(/\/$/, "") === "/admin";
const canDeleteOccasion = (occasion: Occasion) => !seedContent.occasions.some((initial) => initial.id === occasion.id);

const uniqueStrings = (items: Array<string | undefined | null>) =>
  Array.from(new Set(items.filter((item): item is string => Boolean(item?.trim()))));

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

const iconByView: Record<AppView, typeof Home> = {
  today: Home,
  memory: BookHeart,
  map: MapPinned,
  interaction: MessageCircle,
  more: UsersRound
};

const initialSyncStatus: ContentStoreStatus = {
  mode: "local",
  ok: true,
  message: "正在使用本地内容库。",
  updatedAt: new Date().toISOString()
};

type MaterialInboxDraft = Omit<MaterialInboxItem, "id" | "createdAt" | "status"> & {
  status?: MaterialInboxStatus;
};

const materialKindLabels: Record<MaterialInboxKind, string> = {
  text: "一句话",
  photo: "照片",
  screenshot: "截图",
  voice: "语音"
};

const materialToRecordSeed = (item: MaterialInboxItem) => {
  const source = item.transcript || item.body || item.title;
  const tags = item.tags.length ? `关键词：${item.tags.join("、")}` : "";
  return `${item.date} ${materialKindLabels[item.kind]}素材《${item.title}》\n${source}\n${tags}`.trim();
};

const materialModeHint = (item: MaterialInboxItem): SignalMode =>
  item.kind === "photo" || item.kind === "screenshot" ? "photo" : "story";

type HostedSession = {
  member: SpaceMember;
  signOut: () => Promise<boolean>;
  onSessionExpired: () => void;
};

function App({ hosted }: { hosted?: HostedSession }) {
  const storeRef = useRef<ContentStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = hosted ? createHostedStore(hosted.onSessionExpired) : createContentStore();
  }

  const [content, setContent] = useState<CoupleContent>(() => hosted ? normalizeContent(seedContent) : loadContent());
  const [syncStatus, setSyncStatus] = useState<ContentStoreStatus>(initialSyncStatus);
  const [hostedLoaded, setHostedLoaded] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [hostedSaving, setHostedSaving] = useState(false);
  const [unsavedMessage, setUnsavedMessage] = useState("");
  const saveVersion = useRef(0);
  const [isUnlocked, setIsUnlocked] = useState(() => Boolean(hosted) || sessionStorage.getItem(sessionKey) === "true");
  const [isAdminView, setIsAdminView] = useState(isAdminLocation);
  const [activeView, setActiveView] = useState<AppView>("today");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [mapFocusCity, setMapFocusCity] = useState<string | null>(null);
  const [mailDraftSeed, setMailDraftSeed] = useState<MailboxDraftSeed>();
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [recordSeed, setRecordSeed] = useState("");
  const [recordModeHint, setRecordModeHint] = useState<SignalMode | null>(null);
  const [recordSourceMaterial, setRecordSourceMaterial] = useState<MaterialInboxItem | null>(null);
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState(false);
  const [quickCaptureMode, setQuickCaptureMode] = useState<MaterialInboxKind>("text");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const handleHistory = () => {
      setIsAdminView(isAdminLocation());
      setIsRecordOpen(false);
      setIsQuickCaptureOpen(false);
      setIsSearchOpen(false);
    };
    window.addEventListener("popstate", handleHistory);
    return () => window.removeEventListener("popstate", handleHistory);
  }, []);

  useEffect(() => {
    let isMounted = true;
    void storeRef.current?.load().then((result) => {
      if (!isMounted) {
        return;
      }
      setContent(result.content);
      setSyncStatus(result.status);
      setHostedLoaded(result.status.ok);
    });
    return () => {
      isMounted = false;
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!hostedSaving && !unsavedMessage) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hostedSaving, unsavedMessage]);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsSearchOpen(true);
      }
      if (event.key === "Escape") {
        setIsSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onNativeBack = (event: Event) => {
      if (isSearchOpen) {
        event.preventDefault();
        setIsSearchOpen(false);
        return;
      }
      if (isRecordOpen) {
        event.preventDefault();
        setIsRecordOpen(false);
        return;
      }
      if (isQuickCaptureOpen) {
        event.preventDefault();
        setIsQuickCaptureOpen(false);
        return;
      }
      if (isAdminView) {
        event.preventDefault();
        window.history.pushState(null, "", "/");
        setIsAdminView(false);
        setActiveView("today");
        window.scrollTo({ top: 0, behavior: "instant" });
        return;
      }
      if (selectedEventId) {
        event.preventDefault();
        setSelectedEventId(null);
        return;
      }
      if (activeView !== "today") {
        event.preventDefault();
        setActiveView("today");
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    };
    window.addEventListener("love-space:native-back", onNativeBack);
    return () => window.removeEventListener("love-space:native-back", onNativeBack);
  }, [activeView, isAdminView, isQuickCaptureOpen, isRecordOpen, isSearchOpen, selectedEventId]);

  const persistContent = (next: CoupleContent, message = "已保存。") => {
    const normalized = normalizeContent(next);
    if (hosted) {
      const validation = validateSharedContent(normalized);
      if (validation) {
        setToast(validation);
        return;
      }
    }
    setContent(normalized);
    if (hosted) {
      const version = ++saveVersion.current;
      setHostedSaving(true);
      setUnsavedMessage("");
      void storeRef.current?.save(normalized).then((status) => {
        if (version !== saveVersion.current) return;
        setHostedSaving(false);
        setSyncStatus(status);
        if (!status.ok) {
          setUnsavedMessage(status.message);
          return;
        }
        if (status.savedContent) setContent(status.savedContent);
        setToast(message);
      });
      return;
    }
    setToast(message);
    void storeRef.current?.save(normalized).then(setSyncStatus);
  };

  const readHostedVersion = () => {
    setHostedLoaded(false);
    setUnsavedMessage("");
    setSyncStatus(initialSyncStatus);
    setLoadAttempt((attempt) => attempt + 1);
  };

  const downloadUnsavedVersion = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "love-space-unsaved.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const daysTogether = useMemo(() => daysBetween(content.config.startDate), [content.config.startDate]);
  const nextOccasion = useMemo(() => findNextOccasion(content.occasions), [content.occasions]);
  const today = formatDateKey(new Date());
  const todayMood = useMemo(
    () => content.dailyMoods.find((item) => item.date === today && (!hosted || item.authorId === hosted.member.username)) ?? null,
    [content.dailyMoods, hosted?.member.username, today]
  );
  const openAdmin = () => {
    if (isAdminView) return;
    window.history.pushState(null, "", "/admin");
    setIsAdminView(true);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const leaveAdmin = () => {
    if (!isAdminView) return;
    window.history.pushState(null, "", "/");
    setIsAdminView(false);
  };
  const lockSpace = () => {
    if (hosted) {
      if (hostedSaving || unsavedMessage) {
        setToast("请先处理当前尚未保存的改动。");
        return;
      }
      void hosted.signOut().then((done) => {
        if (!done) setToast("暂时无法安全退出，请重试。");
      });
      return;
    }
    sessionStorage.removeItem(sessionKey);
    setIsUnlocked(false);
  };
  const navigate = (view: AppView) => {
    leaveAdmin();
    if (view === "memory") {
      setSelectedEventId(null);
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const openRecordAssistant = (seed = "", modeHint: SignalMode | null = null, material: MaterialInboxItem | null = null) => {
    setRecordSeed(seed);
    setRecordModeHint(modeHint);
    setRecordSourceMaterial(material);
    setIsRecordOpen(true);
  };

  const openRecordFromMaterial = (item: MaterialInboxItem) => {
    openRecordAssistant(materialToRecordSeed(item), materialModeHint(item), item);
  };

  const addMaterialInboxItem = (draft: MaterialInboxDraft, openAsRecord = false) => {
    const item: MaterialInboxItem = {
      ...draft,
      id: createId("material"),
      status: draft.status ?? "inbox",
      createdAt: new Date().toISOString(),
      tags: draft.tags.length ? draft.tags : ["待整理"]
    };
    persistContent({
      ...content,
      materialInbox: [item, ...content.materialInbox]
    }, openAsRecord ? "素材已放入待整理篮，并带进记录台。" : "素材已放入待整理篮。");
    if (openAsRecord) {
      openRecordFromMaterial(item);
    }
  };

  const removeMaterialInboxItem = (id: string) => {
    persistContent({
      ...content,
      materialInbox: content.materialInbox.filter((item) => item.id !== id)
    }, "素材已从待整理篮移除。");
  };

  const openEvent = (eventId: string) => {
    leaveAdmin();
    setSelectedEventId(eventId);
    setActiveView("memory");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openMapCity = (city: string) => {
    leaveAdmin();
    setMapFocusCity(city);
    setActiveView("map");
    setToast(`已切到 ${city} 的记忆轨道`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const draftLetterFromEvent = (event: MemoryEvent) => {
    leaveAdmin();
    if (event.visibility === "private") {
      setMailDraftSeed({ body: "", memory: null });
      setToast("已打开写信框。");
    } else {
      const city = getEventCity(event);
      setMailDraftSeed({
        body: `关于「${event.title}」：${event.summary}\n\n我想把 ${event.date} 在${city}的这段记忆，再写成一封给你的信。`,
        memory: { id: event.id, title: event.title }
      });
      setToast("故事已经带进信箱草稿。");
    }
    setActiveView("interaction");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveDailyMood = (draft: Omit<DailyMood, "id" | "date">) => {
    const member = hosted?.member;
    const isOwnMoodToday = (entry: DailyMood) => entry.date === today &&
      (member ? entry.authorId === member.username : entry.author === draft.author);
    const nextMood: DailyMood = {
      ...draft,
      ...(member ? { author: member.displayName, authorId: member.username } : {}),
      id: content.dailyMoods.find(isOwnMoodToday)?.id ?? createId("mood"),
      date: today
    };
    persistContent({
      ...content,
      dailyMoods: [nextMood, ...content.dailyMoods.filter((item) => !isOwnMoodToday(item))]
    }, "今日心情已保存。");
  };

  const addMailboxLetter = (draft: Omit<MailboxLetter, "id" | "date">) => {
    const memory = content.events.find((event) => event.id === draft.eventId && event.visibility !== "private");
    const letter: MailboxLetter = {
      ...draft,
      id: createId("mailbox"),
      date: today,
      eventId: memory?.id,
      replies: [],
      visibility: draft.visibility ?? "letter",
      recipient: draft.recipient || "对方"
    };
    const events = memory
      ? content.events.map((event) => event.id === memory.id
        ? { ...event, linkedMailboxIds: [...event.linkedMailboxIds, letter.id] }
        : event)
      : content.events;
    persistContent({
      ...content,
      events,
      mailbox: [letter, ...content.mailbox]
    }, memory ? "信已放进信箱，并关联到这段回忆。" : "信已放进信箱。");
  };

  const respondToLetter = (id: string, response: MailResponse) => {
    persistContent({
      ...content,
      mailbox: content.mailbox.map((letter) =>
        letter.id === id ? { ...letter, response, respondedAt: today, readAt: letter.readAt ?? today } : letter
      )
    }, "回应已记录。");
  };

  const replyToLetter = (id: string, body: string) => {
    persistContent({
      ...content,
      mailbox: content.mailbox.map((letter) =>
        letter.id === id
          ? {
              ...letter,
              readAt: letter.readAt ?? today,
              replies: [
                ...(letter.replies ?? []),
                {
                  id: createId("reply"),
                  author: "我",
                  body,
                  date: today
                }
              ]
            }
          : letter
      )
    }, "文字回应已保存。");
  };

  const addJournalEntry = (draft: Omit<JournalEntry, "id">) => {
    if (hosted && (draft.isPrivate || draft.visibility === "private")) {
      setToast("个人私密日记请保留在本地。");
      return;
    }
    const entry: JournalEntry = {
      ...draft,
      id: createId("journal"),
      visibility: draft.visibility ?? (draft.isPrivate || draft.category === "mine" || draft.category === "unsaid" ? "private" : "shared")
    };
    persistContent({
      ...content,
      journalEntries: [entry, ...content.journalEntries]
    }, "问答已归档成日记。");
  };

  const markLetterRead = (id: string) => {
    persistContent({
      ...content,
      mailbox: content.mailbox.map((letter) => (letter.id === id ? { ...letter, readAt: today } : letter))
    }, "已标记为读过。");
  };

  const toggleLetterPin = (id: string) => {
    persistContent({
      ...content,
      mailbox: content.mailbox.map((letter) => (letter.id === id ? { ...letter, pinned: !letter.pinned } : letter))
    }, "信箱置顶状态已更新。");
  };

  const updateWishStatus = (id: string, status: WishStatus) => {
    persistContent({
      ...content,
      wishes: content.wishes.map((wish) => (wish.id === id ? { ...wish, status } : wish))
    }, "愿望状态已更新。");
  };

  const completeWishAsEvent = async (id: string) => {
    const wish = content.wishes.find((item) => item.id === id);
    if (!wish) {
      return;
    }

    const evidence = await aiEngine.ritual.wishEvidenceChain(content, wish);
    const evidencePhotoIds = uniqueStrings([
      ...(wish.evidencePhotoIds ?? []),
      ...evidence.items.filter((item) => item.type === "photo" && item.id).map((item) => item.id)
    ]);
    const evidenceJournalIds = uniqueStrings([
      ...(wish.evidenceJournalIds ?? []),
      ...evidence.items.filter((item) => item.type === "journal" && item.id).map((item) => item.id)
    ]);
    const evidenceMailboxIds = uniqueStrings([
      ...(wish.evidenceMailboxIds ?? []),
      ...evidence.items.filter((item) => item.type === "letter" && item.id).map((item) => item.id)
    ]);
    const eventId = wish.eventId ?? createId("event");
    const eventExists = content.events.some((event) => event.id === eventId);
    const event: MemoryEvent = {
      id: eventId,
      kind: "promise",
      title: wish.title,
      date: today,
      summary: `${wish.note || "这个愿望已经被我们一起完成。"}\n\n证据链：${evidence.items.map((item) => item.title).slice(0, 5).join(" / ")}`,
      city: evidence.city === "日常" ? undefined : evidence.city,
      location: evidence.city === "日常" ? "愿望证据链" : evidence.city,
      cover: content.photos.find((photo) => evidencePhotoIds.includes(photo.id))?.url ?? content.photos[0]?.url ?? fallbackImage,
      mood: "happy",
      author: "我们",
      tags: ["愿望", "已完成", wish.category],
      linkedPhotoIds: evidencePhotoIds,
      linkedAlbumIds: [],
      linkedJournalIds: evidenceJournalIds,
      linkedMailboxIds: evidenceMailboxIds,
      linkedWishIds: [wish.id],
      linkedQuestIds: [],
      visibility: "shared",
      collaborators: ["我", "对方"],
      createdAt: today,
      updatedAt: today
    };

    persistContent({
      ...content,
      wishes: content.wishes.map((item) =>
        item.id === id
          ? {
              ...item,
              status: "done",
              eventId,
              completedMemoryId: item.completedMemoryId ?? eventId,
              evidencePhotoIds,
              evidenceJournalIds,
              evidenceMailboxIds
            }
          : item
      ),
      events: eventExists
        ? content.events.map((item) => (item.id === eventId ? { ...item, ...event } : item))
        : [event, ...content.events]
    }, "愿望已转成事件，并串好证据链。");
    setSelectedEventId(eventId);
  };

  const openCapsule = (id: string) => {
    persistContent({
      ...content,
      timeCapsules: content.timeCapsules.map((capsule) => (capsule.id === id ? { ...capsule, opened: true } : capsule))
    }, "时间胶囊已打开。");
  };

  const completeQuest = (id: string) => {
    const eventId = createId("event");
    const quest = content.quests.find((item) => item.id === id);
    const event: MemoryEvent | null = quest
      ? {
          id: eventId,
          kind: "daily",
          title: quest.title,
          date: today,
          summary: quest.proof || quest.body || "这个双人任务已经完成。",
          city: "日常",
          location: "任务",
          cover: content.config.heroImage,
          mood: "happy",
          author: "我们",
          tags: ["任务", "已完成"],
          linkedPhotoIds: quest.evidencePhotoIds ?? [],
          linkedAlbumIds: [],
          linkedJournalIds: quest.evidenceJournalIds ?? [],
          linkedMailboxIds: [],
          linkedWishIds: [],
          linkedQuestIds: [quest.id],
          visibility: "shared",
          collaborators: ["我", "对方"],
          createdAt: today,
          updatedAt: today
        }
      : null;

    persistContent({
      ...content,
      events: event ? [event, ...content.events] : content.events,
      quests: content.quests.map((questItem) =>
        questItem.id === id ? { ...questItem, status: "done", completedAt: today, eventId } : questItem
      )
    }, "任务已完成并进入事件流。");
  };

  const createSignal = (draft: SignalDraft) => {
    const eventId = createId("event");
    const photoId = draft.photoUrl.trim() ? createId("photo") : "";
    const journalId = draft.journalBody.trim() ? createId("journal") : "";
    const mailboxId = draft.letterBody.trim() ? createId("mailbox") : "";
    const wishId = draft.wishTitle.trim() ? createId("wish") : "";
    const tags = draft.tags.split(/[,，、\n]/).map((item) => item.trim()).filter(Boolean);
    const linkedPhotoIds = uniqueStrings([...draft.linkedPhotoIds, photoId]);
    const linkedJournalIds = uniqueStrings([...draft.linkedJournalIds, journalId]);
    const linkedMailboxIds = uniqueStrings([...draft.linkedMailboxIds, mailboxId]);
    const linkedWishIds = uniqueStrings([...draft.linkedWishIds, wishId]);
    const selectedCover = content.photos.find((photo) => draft.linkedPhotoIds.includes(photo.id))?.url;

    const photo: Photo | null = photoId
      ? {
          id: photoId,
          title: draft.photoTitle.trim() || draft.title,
          caption: draft.summary,
          date: draft.date,
          url: draft.photoUrl,
          category: draft.kind === "meal" ? "吃饭" : draft.kind === "trip" ? "旅行" : "普通日子",
          location: draft.city,
          story: draft.summary,
          uploader: draft.author,
          linkedMood: draft.mood,
          eventId,
          archiveTags: tags
        }
      : null;

    const journal: JournalEntry | null = journalId
      ? {
          id: journalId,
          category: "together",
          author: draft.author,
          date: draft.date,
          mood: draft.mood,
          title: draft.title,
          body: draft.journalBody,
          tags,
          linkedPhotoIds,
          linkedAlbumIds: [],
          eventId,
          prompt: "这一天最想留下什么？",
          weather: draft.city,
          isPrivate: false,
          visibility: "shared",
          aiSummary: draft.summary
        }
      : null;

    const letter: MailboxLetter | null = mailboxId
      ? {
          id: mailboxId,
          author: draft.author,
          body: draft.letterBody,
          date: draft.date,
          eventId,
          replies: [],
          visibility: "letter",
          recipient: "对方"
        }
      : null;

    const wish: Wish | null = wishId
      ? {
          id: wishId,
          title: draft.wishTitle,
          category: "life",
          status: "want",
          targetDate: draft.date,
          note: draft.summary,
          eventId,
          evidencePhotoIds: linkedPhotoIds,
          evidenceJournalIds: linkedJournalIds
        }
      : null;

    const event: MemoryEvent = {
      id: eventId,
      kind: draft.kind,
      title: draft.title,
      date: draft.date,
      summary: draft.summary,
      city: draft.city || "日常",
      location: draft.city || "日常",
      cover: photo?.url || selectedCover || content.config.heroImage,
      mood: draft.mood,
      author: draft.author,
      tags,
      linkedPhotoIds,
      linkedAlbumIds: [],
      linkedJournalIds,
      linkedMailboxIds,
      linkedWishIds,
      linkedQuestIds: [],
      pinned: false,
      visibility: "shared",
      collaborators: ["我", "对方"],
      createdAt: today,
      updatedAt: today
    };

    persistContent({
      ...content,
      events: [event, ...content.events],
      photos: photo
        ? [photo, ...content.photos.map((item) => (draft.linkedPhotoIds.includes(item.id) ? { ...item, eventId } : item))]
        : content.photos.map((item) => (draft.linkedPhotoIds.includes(item.id) ? { ...item, eventId } : item)),
      journalEntries: journal
        ? [journal, ...content.journalEntries.map((item) => (draft.linkedJournalIds.includes(item.id) ? { ...item, eventId } : item))]
        : content.journalEntries.map((item) => (draft.linkedJournalIds.includes(item.id) ? { ...item, eventId } : item)),
      mailbox: letter
        ? [letter, ...content.mailbox.map((item) => (draft.linkedMailboxIds.includes(item.id) ? { ...item, eventId } : item))]
        : content.mailbox.map((item) => (draft.linkedMailboxIds.includes(item.id) ? { ...item, eventId } : item)),
      wishes: wish
        ? [wish, ...content.wishes.map((item) => (draft.linkedWishIds.includes(item.id) ? { ...item, eventId } : item))]
        : content.wishes.map((item) => (draft.linkedWishIds.includes(item.id) ? { ...item, eventId } : item)),
      materialInbox: recordSourceMaterial
        ? content.materialInbox.map((item) =>
            item.id === recordSourceMaterial.id ? { ...item, status: "archived", suggestedEventId: eventId } : item
          )
        : content.materialInbox
    }, "记录信号已创建。");
    if (!isAdminView) {
      setSelectedEventId(eventId);
      setActiveView("memory");
    }
  };

  const importPhotoBatch = (draft: PhotoBatchImportDraft) => {
    const albumId = createId("album-import");
    const eventId = createId("event");
    const tags = uniqueStrings(["照片整理", draft.city, ...draft.tags]);
    const importedPhotos: Photo[] = draft.photos.map((photo, index) => ({
      id: createId("photo"),
      title: photo.title || `${draft.title} ${index + 1}`,
      caption: photo.caption || draft.summary,
      date: photo.date || draft.date,
      url: photo.url,
      location: draft.city,
      story: draft.summary,
      uploader: "我们",
      linkedMood: "happy",
      albumId,
      eventId,
      archiveTags: tags
    }));
    const coverPhoto = importedPhotos[0];
    const album: MemoryAlbum = {
      id: albumId,
      title: draft.title,
      date: draft.date,
      city: draft.city || "日常",
      coverUrl: coverPhoto?.url || content.config.heroImage,
      coverPhotoId: coverPhoto?.id,
      photoCount: importedPhotos.length,
      tags,
      summary: draft.summary,
      chapterTitles: ["自动整理", "精选瞬间", "待补故事"],
      eventId,
      pinned: true
    };
    const event: MemoryEvent = {
      id: eventId,
      kind: draft.kind,
      title: draft.title,
      date: draft.date,
      summary: draft.summary,
      city: draft.city || "日常",
      location: draft.city || "日常",
      cover: album.coverUrl,
      mood: "happy",
      author: "我们",
      tags,
      linkedPhotoIds: importedPhotos.map((photo) => photo.id),
      linkedAlbumIds: [albumId],
      linkedJournalIds: [],
      linkedMailboxIds: [],
      linkedWishIds: [],
      linkedQuestIds: [],
      pinned: true,
      visibility: "shared",
      collaborators: ["我", "对方"],
      createdAt: today,
      updatedAt: today
    };

    persistContent({
      ...content,
      events: [event, ...content.events],
      albums: [album, ...content.albums],
      photos: [...importedPhotos, ...content.photos]
    }, `已整理 ${importedPhotos.length} 张照片，生成「${album.title}」。`);
    setSelectedEventId(eventId);
    setActiveView("memory");
    return albumId;
  };

  const confirmMemoryEvent = (eventId: string, role: ConfirmationRole) => {
    const label = role === "mine" ? "我" : "对方";
    persistContent({
      ...content,
      events: content.events.map((event) =>
        event.id === eventId
          ? {
              ...event,
              confirmation: {
                ...(event.confirmation ?? {}),
                [role]: new Date().toISOString()
              },
              updatedAt: today
            }
          : event
      )
    }, `${label}已确认这段回忆。`);
  };

  const updateMemoryEventVisibility = (eventId: string, visibility: Extract<VisibilityScope, "private" | "shared">) => {
    if (hosted && visibility === "private") {
      setToast("云端回忆对两位成员可见。个人私密记录请保留在本地。");
      return;
    }
    persistContent({
      ...content,
      events: content.events.map((event) =>
        event.id === eventId
          ? {
              ...event,
              visibility,
              updatedAt: today
            }
          : event
      )
    }, visibility === "private" ? "这段回忆已设为仅自己可见。" : "这段回忆已设为双方可见。");
  };

  const editMemoryEvent = (id: string, patch: AdminEventPatch) => {
    const title = patch.title.trim();
    if (!title || !content.events.some((event) => event.id === id)) return;
    persistContent({
      ...content,
      events: content.events.map((event) => event.id === id
        ? { ...event, ...patch, title, editedFrom: event.editedFrom ?? { title: event.title, date: event.date }, updatedAt: new Date().toISOString() }
        : event)
    }, "回忆已更新。");
  };

  const saveOccasion = (draft: AdminOccasionDraft, id?: string) => {
    const title = draft.title.trim();
    if (!title || (id && !content.occasions.some((occasion) => occasion.id === id))) return;
    const fields = { ...draft, title, note: draft.note.trim() };
    const occasions = id
      ? content.occasions.map((occasion) => occasion.id === id ? { ...occasion, ...fields } : occasion)
      : [...content.occasions, { id: createId("occasion"), ...fields }];
    persistContent({ ...content, occasions }, id ? "纪念日已更新。" : "纪念日已添加。");
  };

  const removeOccasion = (id: string) => {
    const occasion = content.occasions.find((item) => item.id === id);
    if (!occasion || !canDeleteOccasion(occasion)) return;
    persistContent({ ...content, occasions: content.occasions.filter((item) => item.id !== id) }, "纪念日已删除。");
  };

  const deleteEvent = (eventId: string) => {
    if (!window.confirm("确定删除这个事件吗？关联照片和日记会保留，只会解除事件归属。")) {
      return;
    }
    persistContent({
      ...content,
      events: content.events.filter((event) => event.id !== eventId),
      photos: content.photos.map((photo) => (photo.eventId === eventId ? { ...photo, eventId: undefined } : photo)),
      journalEntries: content.journalEntries.map((entry) => (entry.eventId === eventId ? { ...entry, eventId: undefined } : entry)),
      mailbox: content.mailbox.map((letter) => (letter.eventId === eventId ? { ...letter, eventId: undefined } : letter)),
      wishes: content.wishes.map((wish) => (wish.eventId === eventId ? { ...wish, eventId: undefined } : wish)),
      quests: content.quests.map((quest) => (quest.eventId === eventId ? { ...quest, eventId: undefined } : quest))
    }, "事件已删除，关联内容已保留。");
  };

  const importData = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as Partial<CoupleContent>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid backup");
      if (hosted) {
        if (hostedSaving) {
          setToast("等当前同步完成后再导入备份。");
          return;
        }
        if (parsed.events?.some((event) => event.visibility === "private") ||
            parsed.journalEntries?.some((entry) => entry.isPrivate || entry.visibility === "private")) {
          setToast("这份备份含个人私密记录。请先准备共享副本。");
          return;
        }
        if (parsed.config) parsed.config = { ...parsed.config, password: "", inviteCode: undefined };
      }
      const next = normalizeContent(parsed);
      if (hosted) {
        const validation = validateSharedContent(next);
        if (validation) {
          setToast(validation);
          return;
        }
        const message = `将把 ${next.events.length} 段回忆和 ${next.photos.length} 条照片记录导入共享空间，替换当前共享记录。同步期间请保持页面打开。确认导入？`;
        if (!window.confirm(message)) return;
      }
      persistContent(next, hosted ? "备份已导入共享空间。" : "备份已导入本机。");
    } catch {
      setToast("JSON 格式不正确。");
    }
  };

  const resetData = () => {
    if (hosted) return;
    if (!window.confirm("确定恢复示例内容吗？这会清空当前浏览器里的内容。")) {
      return;
    }
    const next = normalizeContent(seedContent);
    setContent(next);
    setToast("已恢复示例内容。");
    void storeRef.current?.reset().then((status) => {
      setSyncStatus(status);
      void storeRef.current?.save(next).then(setSyncStatus);
    });
  };

  const selectedThemeEvent = selectedEventId ? content.events.find((event) => event.id === selectedEventId) : null;
  const activeThemeCity =
    activeView === "map"
      ? mapFocusCity ?? undefined
      : activeView === "memory" && selectedThemeEvent
        ? getEventCity(selectedThemeEvent)
        : undefined;
  const activeMoodTone = moodMeta[todayMood?.mood ?? "miss"].tone;
  const isOccasionWindow = Boolean(nextOccasion && nextOccasion.daysLeft <= 7);
  const shellClassName = [
    "app-shell",
    "creative-v2",
    "journal-shell",
    `room-${activeView}`,
    `mood-theme-${activeMoodTone}`,
    activeThemeCity ? "has-city-theme" : "",
    isOccasionWindow ? "occasion-skin" : ""
  ].filter(Boolean).join(" ");
  const shellStyle = roomThemeVars({
    view: activeView,
    moodTone: activeMoodTone,
    city: activeThemeCity,
    occasionSoon: isOccasionWindow
  }) as CSSProperties;
  const collaborationPresence = useMemo(
    () => buildCollaborationPresence(
      content,
      activeView,
      import.meta.env.VITE_ENABLE_COLLABORATION_DEMO === "true" && syncStatus.mode !== "local"
    ),
    [activeView, content, syncStatus.mode]
  );

  if (hosted && !hostedLoaded) {
    return (
      <main className="gate journal-gate">
        <section className="gate-panel">
          <h1>正在打开共享空间</h1>
          <p role="status">{syncStatus.mode === "hosted" ? syncStatus.message : "正在读取云端回忆…"}</p>
          {syncStatus.mode === "hosted" && !syncStatus.ok ? (
            <div className="button-row">
              <button type="button" onClick={readHostedVersion}>重新加载</button>
              <button type="button" onClick={lockSpace}>退出登录</button>
            </div>
          ) : null}
        </section>
      </main>
    );
  }

  if (!hosted && !isUnlocked) {
    return (
      <PasswordGate
        config={content.config}
        onUnlock={() => {
          sessionStorage.setItem(sessionKey, "true");
          setIsUnlocked(true);
        }}
      />
    );
  }

  return (
    <div className={isAdminView ? "journal-shell admin-shell" : shellClassName} style={isAdminView ? undefined : shellStyle}>
      {hosted && (hostedSaving || unsavedMessage) ? (
        <aside className="hosted-sync-notice" role="status">
          <span>{hosted.member.displayName} · {hostedSaving ? "正在同步到共享空间…" : unsavedMessage}</span>
          {unsavedMessage ? (
            <div className="button-row">
              <button type="button" onClick={downloadUnsavedVersion}>下载当前改动</button>
              {!syncStatus.sessionExpired ? <button type="button" onClick={() => persistContent(content)}>重试保存</button> : null}
              <button type="button" onClick={() => {
                if (syncStatus.sessionExpired) {
                  if (window.confirm("重新登录前请先下载需要保留的改动。继续吗？")) hosted.onSessionExpired();
                  return;
                }
                if (window.confirm("读取云端版本会放弃这一页尚未同步的改动。继续吗？")) readHostedVersion();
              }}>{syncStatus.sessionExpired ? "重新登录" : "读取云端版本"}</button>
            </div>
          ) : null}
        </aside>
      ) : null}
      {isAdminView ? (
        <Suspense fallback={<main className="admin-loading" role="status">后台正在加载…</main>}>
          <AdminView
          content={content}
          daysTogether={daysTogether}
          nextOccasion={nextOccasion}
          syncStatus={syncStatus}
          onExit={() => navigate("today")}
          onLock={lockSpace}
          onOpenRecord={() => openRecordAssistant()}
          onOpenPhotoRecord={() => openRecordAssistant("", "photo")}
          onOpenArchive={() => navigate("memory")}
          onEventOpen={openEvent}
          onEventSave={editMemoryEvent}
          onEventVisibilityChange={updateMemoryEventVisibility}
          onOccasionSave={saveOccasion}
          onOccasionDelete={removeOccasion}
          canDeleteOccasion={canDeleteOccasion}
          onSettingsSave={(config) => persistContent({ ...content, config }, "站点设置已保存。")}
          onImport={importData}
          onReset={resetData}
          />
        </Suspense>
      ) : <>
      <Header
        activeView={activeView}
        onNavigate={navigate}
        onRecordOpen={() => openRecordAssistant()}
        onSearchOpen={() => setIsSearchOpen(true)}
        onLock={lockSpace}
        onAdminOpen={openAdmin}
      />
      <CollaborationPresenceBar
        items={collaborationPresence}
        onNavigate={navigate}
        onEventOpen={openEvent}
      />
      <main className={`app-main view-${activeView}`}>
        {activeView === "today" ? (
          <TodayView
            content={content}
            daysTogether={daysTogether}
            nextOccasion={nextOccasion}
            todayMood={todayMood}
            onNavigate={navigate}
            onOpenRecord={() => openRecordAssistant()}
            onEventOpen={openEvent}
            onMailboxOpen={() => navigate("interaction")}
            onWriteMemoryLetter={draftLetterFromEvent}
            onSaveMood={saveDailyMood}
          />
        ) : null}
        {activeView === "memory" ? (
          <MemoryArchiveView
            content={content}
            selectedEventId={selectedEventId}
            onCityOpen={openMapCity}
            onEventOpen={openEvent}
            onLetterDraft={draftLetterFromEvent}
            onPhotoBatchImport={importPhotoBatch}
            onEventConfirm={confirmMemoryEvent}
            onEventVisibilityChange={updateMemoryEventVisibility}
          />
        ) : null}
        {activeView === "map" ? <MapView content={content} focusCity={mapFocusCity} onEventOpen={openEvent} /> : null}
        {activeView === "interaction" ? (
          <InteractionView
            content={content}
            draftSeed={mailDraftSeed}
            onMailboxAdd={addMailboxLetter}
            onMailboxRespond={respondToLetter}
            onMailboxReply={replyToLetter}
            onMailboxRead={markLetterRead}
            onMailboxPin={toggleLetterPin}
            onDraftSeedConsumed={() => setMailDraftSeed(undefined)}
            onWishStatusChange={updateWishStatus}
            onWishComplete={completeWishAsEvent}
            onCapsuleOpen={openCapsule}
            onQuestComplete={completeQuest}
            onJournalAdd={addJournalEntry}
          />
        ) : null}
        {activeView === "more" ? (
          <MoreView
            content={content}
            syncStatus={syncStatus}
            onSettingsSave={(config) => persistContent({ ...content, config }, "站点设置已保存。")}
            onImport={importData}
            onReset={resetData}
            onEventDelete={deleteEvent}
            onOpenRecord={() => openRecordAssistant()}
            onInboxAdd={addMaterialInboxItem}
            onInboxRemove={removeMaterialInboxItem}
            onInboxDraft={openRecordFromMaterial}
            onAdminOpen={openAdmin}
          />
        ) : null}
      </main>
      <MobileTabBar activeView={activeView} onNavigate={navigate} />
      {activeView === "map" ? null : (
        <QuickCaptureDock
          key={activeView}
          onStart={(mode) => {
            setQuickCaptureMode(mode);
            setIsQuickCaptureOpen(true);
          }}
          onRecord={(seed, mode) => openRecordAssistant(seed, mode)}
        />
      )}
      </>}
      {toast ? <div className="toast" role="status">{toast}</div> : null}
      {isRecordOpen ? (
        <RecordSignalModal
          content={content}
          initialSeed={recordSeed}
          initialMode={recordModeHint ?? undefined}
          initialMaterial={recordSourceMaterial ?? undefined}
          onClose={() => {
            setIsRecordOpen(false);
            setRecordSeed("");
            setRecordModeHint(null);
            setRecordSourceMaterial(null);
          }}
          onCreate={(draft) => {
            createSignal(draft);
            setIsRecordOpen(false);
            setRecordSeed("");
            setRecordModeHint(null);
            setRecordSourceMaterial(null);
          }}
        />
      ) : null}
      {isQuickCaptureOpen ? (
        <QuickCaptureModal
          initialMode={quickCaptureMode}
          onClose={() => setIsQuickCaptureOpen(false)}
          onCapture={(draft, openAsRecord) => {
            addMaterialInboxItem(draft, openAsRecord);
            setIsQuickCaptureOpen(false);
          }}
        />
      ) : null}
      {isSearchOpen ? (
        <AiCommandPalette
          content={content}
          onClose={() => setIsSearchOpen(false)}
          onNavigate={(view) => {
            navigate(view);
            setIsSearchOpen(false);
          }}
          onEventOpen={(eventId) => {
            openEvent(eventId);
            setIsSearchOpen(false);
          }}
          onCityOpen={(city) => {
            openMapCity(city);
            setIsSearchOpen(false);
          }}
          onLetterDraft={(event) => {
            draftLetterFromEvent(event);
            setIsSearchOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}

function Header({
  activeView,
  onNavigate,
  onRecordOpen,
  onSearchOpen,
  onLock,
  onAdminOpen
}: {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onRecordOpen: () => void;
  onSearchOpen: () => void;
  onLock: () => void;
  onAdminOpen: () => void;
}) {
  const isMobileNav = useMediaQuery(mobileNavMediaQuery);

  return (
    <header className="app-header">
      <button className="brand-button" type="button" aria-label="Love Space 首页" onClick={() => onNavigate("today")}>
        <Heart size={17} aria-hidden="true" />
        <span>Love <i>Space</i></span>
      </button>
      <nav
        className="desktop-nav"
        aria-hidden={isMobileNav}
        aria-label="主导航"
      >
        {navItems.map((item) => {
          const Icon = iconByView[item.view];
          return (
            <button
              className={activeView === item.view ? "is-active" : ""}
              data-view-target={isMobileNav ? undefined : item.view}
              key={item.view}
              type="button"
              tabIndex={isMobileNav ? -1 : undefined}
              aria-current={activeView === item.view ? "page" : undefined}
              onClick={() => onNavigate(item.view)}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}
      </nav>
      <div className="header-actions">
        <button type="button" aria-label="记录" onClick={onRecordOpen}>
          <PenLine size={17} />
          <span>记录</span>
        </button>
        <button type="button" aria-label="搜索入口" onClick={onSearchOpen}>
          <Search size={18} />
        </button>
        {!isMobileNav && <a className="header-admin" href="/admin" aria-label="管理后台" onClick={(event) => {
          if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          onAdminOpen();
        }}><LayoutDashboard size={17} aria-hidden="true" /> 管理</a>}
        <button type="button" aria-label="锁定空间" onClick={onLock}>
          <LockKeyhole size={17} />
        </button>
      </div>
    </header>
  );
}

function CollaborationPresenceBar({
  items,
  onNavigate,
  onEventOpen
}: {
  items: CollaborationPresenceItem[];
  onNavigate: (view: AppView) => void;
  onEventOpen: (eventId: string) => void;
}) {
  if (!items.length) {
    return null;
  }

  const openTarget = (item: CollaborationPresenceItem) => {
    if (item.target.type === "event") {
      onEventOpen(item.target.id);
      return;
    }
    onNavigate(item.target.view);
  };

  return (
    <aside className="collaboration-presence" aria-label="共同编辑状态">
      <span>
        <UsersRound size={16} />
        共同编辑
      </span>
      {items.map((item) => (
        <button type="button" key={item.id} onClick={() => openTarget(item)}>
          <strong>{item.actor}</strong>
          {item.action}
          <em>《{item.targetTitle}》</em>
          <small>{item.meta}</small>
        </button>
      ))}
    </aside>
  );
}

function MobileTabBar({ activeView, onNavigate }: { activeView: AppView; onNavigate: (view: AppView) => void }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const isMobileNav = useMediaQuery(mobileNavMediaQuery);

  useEffect(() => {
    let frame = 0;

    const update = () => {
      setIsScrolled(window.scrollY > 120);
    };

    const onScroll = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <nav
      className={`mobile-tabbar${isScrolled ? " is-scrolled" : ""}`}
      aria-hidden={!isMobileNav}
      aria-label="移动端主导航"
    >
      {navItems.map((item) => {
        const Icon = iconByView[item.view];
        return (
          <button
            className={activeView === item.view ? "is-active" : ""}
            data-view-target={isMobileNav ? item.view : undefined}
            key={item.view}
            type="button"
            tabIndex={isMobileNav ? undefined : -1}
            aria-current={activeView === item.view ? "page" : undefined}
            onClick={() => onNavigate(item.view)}
          >
            <Icon size={19} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function QuickCaptureDock({
  onStart,
  onRecord
}: {
  onStart: (mode: MaterialInboxKind) => void;
  onRecord: (seed: string, mode: SignalMode) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const actions: Array<{
    label: string;
    icon: typeof Plus;
    onClick: () => void;
  }> = [
    {
      label: "写一句",
      icon: MessageSquareText,
      onClick: () => onStart("text")
    },
    {
      label: "拍照",
      icon: Camera,
      onClick: () => onStart("photo")
    },
    {
      label: "聊天截图",
      icon: ImagePlus,
      onClick: () => onStart("screenshot")
    },
    {
      label: "录语音",
      icon: Mic,
      onClick: () => onStart("voice")
    },
    {
      label: "记约会",
      icon: Heart,
      onClick: () => onRecord("今天想记下这次约会：", "story")
    },
    {
      label: "写给未来",
      icon: Mail,
      onClick: () => onRecord("写给未来的我们：", "letter")
    }
  ];

  const runAction = (action: () => void) => {
    action();
    setIsOpen(false);
  };

  return (
    <aside className={isOpen ? "quick-capture-dock is-open" : "quick-capture-dock"} aria-label="统一记录入口">
      <div className="quick-capture-menu" role="menu">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button key={action.label} type="button" role="menuitem" onClick={() => runAction(action.onClick)}>
              <Icon size={17} />
              {action.label}
            </button>
          );
        })}
      </div>
      <button
        className="quick-capture-fab"
        type="button"
        aria-expanded={isOpen}
        aria-label={isOpen ? "收起记录入口" : "打开记录入口"}
        onClick={() => setIsOpen((current) => !current)}
      >
        {isOpen ? <X size={22} /> : <Plus size={24} />}
      </button>
    </aside>
  );
}

function QuickCaptureModal({
  initialMode,
  onClose,
  onCapture
}: {
  initialMode: MaterialInboxKind;
  onClose: () => void;
  onCapture: (draft: MaterialInboxDraft, openAsRecord: boolean) => void;
}) {
  const [kind, setKind] = useState<MaterialInboxKind>(initialMode);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [mimeType, setMimeType] = useState("");
  const [isListening, setIsListening] = useState(false);
  const date = formatDateKey(new Date());
  const screenshotInput = useMemo(
    () => ({ title, body, date, sourceName, tags: kind === "screenshot" ? ["聊天截图"] : [] }),
    [body, date, kind, sourceName, title]
  );
  const screenshotAi = useAiResult(
    () => kind === "screenshot" ? aiEngine.extract.screenshot(screenshotInput) : Promise.resolve(aiFallbacks.extract.screenshot(screenshotInput)),
    aiFallbacks.extract.screenshot(screenshotInput),
    [kind, screenshotInput],
    450
  );
  const voiceAi = useAiResult(
    () => kind === "voice" ? aiEngine.extract.voiceDiary(body, date) : Promise.resolve(aiFallbacks.extract.voiceDiary(body, date)),
    aiFallbacks.extract.voiceDiary(body, date),
    [body, date, kind],
    450
  );

  const onFileChange = (file: File | null) => {
    if (!file) {
      return;
    }
    setSourceName(file.name);
    setMimeType(file.type);
    readFileAsDataUrl(file).then(setFileUrl).catch(() => setFileUrl(""));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const applyNativeImage = (asset: NativeImageAsset | null) => {
    if (!asset) {
      return;
    }
    setSourceName(asset.name);
    setMimeType(asset.mimeType);
    setFileUrl(asset.dataUrl);
    if (!title.trim()) {
      setTitle(asset.name.replace(/\.[^.]+$/, ""));
    }
  };

  const pickNativeImage = async (source: "camera" | "gallery") => {
    try {
      applyNativeImage(source === "camera" ? await takeNativePhoto() : await chooseNativePhoto());
    } catch {
      setBody((current) => current || "没有拿到照片，可以改用系统文件选择器上传。");
    }
  };

  const startVoice = () => {
    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setBody((current) => current || "当前浏览器不支持自动听写，可以先手动输入这段声音日记。");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "zh-CN";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join("");
      setBody((current) => [current, transcript].filter(Boolean).join("\n"));
    };
    recognition.onend = () => setIsListening(false);
    setIsListening(true);
    recognition.start();
  };

  const buildDraft = (): MaterialInboxDraft => {
    const aiTitle = kind === "voice" ? voiceAi.title : kind === "screenshot" ? screenshotAi.title : "";
    const aiTags = kind === "voice" ? voiceAi.keywords : kind === "screenshot" ? screenshotAi.keywords : [];
    return {
      kind,
      title: title.trim() || aiTitle || `${materialKindLabels[kind]}素材`,
      body: body.trim() || (kind === "screenshot" ? screenshotAi.eventSummary : ""),
      date: kind === "screenshot" ? screenshotAi.date : date,
      sourceName: sourceName || undefined,
      fileUrl: fileUrl || undefined,
      mimeType: mimeType || undefined,
      transcript: kind === "voice" ? body.trim() : undefined,
      tags: aiTags.length ? aiTags : [materialKindLabels[kind], "待整理"]
    };
  };

  const submit = (event: FormEvent, openAsRecord: boolean) => {
    event.preventDefault();
    onCapture(buildDraft(), openAsRecord);
  };

  return (
    <Modal title="快速记录" onClose={onClose}>
      <form className="quick-capture-form" onSubmit={(event) => submit(event, false)}>
        <div className="quick-capture-form__body">
          <div className="quick-mode-grid" aria-label="素材类型">
            {(Object.keys(materialKindLabels) as MaterialInboxKind[]).map((item) => {
              const Icon = item === "voice" ? Mic : item === "photo" ? Camera : item === "screenshot" ? ImagePlus : MessageSquareText;
              return (
                <button type="button" className={kind === item ? "is-active" : ""} key={item} onClick={() => setKind(item)}>
                  <Icon size={17} />
                  {materialKindLabels[item]}
                </button>
              );
            })}
          </div>
          <Field label="素材标题" value={title} onChange={setTitle} />
          {kind === "photo" || kind === "screenshot" ? (
            <label className="quick-file-drop">
              <ImagePlus size={18} />
              <span>{sourceName || (kind === "screenshot" ? "上传聊天截图" : "上传照片")}</span>
              <input type="file" accept="image/*" onChange={(event) => onFileChange(event.target.files?.[0] ?? null)} />
            </label>
          ) : null}
          {isNativeApp() && (kind === "photo" || kind === "screenshot") ? (
            <div className="native-photo-actions" aria-label="手机照片入口">
              <button type="button" onClick={() => pickNativeImage("camera")}>
                <Camera size={16} />
                拍照
              </button>
              <button type="button" onClick={() => pickNativeImage("gallery")}>
                <ImagePlus size={16} />
                相册
              </button>
            </div>
          ) : null}
          {fileUrl ? <img className="quick-file-preview" src={fileUrl} alt="" /> : null}
          {kind === "voice" ? (
            <button className="voice-listen-button" type="button" onClick={startVoice}>
              <Mic size={17} />
              {isListening ? "正在听写..." : "开始声音日记听写"}
            </button>
          ) : null}
          <TextArea
            label={kind === "voice" ? "听写/转写文字" : kind === "screenshot" ? "截图里能看到的关键词或对话" : "一句话内容"}
            value={body}
            onChange={setBody}
          />
          {kind === "screenshot" ? (
            <div className="quick-ai-preview">
              <span>截图线索</span>
              <strong>{screenshotAi.title}</strong>
              <p>{screenshotAi.eventSummary}</p>
              <small>{screenshotAi.date} · {screenshotAi.keywords.join("、")}</small>
            </div>
          ) : null}
          {kind === "voice" ? (
            <div className="quick-ai-preview">
              <span>声音日记草稿</span>
              <strong>{voiceAi.title}</strong>
              <p>{voiceAi.draftSeed}</p>
            </div>
          ) : null}
        </div>
        <div className="quick-capture-actions">
          <button type="submit">
            <Inbox size={17} />
            放入待整理篮
          </button>
          <button type="button" className="is-primary" onClick={(event) => submit(event as unknown as FormEvent, true)}>
            <Sparkles size={17} />
            进入记录台
          </button>
        </div>
      </form>
    </Modal>
  );
}

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

function PasswordGate({ config, onUnlock }: { config: CoupleConfig; onUnlock: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (password === config.password) {
      setError("");
      onUnlock();
      return;
    }
    setError("暗号不对，再想想。");
  };

  return (
    <main className="gate journal-gate">
      <section className="gate-panel">
        <div className="gate-panel__icon">
          <LockKeyhole size={28} />
        </div>
        <span>{config.coupleName}</span>
        <h1>打开我们的小宇宙</h1>
        <p>照片、信和一起走过的地方，都收在这里。</p>
        <form onSubmit={submit}>
          <label>
            <span>约定暗号</span>
            <div className="password-field">
              <KeyRound size={18} />
              <input
                type="password"
                value={password}
                autoComplete="current-password"
                placeholder="输入暗号"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "gate-error" : undefined}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
              />
            </div>
          </label>
          {error ? <strong className="form-error" id="gate-error" role="alert">{error}</strong> : null}
          <button type="submit">
            <Heart size={18} />
            进入空间
          </button>
        </form>
      </section>
    </main>
  );
}

type CommandResult = {
  id: string;
  channel: string;
  title: string;
  body: string;
  meta: string;
  action: string;
  onSelect: () => void;
};

function CommandPalette({
  content,
  onClose,
  onNavigate,
  onEventOpen,
  onCityOpen,
  onLetterDraft
}: {
  content: CoupleContent;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onEventOpen: (eventId: string) => void;
  onCityOpen: (city: string) => void;
  onLetterDraft: (event: MemoryEvent) => void;
}) {
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLElement | null>(null);
  useDialogFocusTrap(panelRef, { onEscape: onClose });
  useBodyScrollLock();
  const cityNames = useMemo(
    () => Array.from(new Set(content.events.map(getEventCity))).filter(Boolean).sort((a, b) => a.localeCompare(b, "zh-CN")),
    [content.events]
  );

  const results = useMemo<CommandResult[]>(() => {
    const eventResults: CommandResult[] = content.events.map((event) => ({
      id: `event-${event.id}`,
      channel: "故事",
      title: event.title,
      body: event.summary,
      meta: `${formatDate(event.date)} · ${getEventCity(event)} · ${eventKindLabels[event.kind]}`,
      action: "打开故事",
      onSelect: () => onEventOpen(event.id)
    }));

    const cityResults: CommandResult[] = cityNames.map((city) => {
      const count = content.events.filter((event) => getEventCity(event) === city).length;
      return {
        id: `city-${city}`,
        channel: "地图",
        title: city,
        body: `${count} 段记忆在这里发生。`,
        meta: "城市轨道",
        action: "打开地图",
        onSelect: () => onCityOpen(city)
      };
    });

    const letterResults: CommandResult[] = content.mailbox.map((letter) => ({
      id: `letter-${letter.id}`,
      channel: "信箱",
      title: `${letter.author} 的信`,
      body: letter.body,
      meta: formatDate(letter.date),
      action: "进入信箱",
      onSelect: () => onNavigate("interaction")
    }));

    const wishResults: CommandResult[] = content.wishes.map((wish) => ({
      id: `wish-${wish.id}`,
      channel: "愿望",
      title: wish.title,
      body: wish.note,
      meta: formatDate(wish.targetDate),
      action: "打开愿望板",
      onSelect: () => onNavigate("interaction")
    }));

    const draftResults: CommandResult[] = content.events.slice(0, 5).map((event) => ({
      id: `draft-${event.id}`,
      channel: "接力",
      title: `把「${event.title}」写成信`,
      body: event.summary,
      meta: "故事 → 信箱",
      action: "带去信箱",
      onSelect: () => onLetterDraft(event)
    }));

    const all = [...eventResults, ...cityResults, ...letterResults, ...wishResults, ...draftResults];
    const keyword = query.trim().toLowerCase();
    if (!keyword) {
      return all.slice(0, 10);
    }
    return all
      .filter((item) => `${item.channel} ${item.title} ${item.body} ${item.meta}`.toLowerCase().includes(keyword))
      .slice(0, 12);
  }, [cityNames, content.events, content.mailbox, content.wishes, onCityOpen, onEventOpen, onLetterDraft, onNavigate, query]);

  return (
    <div className="command-backdrop" role="dialog" aria-modal="true" aria-label="全局搜索">
      <section className="command-panel" ref={panelRef} tabIndex={-1}>
        <header>
          <div>
            <span>Command Palette</span>
            <strong>搜索故事、城市、信件和愿望</strong>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭搜索">
            <X size={18} />
          </button>
        </header>
        <label className="command-search">
          <Search size={18} />
          <input autoFocus value={query} placeholder="输入标题、城市、标签或一句信里的话" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="command-results">
          {results.length ? (
            results.map((item) => (
              <button key={item.id} type="button" onClick={item.onSelect}>
                <span>{item.channel}</span>
                <strong>{item.title}</strong>
                <p>{item.body}</p>
                <small>{item.meta} · {item.action}</small>
              </button>
            ))
          ) : (
            <div className="command-empty">
              <strong>没有找到匹配内容</strong>
              <p>换一个关键词，或者先用“记录”补一段新的记忆。</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function AiCommandPalette({
  content,
  onClose,
  onNavigate,
  onEventOpen,
  onCityOpen,
  onLetterDraft: _onLetterDraft
}: {
  content: CoupleContent;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onEventOpen: (eventId: string) => void;
  onCityOpen: (city: string) => void;
  onLetterDraft: (event: MemoryEvent) => void;
}) {
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLElement | null>(null);
  useDialogFocusTrap(panelRef, { onEscape: onClose });
  useBodyScrollLock();
  const aiSearch = useAiResult(
    () => aiEngine.search(query, content),
    aiFallbacks.search(query, content),
    [content, query],
    450
  );
  const results = aiSearch.results;

  const selectAiTarget = (item: AiSearchItem) => {
    if (item.target.type === "event") {
      onEventOpen(item.target.id);
      return;
    }
    if (item.target.type === "city") {
      onCityOpen(item.target.city);
      return;
    }
    if (item.target.type === "letter" || item.target.type === "wish") {
      onNavigate("interaction");
      return;
    }
    if (item.target.type === "journal" || item.target.type === "photo") {
      if (item.target.eventId) {
        onEventOpen(item.target.eventId);
      } else {
        onNavigate("memory");
      }
      return;
    }
    if (item.target.type === "occasion") {
      onNavigate("more");
      return;
    }
    onNavigate(item.target.view);
  };

  return (
    <div className="command-backdrop" role="dialog" aria-modal="true" aria-label="全站回忆搜索">
      <section className="command-panel command-panel--ai" ref={panelRef} tabIndex={-1}>
        <header>
          <div>
            <strong>找一段回忆</strong>
            <span>Ctrl K</span>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭搜索">
            <X size={18} />
          </button>
        </header>
        <label className="command-search">
          <Search size={18} />
          <input
            autoFocus
            aria-label="搜索回忆"
            value={query}
            placeholder="问一句：最近一次我们互相想念是什么时候？"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="command-ai-answer">
          <span className={`ai-certainty ai-certainty--${aiSearch.certainty}`}>
            {aiSearch.certainty === "strong" ? "高相关" : aiSearch.certainty === "likely" ? "相关" : "可能相关"}
          </span>
          <p>{aiSearch.answer}</p>
        </div>
        <div className="command-chip-row" aria-label="搜索示例">
          {aiSearch.chips.map((chip) => (
            <button key={chip} type="button" onClick={() => setQuery(chip)}>
              {chip}
            </button>
          ))}
        </div>
        <div className="command-results command-results--ai">
          {results.length ? (
            results.map((item) => (
              <button key={item.id} type="button" onClick={() => selectAiTarget(item)}>
                <span>{item.channel} · {item.certainty === "possible" ? "可能相关" : item.certainty === "likely" ? "相关" : "高相关"}</span>
                <strong>{item.title}</strong>
                <p>{item.body}</p>
                <small>{item.meta} · {item.action} · {item.reason}</small>
              </button>
            ))
          ) : (
            <div className="command-empty">
              <strong>没有找到明确内容</strong>
              <p>可以换一个城市、心情、年份或事件类型。这里只给可能相关的线索，不会假装确定。</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

type SignalDraft = {
  title: string;
  date: string;
  kind: MemoryEventKind;
  city: string;
  summary: string;
  tags: string;
  author: string;
  mood: MoodKey;
  photoUrl: string;
  photoTitle: string;
  journalBody: string;
  letterBody: string;
  wishTitle: string;
  linkedPhotoIds: string[];
  linkedJournalIds: string[];
  linkedMailboxIds: string[];
  linkedWishIds: string[];
  completionTips: string[];
};

const emptySignalDraft = (): SignalDraft => ({
  title: "",
  date: formatDateKey(new Date()),
  kind: "daily",
  city: "日常",
  summary: "",
  tags: "日常",
  author: "我们",
  mood: "happy",
  photoUrl: "",
  photoTitle: "",
  journalBody: "",
  letterBody: "",
  wishTitle: "",
  linkedPhotoIds: [],
  linkedJournalIds: [],
  linkedMailboxIds: [],
  linkedWishIds: [],
  completionTips: []
});

type SignalMode = "story" | "letter" | "wish" | "photo";
type SignalLinkKey = "linkedPhotoIds" | "linkedJournalIds" | "linkedMailboxIds" | "linkedWishIds";

type SignalLinkSuggestions = {
  photos: AiLinkSuggestion[];
  journals: AiLinkSuggestion[];
  letters: AiLinkSuggestion[];
  wishes: AiLinkSuggestion[];
};

const emptySignalLinks = (): SignalLinkSuggestions => ({
  photos: [],
  journals: [],
  letters: [],
  wishes: []
});

const recordSteps = ["记录类型", "填写内容", "关联素材", "确认保存"];

const signalModeMeta: Record<
  SignalMode,
  {
    title: string;
    subtitle: string;
    kind: MemoryEventKind;
    mood: MoodKey;
    tags: string;
    summary: string;
  }
> = {
  story: {
    title: "故事",
    subtitle: "把今晚发生的事保存成一段完整记忆。",
    kind: "daily",
    mood: "happy",
    tags: "日常,故事",
    summary: "今晚有一件想留给以后的事。"
  },
  letter: {
    title: "信",
    subtitle: "先写给对方，再自动连到信箱。",
    kind: "comfort",
    mood: "miss",
    tags: "信箱,想念",
    summary: "这句话适合被放进信箱，等对方打开。"
  },
  wish: {
    title: "愿望",
    subtitle: "把一个想一起完成的小念头立起来。",
    kind: "promise",
    mood: "expecting",
    tags: "愿望,约定",
    summary: "我们又多了一个想一起完成的约定。"
  },
  photo: {
    title: "照片",
    subtitle: "从一张图开始，补上时间、地点和注释。",
    kind: "date",
    mood: "happy",
    tags: "照片,瞬间",
    summary: "这张照片背后，有一段值得留下的瞬间。"
  }
};

function RecordSignalModal({
  content,
  onClose,
  onCreate,
  initialSeed = "",
  initialMode,
  initialMaterial
}: {
  content: CoupleContent;
  onClose: () => void;
  onCreate: (draft: SignalDraft) => void;
  initialSeed?: string;
  initialMode?: SignalMode;
  initialMaterial?: MaterialInboxItem;
}) {
  const [draft, setDraft] = useState<SignalDraft>(() => {
    const next = emptySignalDraft();
    if (!initialMaterial) {
      return next;
    }
    return {
      ...next,
      title: initialMaterial.title,
      date: initialMaterial.date,
      summary: initialMaterial.body || initialMaterial.transcript || next.summary,
      tags: initialMaterial.tags.join(","),
      photoUrl: initialMaterial.kind === "photo" || initialMaterial.kind === "screenshot" ? initialMaterial.fileUrl ?? "" : "",
      photoTitle: initialMaterial.kind === "photo" || initialMaterial.kind === "screenshot" ? initialMaterial.title : "",
      journalBody: initialMaterial.kind === "voice" ? initialMaterial.transcript ?? initialMaterial.body : next.journalBody
    };
  });
  const [mode, setMode] = useState<SignalMode>(() => initialMode ?? (initialMaterial ? materialModeHint(initialMaterial) : "story"));
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [aiSeed, setAiSeed] = useState(initialSeed);
  const [aiStatus, setAiStatus] = useState("");
  const [aiLinks, setAiLinks] = useState<SignalLinkSuggestions>(emptySignalLinks);
  const [isAiDrafting, setIsAiDrafting] = useState(false);
  const selectedLinkCount =
    draft.linkedPhotoIds.length + draft.linkedJournalIds.length + draft.linkedMailboxIds.length + draft.linkedWishIds.length;
  const hasAiLinks = Boolean(aiLinks.photos.length || aiLinks.journals.length || aiLinks.letters.length || aiLinks.wishes.length);

  const chooseMode = (nextMode: SignalMode) => {
    const meta = signalModeMeta[nextMode];
    setMode(nextMode);
    setError("");
    setDraft((current) => ({
      ...current,
      kind: meta.kind,
      mood: meta.mood,
      tags: current.tags.trim() ? current.tags : meta.tags,
      summary: current.summary.trim() ? current.summary : meta.summary,
      letterBody: nextMode === "letter" && !current.letterBody.trim() ? meta.summary : current.letterBody,
      wishTitle: nextMode === "wish" && !current.wishTitle.trim() ? "一起完成一个新的约定" : current.wishTitle,
      photoTitle: nextMode === "photo" && !current.photoTitle.trim() ? "今晚的瞬间" : current.photoTitle
    }));
  };

  const applyAiDraft = async () => {
    const seed = aiSeed.trim() || [draft.title, draft.summary, draft.journalBody, draft.letterBody].filter(Boolean).join("。");
    if (!seed.trim()) {
      setError("先写一句想记录的片段，我再帮你整理。");
      return;
    }
    setIsAiDrafting(true);
    setError("");
    setAiStatus("正在整理成可编辑草稿...");
    try {
      const aiDraft = await aiEngine.write.recordDraft(seed, content);
      const nextLinks = {
        photos: aiDraft.relatedPhotos,
        journals: aiDraft.relatedJournals,
        letters: aiDraft.relatedLetters,
        wishes: aiDraft.relatedWishes
      };
      setAiLinks(nextLinks);
      setDraft((current) => ({
        ...current,
        title: aiDraft.title || current.title,
        date: aiDraft.date || current.date,
        kind: aiDraft.kind,
        city: aiDraft.city,
        summary: aiDraft.summary,
        tags: aiDraft.tags,
        author: current.author || aiDraft.author,
        mood: aiDraft.mood,
        photoTitle: current.photoTitle || aiDraft.photoTitle,
        journalBody: current.journalBody || aiDraft.journalBody,
        letterBody: current.letterBody || aiDraft.letterBody,
        wishTitle: current.wishTitle || aiDraft.wishTitle,
        linkedPhotoIds: aiDraft.relatedPhotos.map((item) => item.id),
        linkedJournalIds: aiDraft.relatedJournals.map((item) => item.id),
        linkedMailboxIds: aiDraft.relatedLetters.map((item) => item.id),
        linkedWishIds: aiDraft.relatedWishes.map((item) => item.id),
        completionTips: aiDraft.completionTips
      }));
      setMode(aiDraft.kind === "promise" ? "wish" : aiDraft.letterBody ? "letter" : aiDraft.photoTitle ? "photo" : "story");
      setStep(1);
      setAiStatus("已生成草稿，保存前你可以继续改。");
    } finally {
      setIsAiDrafting(false);
    }
  };

  const goNext = () => {
    if (step === 1 && (!draft.title.trim() || !draft.summary.trim())) {
      setError("先给它一个标题和一句话摘要，再继续。");
      return;
    }
    setError("");
    setStep((current) => Math.min(recordSteps.length - 1, current + 1));
  };

  const saveDraft = () => {
    if (!draft.title.trim() || !draft.summary.trim()) {
      setError("标题和一句话摘要不能为空。");
      return;
    }
    onCreate(draft);
  };

  const toggleLink = (key: SignalLinkKey, id: string) => {
    setDraft((current) => {
      const selected = current[key];
      return {
        ...current,
        [key]: selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id]
      };
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (step < recordSteps.length - 1) {
      goNext();
      return;
    }
    saveDraft();
  };

  return (
    <Modal title="写一条记录" onClose={onClose}>
      <form className="record-form" onSubmit={submit}>
        <div className="record-form__body">
          <div className="record-steps" aria-label="记录步骤">
            {recordSteps.map((item, index) => (
              <button
                key={item}
                type="button"
                className={index === step ? "is-active" : index < step ? "is-done" : ""}
                onClick={() => setStep(index)}
              >
                <span>{index + 1}</span>
                {item}
              </button>
            ))}
          </div>

          {step === 0 ? (
            <>
              <section className="ai-record-dock">
              <div className="ai-record-dock__copy">
                <Sparkles size={18} />
                <div>
                  <span>记录台</span>
                  <strong>写一句碎片，先整理成事件草稿。</strong>
                </div>
              </div>
              <textarea
                aria-label="Record seed"
                value={aiSeed}
                placeholder="例如：今晚一起吃火锅，聊了很多没说完的话，下次还想去看晚霞。"
                onChange={(event) => setAiSeed(event.target.value)}
              />
              <button type="button" onClick={applyAiDraft} disabled={isAiDrafting}>
                <Sparkles size={17} />
                {isAiDrafting ? "整理中" : "生成可编辑草稿"}
              </button>
              {aiStatus ? <small>{aiStatus}</small> : null}
            </section>
            <section className="record-choice-grid" aria-label="选择记录类型">
              {(Object.keys(signalModeMeta) as SignalMode[]).map((item) => {
                const meta = signalModeMeta[item];
                return (
                  <button
                    key={item}
                    type="button"
                    className={mode === item ? "signal-card is-active" : "signal-card"}
                    onClick={() => chooseMode(item)}
                  >
                    <span>{meta.title}</span>
                    <strong>{meta.subtitle}</strong>
                    <small>{eventKindLabels[meta.kind]} · {moodMeta[meta.mood].label}</small>
                  </button>
                );
              })}
            </section>
          </>
        ) : null}

        {step === 1 ? (
          <section className="record-step-panel">
            <div className="record-step-copy">
              <span>{signalModeMeta[mode].title} Signal</span>
              <strong>先把核心写清楚，后面可以再补照片、信件和愿望。</strong>
            </div>
            <div className="form-grid">
              <Field label="事件标题" value={draft.title} onChange={(value) => setDraft({ ...draft, title: value })} />
              <Field label="日期" type="date" value={draft.date} onChange={(value) => setDraft({ ...draft, date: value })} />
              <SelectField
                label="事件类型"
                value={draft.kind}
                options={(Object.keys(eventKindLabels) as MemoryEventKind[]).map((kind) => [kind, eventKindLabels[kind]])}
                onChange={(value) => setDraft({ ...draft, kind: value as MemoryEventKind })}
              />
              <SelectField
                label="心情"
                value={draft.mood}
                options={(Object.keys(moodMeta) as MoodKey[]).map((mood) => [mood, moodMeta[mood].label])}
                onChange={(value) => setDraft({ ...draft, mood: value as MoodKey })}
              />
              <Field label="城市/地点" value={draft.city} onChange={(value) => setDraft({ ...draft, city: value })} />
              <Field label="作者" value={draft.author} onChange={(value) => setDraft({ ...draft, author: value })} />
            </div>
            <TextArea
              label="一句话摘要"
              value={draft.summary}
              placeholder="用一句话写下这段记忆最想被记住的地方"
              onChange={(value) => setDraft({ ...draft, summary: value })}
            />
          </section>
        ) : null}

        {step === 2 ? (
          <section className="record-step-panel">
            <div className="record-step-copy">
              <span>Connect</span>
              <strong>选择它要流向哪里：照片、日记、信箱或愿望都可以一起生成。</strong>
            </div>
            <Field label="标签" value={draft.tags} onChange={(value) => setDraft({ ...draft, tags: value })} />
            <div className="form-grid">
              <Field label="照片标题（可选）" value={draft.photoTitle} onChange={(value) => setDraft({ ...draft, photoTitle: value })} />
              {isHostedSpace ? (
                <label className="quick-file-drop">
                  <ImagePlus size={18} />
                  <span>{draft.photoUrl ? "已添加照片，点击可更换" : "添加照片（可选）"}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void readFileAsDataUrl(file).then((photoUrl) => {
                      setDraft((current) => ({ ...current, photoUrl }));
                    }).catch(() => setDraft((current) => ({ ...current, photoUrl: "" })));
                  }} />
                </label>
              ) : <Field label="照片 URL（可选）" value={draft.photoUrl} onChange={(value) => setDraft({ ...draft, photoUrl: value })} />}
            </div>
            <TextArea label="同步写一篇日记（可选）" value={draft.journalBody} onChange={(value) => setDraft({ ...draft, journalBody: value })} />
            <TextArea label="同步放进信箱（可选）" value={draft.letterBody} onChange={(value) => setDraft({ ...draft, letterBody: value })} />
            <Field label="同步生成愿望（可选）" value={draft.wishTitle} onChange={(value) => setDraft({ ...draft, wishTitle: value })} />
            {hasAiLinks ? (
              <section className="record-link-shelf" aria-label="推荐关联">
                <div className="record-step-copy">
                  <span>推荐关联</span>
                  <strong>这些只是建议，勾选后才会在保存时连到这条事件。</strong>
                </div>
                <div className="record-link-grid">
                  <LinkSuggestionGroup
                    title="照片"
                    items={aiLinks.photos}
                    selectedIds={draft.linkedPhotoIds}
                    onToggle={(id) => toggleLink("linkedPhotoIds", id)}
                  />
                  <LinkSuggestionGroup
                    title="日记"
                    items={aiLinks.journals}
                    selectedIds={draft.linkedJournalIds}
                    onToggle={(id) => toggleLink("linkedJournalIds", id)}
                  />
                  <LinkSuggestionGroup
                    title="信箱"
                    items={aiLinks.letters}
                    selectedIds={draft.linkedMailboxIds}
                    onToggle={(id) => toggleLink("linkedMailboxIds", id)}
                  />
                  <LinkSuggestionGroup
                    title="愿望"
                    items={aiLinks.wishes}
                    selectedIds={draft.linkedWishIds}
                    onToggle={(id) => toggleLink("linkedWishIds", id)}
                  />
                </div>
              </section>
            ) : null}
            {draft.completionTips.length ? (
              <div className="completion-tip-list" aria-label="补全建议">
                {draft.completionTips.map((tip) => (
                  <span key={tip}>{tip}</span>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {step === 3 ? (
          <section className="record-preview">
            <div className="record-preview__orb">
              <Heart size={18} />
            </div>
            <div>
              <span>{formatDate(draft.date)} · {eventKindLabels[draft.kind]} · {draft.city || "日常"}</span>
              <strong>{draft.title || "还没有标题"}</strong>
              <p>{draft.summary || signalModeMeta[mode].summary}</p>
              <div>
                {(draft.tags.split(/[,，、\n]/).map((item) => item.trim()).filter(Boolean).slice(0, 4)).map((tag) => (
                  <small key={tag}>{tag}</small>
                ))}
              </div>
              {selectedLinkCount ? (
                <div className="record-preview__links">
                  <span>将关联 {selectedLinkCount} 个现有素材</span>
                  <small>照片 {draft.linkedPhotoIds.length}</small>
                  <small>日记 {draft.linkedJournalIds.length}</small>
                  <small>信件 {draft.linkedMailboxIds.length}</small>
                  <small>愿望 {draft.linkedWishIds.length}</small>
                </div>
              ) : null}
              {draft.completionTips.length ? (
                <div className="record-preview__tips">
                  {draft.completionTips.slice(0, 2).map((tip) => <span key={tip}>{tip}</span>)}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

          {error ? <strong className="form-error">{error}</strong> : null}
        </div>
        <div className="button-row record-actions">
          <button type="button" onClick={step === 0 ? onClose : () => setStep((current) => Math.max(0, current - 1))}>
            {step === 0 ? (
              "取消"
            ) : (
              <>
                <ArrowLeft size={16} />
                返回
              </>
            )}
          </button>
          {step < recordSteps.length - 1 ? (
            <button type="button" onClick={goNext}>
              继续
              <ArrowRight size={16} />
            </button>
          ) : (
            <button type="button" onClick={saveDraft}>
              <PenLine size={17} />
              保存事件
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

function LinkSuggestionGroup({
  title,
  items,
  selectedIds,
  onToggle
}: {
  title: string;
  items: AiLinkSuggestion[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  if (!items.length) {
    return null;
  }

  return (
    <div className="record-link-group">
      <strong>{title}</strong>
      {items.map((item) => {
        const selected = selectedIds.includes(item.id);
        return (
          <button
            key={item.id}
            type="button"
            className={selected ? "record-link-card is-selected" : "record-link-card"}
            onClick={() => onToggle(item.id)}
          >
            <span>{selected ? "已勾选" : "建议"}</span>
            <strong>{item.title}</strong>
            <small>{item.meta}</small>
            <p>{item.reason}</p>
          </button>
        );
      })}
    </div>
  );
}

export default App;
