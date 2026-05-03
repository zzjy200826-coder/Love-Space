import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  BookHeart,
  Heart,
  Home,
  KeyRound,
  LockKeyhole,
  LogOut,
  MapPinned,
  MessageCircle,
  PenLine,
  Plus,
  Search,
  Sparkles
} from "lucide-react";
import { createId, fallbackImage, seedContent } from "./content";
import type {
  CoupleConfig,
  CoupleContent,
  DailyMood,
  MailResponse,
  MailboxLetter,
  MemoryEvent,
  MemoryEventKind,
  MoodKey,
  Photo,
  JournalEntry,
  Wish,
  WishStatus
} from "./content";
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
  formatDateKey,
  moodMeta,
  navItems,
  type AppView
} from "./domain";
import { Field, Modal, SelectField, TextArea } from "./components/Primitives";
import { TodayView } from "./views/TodayView";
import { MemoryArchiveView } from "./views/MemoryArchiveView";
import { MapView } from "./views/MapView";
import { InteractionView } from "./views/InteractionView";
import { MoreView } from "./views/MoreView";

const sessionKey = "love-space-unlocked-v4";

const iconByView: Record<AppView, typeof Home> = {
  today: Home,
  memory: BookHeart,
  map: MapPinned,
  interaction: MessageCircle,
  more: Sparkles
};

const initialSyncStatus: ContentStoreStatus = {
  mode: "local",
  ok: true,
  message: "正在使用本地内容库。",
  updatedAt: new Date().toISOString()
};

function App() {
  const storeRef = useRef<ContentStore | null>(null);
  if (!storeRef.current) {
    storeRef.current = createContentStore();
  }

  const [content, setContent] = useState<CoupleContent>(() => loadContent());
  const [syncStatus, setSyncStatus] = useState<ContentStoreStatus>(initialSyncStatus);
  const [isUnlocked, setIsUnlocked] = useState(() => sessionStorage.getItem(sessionKey) === "true");
  const [activeView, setActiveView] = useState<AppView>("today");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    let isMounted = true;
    void storeRef.current?.load().then((result) => {
      if (!isMounted) {
        return;
      }
      setContent(result.content);
      setSyncStatus(result.status);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const persistContent = (next: CoupleContent, message = "已保存。") => {
    const normalized = normalizeContent(next);
    setContent(normalized);
    setToast(message);
    void storeRef.current?.save(normalized).then(setSyncStatus);
  };

  const daysTogether = useMemo(() => daysBetween(content.config.startDate), [content.config.startDate]);
  const nextOccasion = useMemo(() => findNextOccasion(content.occasions), [content.occasions]);
  const today = formatDateKey(new Date());
  const todayMood = useMemo(
    () => content.dailyMoods.find((item) => item.date === today) ?? null,
    [content.dailyMoods, today]
  );
  const latestEvents = useMemo(() => content.events.slice(0, 6), [content.events]);

  const navigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEvent = (eventId: string) => {
    setSelectedEventId(eventId);
    setActiveView("memory");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveDailyMood = (draft: Omit<DailyMood, "id" | "date">) => {
    const nextMood: DailyMood = {
      ...draft,
      id: content.dailyMoods.find((item) => item.date === today && item.author === draft.author)?.id ?? createId("mood"),
      date: today
    };
    persistContent({
      ...content,
      dailyMoods: [nextMood, ...content.dailyMoods.filter((item) => !(item.date === today && item.author === draft.author))]
    }, "今日心情已保存。");
  };

  const addMailboxLetter = (draft: Omit<MailboxLetter, "id" | "date">) => {
    const letter: MailboxLetter = {
      ...draft,
      id: createId("mailbox"),
      date: today,
      replies: []
    };
    persistContent({ ...content, mailbox: [letter, ...content.mailbox] }, "信已放进信箱。");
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

  const completeWishAsEvent = (id: string) => {
    const wish = content.wishes.find((item) => item.id === id);
    if (!wish) {
      return;
    }

    const eventId = wish.eventId ?? createId("event");
    const eventExists = content.events.some((event) => event.id === eventId);
    const event: MemoryEvent = {
      id: eventId,
      kind: "promise",
      title: wish.title,
      date: today,
      summary: wish.note || "这个愿望已经被我们一起完成。",
      city: undefined,
      location: undefined,
      cover: content.photos[0]?.url ?? fallbackImage,
      mood: "happy",
      author: "我们",
      tags: ["愿望", "已完成", wish.category],
      linkedPhotoIds: wish.evidencePhotoIds ?? [],
      linkedAlbumIds: [],
      linkedJournalIds: wish.evidenceJournalIds ?? [],
      linkedMailboxIds: [],
      linkedWishIds: [wish.id],
      linkedQuestIds: [],
      createdAt: today,
      updatedAt: today
    };

    persistContent({
      ...content,
      wishes: content.wishes.map((item) =>
        item.id === id ? { ...item, status: "done", eventId, completedMemoryId: item.completedMemoryId ?? eventId } : item
      ),
      events: eventExists
        ? content.events.map((item) => (item.id === eventId ? { ...item, ...event } : item))
        : [event, ...content.events]
    }, "愿望已转成事件。");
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
          linkedPhotoIds: photoId ? [photoId] : [],
          linkedAlbumIds: [],
          eventId,
          prompt: "这一天最想留下什么？",
          weather: draft.city,
          isPrivate: false,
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
          replies: []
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
          evidencePhotoIds: photoId ? [photoId] : [],
          evidenceJournalIds: journalId ? [journalId] : []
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
      cover: photo?.url || content.config.heroImage,
      mood: draft.mood,
      author: draft.author,
      tags,
      linkedPhotoIds: photoId ? [photoId] : [],
      linkedAlbumIds: [],
      linkedJournalIds: journalId ? [journalId] : [],
      linkedMailboxIds: mailboxId ? [mailboxId] : [],
      linkedWishIds: wishId ? [wishId] : [],
      linkedQuestIds: [],
      pinned: false,
      createdAt: today,
      updatedAt: today
    };

    persistContent({
      ...content,
      events: [event, ...content.events],
      photos: photo ? [photo, ...content.photos] : content.photos,
      journalEntries: journal ? [journal, ...content.journalEntries] : content.journalEntries,
      mailbox: letter ? [letter, ...content.mailbox] : content.mailbox,
      wishes: wish ? [wish, ...content.wishes] : content.wishes
    }, "记录信号已创建。");
    setSelectedEventId(eventId);
    setActiveView("memory");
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
      const next = normalizeContent(JSON.parse(raw) as Partial<CoupleContent>);
      persistContent(next, "导入成功，已按 v7 结构补齐。");
    } catch {
      setToast("JSON 格式不正确。");
    }
  };

  const resetData = () => {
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

  if (!isUnlocked) {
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
    <div className="app-shell">
      <Header
        activeView={activeView}
        onNavigate={navigate}
        onRecordOpen={() => setIsRecordOpen(true)}
        onLock={() => {
          sessionStorage.removeItem(sessionKey);
          setIsUnlocked(false);
        }}
      />
      <main className="app-main">
        {activeView === "today" ? (
          <TodayView
            content={content}
            daysTogether={daysTogether}
            nextOccasion={nextOccasion}
            todayMood={todayMood}
            latestEvents={latestEvents}
            onNavigate={navigate}
            onOpenRecord={() => setIsRecordOpen(true)}
            onMoodSave={saveDailyMood}
            onMailboxAdd={addMailboxLetter}
            onEventOpen={openEvent}
          />
        ) : null}
        {activeView === "memory" ? (
          <MemoryArchiveView content={content} selectedEventId={selectedEventId} onEventOpen={openEvent} />
        ) : null}
        {activeView === "map" ? <MapView content={content} onEventOpen={openEvent} /> : null}
        {activeView === "interaction" ? (
          <InteractionView
            content={content}
            onMailboxAdd={addMailboxLetter}
            onMailboxRespond={respondToLetter}
            onMailboxReply={replyToLetter}
            onMailboxRead={markLetterRead}
            onMailboxPin={toggleLetterPin}
            onWishStatusChange={updateWishStatus}
            onWishComplete={completeWishAsEvent}
            onCapsuleOpen={openCapsule}
            onQuestComplete={completeQuest}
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
            onOpenRecord={() => setIsRecordOpen(true)}
          />
        ) : null}
      </main>
      <MobileTabBar activeView={activeView} onNavigate={navigate} />
      {toast ? <div className="toast">{toast}</div> : null}
      {isRecordOpen ? (
        <RecordSignalModal
          onClose={() => setIsRecordOpen(false)}
          onCreate={(draft) => {
            createSignal(draft);
            setIsRecordOpen(false);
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
  onLock
}: {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onRecordOpen: () => void;
  onLock: () => void;
}) {
  return (
    <header className="app-header">
      <button className="brand-button" type="button" onClick={() => onNavigate("today")}>
        <Heart size={18} />
        <span>Love Space</span>
      </button>
      <nav className="desktop-nav" aria-label="主导航">
        {navItems.map((item) => {
          const Icon = iconByView[item.view];
          return (
            <button
              className={activeView === item.view ? "is-active" : ""}
              data-view-target={item.view}
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
            >
              <Icon size={17} />
              {item.label}
            </button>
          );
        })}
      </nav>
      <div className="header-actions">
        <button type="button" onClick={onRecordOpen}>
          <Plus size={18} />
          记录
        </button>
        <button type="button" aria-label="搜索入口" onClick={() => onNavigate("memory")}>
          <Search size={18} />
        </button>
        <button type="button" aria-label="锁定空间" onClick={onLock}>
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}

function MobileTabBar({ activeView, onNavigate }: { activeView: AppView; onNavigate: (view: AppView) => void }) {
  return (
    <nav className="mobile-tabbar" aria-label="移动端主导航">
      {navItems.map((item) => {
        const Icon = iconByView[item.view];
        return (
          <button
            className={activeView === item.view ? "is-active" : ""}
            data-view-target={item.view}
            key={item.view}
            type="button"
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
    <main className="gate">
      <section className="gate-panel">
        <div className="gate-panel__icon">
          <LockKeyhole size={28} />
        </div>
        <span>{config.coupleName}</span>
        <h1>进入我们的私密记忆空间</h1>
        <p>这里保存事件、照片、信件和愿望，只给知道暗号的人打开。</p>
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
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
          </label>
          {error ? <strong className="form-error">{error}</strong> : null}
          <button type="submit">
            <Heart size={18} />
            进入
          </button>
        </form>
      </section>
    </main>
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
  wishTitle: ""
});

function RecordSignalModal({ onClose, onCreate }: { onClose: () => void; onCreate: (draft: SignalDraft) => void }) {
  const [draft, setDraft] = useState<SignalDraft>(emptySignalDraft);
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.summary.trim()) {
      setError("标题和一句话摘要不能为空。");
      return;
    }
    onCreate(draft);
  };

  return (
    <Modal title="记录信号" onClose={onClose}>
      <form className="record-form" onSubmit={submit}>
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
        <TextArea label="一句话摘要" value={draft.summary} onChange={(value) => setDraft({ ...draft, summary: value })} />
        <Field label="标签" value={draft.tags} onChange={(value) => setDraft({ ...draft, tags: value })} />
        <div className="form-grid">
          <Field label="照片标题（可选）" value={draft.photoTitle} onChange={(value) => setDraft({ ...draft, photoTitle: value })} />
          <Field label="照片 URL（可选）" value={draft.photoUrl} onChange={(value) => setDraft({ ...draft, photoUrl: value })} />
        </div>
        <TextArea label="同步写一篇日记（可选）" value={draft.journalBody} onChange={(value) => setDraft({ ...draft, journalBody: value })} />
        <TextArea label="同步放进信箱（可选）" value={draft.letterBody} onChange={(value) => setDraft({ ...draft, letterBody: value })} />
        <Field label="同步生成愿望（可选）" value={draft.wishTitle} onChange={(value) => setDraft({ ...draft, wishTitle: value })} />
        {error ? <strong className="form-error">{error}</strong> : null}
        <div className="button-row">
          <button type="button" onClick={onClose}>取消</button>
          <button type="submit">
            <PenLine size={17} />
            保存事件
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default App;
