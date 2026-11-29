import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Footprints,
  Gift,
  HeartHandshake,
  Image,
  ListChecks,
  Link2,
  LockKeyhole,
  Mail,
  MapPinned,
  MessageCircle,
  NotebookPen,
  PartyPopper,
  Pin,
  Ribbon,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  WandSparkles
} from "lucide-react";
import type { CoupleContent, JournalEntry, MailResponse, MailboxLetter, MemoryEvent, Quest, TimeCapsule, Wish, WishStatus } from "../content";
import {
  mailLengthLabels,
  mailToneLabels
} from "../ai";
import {
  aiEngine,
  aiFallbacks,
  type AiCapsuleRitual,
  type AiQuestionCard,
  type AiSmallRitualTask,
  type AiWishEvidenceChain,
  type MailLength,
  type MailTone,
  type PlanSuggestion
} from "../aiEngine";
import { formatDate, formatDateKey, responseLabels, wishCategoryLabels, wishStatusLabels } from "../domain";
import { useAiResult } from "../hooks/useAiResult";
import { roleClassName } from "../theme";
import { EmptyState, Field, SelectField, Tag, TextArea } from "../components/Primitives";
import "./InteractionView.css";

type InteractionTab = "letters" | "wishes" | "expression" | "capsules" | "tasks";
type MailboxPane = "inbox" | "reader" | "compose";
type MailboxPaneView = { pane: MailboxPane; requestFocus?: boolean };

export type MailboxDraftSeed = {
  body: string;
  memory?: Pick<MemoryEvent, "id" | "title"> | null;
};

const interactionTabs = [
  { id: "letters", label: "信件" },
  { id: "wishes", label: "愿望" },
  { id: "expression", label: "表达" },
  { id: "capsules", label: "时间胶囊" },
  { id: "tasks", label: "小任务" }
] as const;

export function InteractionView({
  content,
  draftSeed,
  onMailboxAdd,
  onMailboxRespond,
  onMailboxReply,
  onMailboxRead,
  onMailboxPin,
  onWishStatusChange,
  onWishComplete,
  onCapsuleOpen,
  onQuestComplete,
  onJournalAdd,
  onDraftSeedConsumed
}: {
  content: CoupleContent;
  draftSeed?: MailboxDraftSeed;
  onMailboxAdd: (draft: Omit<MailboxLetter, "id" | "date">) => void;
  onMailboxRespond: (id: string, response: MailResponse) => void;
  onMailboxReply: (id: string, body: string) => void;
  onMailboxRead: (id: string) => void;
  onMailboxPin: (id: string) => void;
  onWishStatusChange: (id: string, status: WishStatus) => void;
  onWishComplete: (id: string) => void;
  onCapsuleOpen: (id: string) => void;
  onQuestComplete: (id: string) => void;
  onJournalAdd: (draft: Omit<JournalEntry, "id">) => void;
  onDraftSeedConsumed?: () => void;
}) {
  const [activeTab, setActiveTab] = useState<InteractionTab>("letters");
  const [studioDraftSeed, setStudioDraftSeed] = useState<MailboxDraftSeed>();
  const tabButtons = useRef(new Map<InteractionTab, HTMLButtonElement>());
  const consumeDraftSeed = () => {
    setStudioDraftSeed(undefined);
    setActiveTab("letters");
    onDraftSeedConsumed?.();
  };
  const unreadCount = content.mailbox.filter((letter) => !letter.readAt).length;

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const lastIndex = interactionTabs.length - 1;
    const nextIndex = ({
      ArrowLeft: index > 0 ? index - 1 : lastIndex,
      ArrowRight: index < lastIndex ? index + 1 : 0,
      Home: 0,
      End: lastIndex
    } as Record<string, number | undefined>)[event.key];
    if (nextIndex === undefined) return;
    const nextTab = interactionTabs[nextIndex]?.id;
    if (!nextTab) return;

    event.preventDefault();
    setActiveTab(nextTab);
    tabButtons.current.get(nextTab)?.focus();
  }

  return (
    <div className="view-stack interaction-room interaction-page">
      <header className="interaction-page__head">
        <h1>写给彼此</h1>
      </header>

      <div className="interaction-page__tabs" role="tablist" aria-label="互动分类">
        {interactionTabs.map((tab, index) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`interaction-tab-${tab.id}`}
              ref={(node) => {
                if (node) tabButtons.current.set(tab.id, node);
                else tabButtons.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`interaction-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKey(event, index)}
            >
              <span>{tab.label}</span>
              {tab.id === "letters" && unreadCount > 0 ? (
                <span className="interaction-page__unread" aria-label={`${unreadCount} 封未读`}>{unreadCount}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="interaction-tab-panel" id="interaction-panel-letters" role="tabpanel" aria-labelledby="interaction-tab-letters" hidden={activeTab !== "letters"}>
        <MailboxPanel
          mailbox={content.mailbox}
          isActive={activeTab === "letters"}
          onAdd={onMailboxAdd}
          onRespond={onMailboxRespond}
          onReply={onMailboxReply}
          onRead={onMailboxRead}
          onPin={onMailboxPin}
          draftSeed={draftSeed ?? studioDraftSeed}
          onDraftSeedConsumed={consumeDraftSeed}
        />
      </div>

      <div className="interaction-tab-panel interaction-tab-panel--stack" id="interaction-panel-wishes" role="tabpanel" aria-labelledby="interaction-tab-wishes" hidden={activeTab !== "wishes"}>
        {activeTab === "wishes" ? (
          <>
            <WishBoard wishes={content.wishes} onWishStatusChange={onWishStatusChange} onWishComplete={onWishComplete} />
            <WishRitualStudio content={content} onWishComplete={onWishComplete} onJournalAdd={onJournalAdd} />
          </>
        ) : null}
      </div>

      <div className="interaction-tab-panel interaction-tab-panel--stack" id="interaction-panel-expression" role="tabpanel" aria-labelledby="interaction-tab-expression" hidden={activeTab !== "expression"}>
        {activeTab === "expression" ? (
          <>
            <ExpressionStudio
              content={content}
              onUseDraft={(draft) => {
                setStudioDraftSeed({ body: draft });
                setActiveTab("letters");
              }}
              onJournalAdd={onJournalAdd}
            />
            <ExpressionPlanner content={content} />
          </>
        ) : null}
      </div>

      <div className="interaction-tab-panel" id="interaction-panel-capsules" role="tabpanel" aria-labelledby="interaction-tab-capsules" hidden={activeTab !== "capsules"}>
        {activeTab === "capsules" ? <CapsulePanel content={content} capsules={content.timeCapsules} onCapsuleOpen={onCapsuleOpen} /> : null}
      </div>

      <div className="interaction-tab-panel" id="interaction-panel-tasks" role="tabpanel" aria-labelledby="interaction-tab-tasks" hidden={activeTab !== "tasks"}>
        {activeTab === "tasks" ? <QuestPanel quests={content.quests} onQuestComplete={onQuestComplete} /> : null}
      </div>
    </div>
  );
}

function MailboxPanel({
  mailbox,
  isActive,
  onAdd,
  onRespond,
  onReply,
  onRead,
  onPin,
  draftSeed,
  onDraftSeedConsumed
}: {
  mailbox: MailboxLetter[];
  isActive: boolean;
  onAdd: (draft: Omit<MailboxLetter, "id" | "date">) => void;
  onRespond: (id: string, response: MailResponse) => void;
  onReply: (id: string, body: string) => void;
  onRead: (id: string) => void;
  onPin: (id: string) => void;
  draftSeed?: MailboxDraftSeed;
  onDraftSeedConsumed?: () => void;
}) {
  const [author, setAuthor] = useState("我");
  const [body, setBody] = useState("");
  const [linkedMemory, setLinkedMemory] = useState<MailboxDraftSeed["memory"]>();
  const [paneView, setPaneView] = useState<MailboxPaneView>({ pane: "inbox" });
  const { pane } = paneView;
  const [unreadOnly, setUnreadOnly] = useState(false);
  const letters = useMemo(
    () => [...mailbox].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))),
    [mailbox]
  );
  const visibleLetters = unreadOnly ? letters.filter((letter) => !letter.readAt) : letters;
  const [selectedId, setSelectedId] = useState<string | null>(
    () => (letters.find((letter) => !letter.readAt) ?? letters[0])?.id ?? null
  );
  const selectedLetter = letters.find((letter) => letter.id === selectedId) ?? (unreadOnly ? visibleLetters[0] : mailbox[0]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [composeNote, setComposeNote] = useState("");
  const inboxHeading = useRef<HTMLHeadingElement>(null);
  const readerHeading = useRef<HTMLHeadingElement>(null);
  const composeInput = useRef<HTMLTextAreaElement>(null);
  const usedSeed = useRef<MailboxDraftSeed | undefined>(undefined);
  const lastFocusedView = useRef<MailboxPaneView | null>(null);

  useLayoutEffect(() => {
    if (!isActive || !paneView.requestFocus || lastFocusedView.current === paneView) return;

    const target = {
      compose: composeInput.current,
      inbox: inboxHeading.current,
      reader: readerHeading.current
    }[pane];
    if (!target) return;

    lastFocusedView.current = paneView;
    target.focus();
  }, [isActive, pane, paneView, selectedLetter?.id]);

  useEffect(() => {
    if (!draftSeed || draftSeed === usedSeed.current) return;
    usedSeed.current = draftSeed;

    const seed = draftSeed.body.trim();
    if (seed) {
      setBody((current) => current.trim() ? [current, seed].join("\n\n") : seed);
    }
    if (draftSeed.memory !== undefined) {
      setLinkedMemory(draftSeed.memory);
    }
    setComposeNote(seed ? "内容已带入草稿，可以继续编辑。" : "");
    setPaneView({ pane: "compose", requestFocus: true });
    onDraftSeedConsumed?.();
  }, [draftSeed, onDraftSeedConsumed]);

  const canSend = Boolean(author.trim() && body.trim());
  const showInbox = () => setPaneView({ pane: "inbox", requestFocus: true });

  function changeFilter(nextUnreadOnly: boolean) {
    setUnreadOnly(nextUnreadOnly);
    if (nextUnreadOnly && selectedLetter?.readAt) {
      setSelectedId(letters.find((letter) => !letter.readAt)?.id ?? null);
    }
    setPaneView({ pane: "inbox" });
  }

  return (
    <section className="letter-desk" data-pane={pane} aria-label="信箱">
      <div className="letter-desk__inbox" hidden={pane !== "inbox"}>
        <div className="letter-desk__bar">
          <h2 id="letter-desk-heading" ref={inboxHeading} tabIndex={-1}>往来信件</h2>
          <button type="button" className="letter-desk__primary" onClick={() => setPaneView({ pane: "compose", requestFocus: true })}>
            <NotebookPen size={17} aria-hidden="true" />
            写信
          </button>
        </div>
        <div className="letter-desk__filters" role="group" aria-label="筛选信件">
          <button type="button" aria-pressed={!unreadOnly} onClick={() => changeFilter(false)}>
            全部 <span>{letters.length}</span>
          </button>
          <button type="button" aria-pressed={unreadOnly} onClick={() => changeFilter(true)}>
            未读 <span>{letters.filter((letter) => !letter.readAt).length}</span>
          </button>
        </div>
        {visibleLetters.length ? (
          <ul className="letter-desk__list">
            {visibleLetters.map((letter) => (
              <li key={letter.id}>
                <button
                  type="button"
                  className="letter-desk__row"
                  onClick={() => {
                    setSelectedId(letter.id);
                    setPaneView({ pane: "reader", requestFocus: true });
                  }}
                >
                  <time className="letter-desk__row-date" dateTime={letter.date}>{formatDate(letter.date)}</time>
                  <span className="letter-desk__row-content">
                    <span className="letter-desk__row-meta">
                      <strong>{letter.author}</strong>
                      {letter.pinned ? <span className="letter-desk__row-state">置顶</span> : null}
                      {!letter.readAt ? <span className="letter-desk__row-state">未读</span> : null}
                    </span>
                    <span className="letter-desk__row-preview">{letter.body}</span>
                  </span>
                  <ArrowRight className="letter-desk__row-arrow" size={16} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={unreadOnly ? "没有未读信件" : "信箱还是空的"}>
            {unreadOnly ? "可以切回全部查看往来信件。" : "写封信，留下一句想说的话。"}
          </EmptyState>
        )}
      </div>

      <div className="letter-desk__content" hidden={pane === "inbox"}>
        <section className="letter-desk__composer" aria-labelledby="letter-compose-heading" hidden={pane !== "compose"}>
          <div className="letter-desk__bar">
            <div className="letter-desk__bar-title">
              <NotebookPen size={20} aria-hidden="true" />
              <h2 id="letter-compose-heading">写一封信</h2>
            </div>
            <button type="button" className="letter-desk__secondary" onClick={showInbox}>
              <ArrowLeft size={16} aria-hidden="true" />
              回到信箱
            </button>
          </div>
          <form
            className="letter-desk__form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSend) return;

              onAdd({ author: author.trim(), body: body.trim(), eventId: linkedMemory?.id });
              setBody("");
              setLinkedMemory(undefined);
              setComposeNote("");
              setUnreadOnly(false);
              setSelectedId(null);
              setPaneView({ pane: "reader", requestFocus: true });
            }}
          >
            {linkedMemory ? <p className="letter-desk__association">关联回忆 · {linkedMemory.title}</p> : null}
            <Field label="署名" value={author} onChange={setAuthor} />
            <label className="field">
              <span id="letter-compose-body-label">正文</span>
              <textarea
                ref={composeInput}
                aria-labelledby="letter-compose-body-label"
                value={body}
                placeholder="今天，有什么想对你说……"
                onChange={(event) => setBody(event.target.value)}
                required
              />
            </label>
            {pane === "compose" ? (
              <MailWritingAssist
                defaultLength="medium"
                generate={(tone, length) => aiEngine.write.mailboxLetter(body, tone, length)}
                onApply={(draft) => {
                  setBody(draft);
                  setComposeNote("草稿已填入正文。");
                  composeInput.current?.focus();
                }}
              />
            ) : null}
            <div className="letter-desk__form-actions">
              <span className="letter-desk__count">{body.trim().length} 字</span>
              <button type="submit" className="letter-desk__primary" disabled={!canSend}>
                <Send size={16} aria-hidden="true" />
                寄出
              </button>
            </div>
            <p className="letter-desk__note" role="status">{composeNote}</p>
          </form>
        </section>
        {pane !== "compose" && selectedLetter ? (
          <LetterReader
            key={selectedLetter.id}
            letter={selectedLetter}
            headingRef={readerHeading}
            reply={replyDrafts[selectedLetter.id] ?? ""}
            onBack={showInbox}
            onReplyChange={(reply) => setReplyDrafts((current) => ({ ...current, [selectedLetter.id]: reply }))}
            onRespond={(response) => onRespond(selectedLetter.id, response)}
            onReply={(reply) => {
              onReply(selectedLetter.id, reply);
              setReplyDrafts((current) => ({ ...current, [selectedLetter.id]: "" }));
            }}
            onRead={() => onRead(selectedLetter.id)}
            onPin={() => onPin(selectedLetter.id)}
          />
        ) : null}
        {pane !== "compose" && !selectedLetter ? (
          <div className="letter-desk__placeholder">
            <Mail size={30} aria-hidden="true" />
            <p>读信时，内容会出现在这里。</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function LetterReader({
  letter,
  headingRef,
  reply,
  onBack,
  onReplyChange,
  onRespond,
  onReply,
  onRead,
  onPin
}: {
  letter: MailboxLetter;
  headingRef: Ref<HTMLHeadingElement>;
  reply: string;
  onBack: () => void;
  onReplyChange: (value: string) => void;
  onRespond: (response: MailResponse) => void;
  onReply: (body: string) => void;
  onRead: () => void;
  onPin: () => void;
}) {
  const replyInput = useRef<HTMLTextAreaElement>(null);
  const trimmedReply = reply.trim();
  return (
    <article className="letter-reader">
      <div className="letter-reader__nav">
        <button className="letter-desk__secondary letter-reader__back" type="button" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          返回信箱
        </button>
        <div className="letter-reader__actions">
          {!letter.readAt ? (
            <button type="button" className="letter-desk__secondary" onClick={onRead}>
              <CheckCircle2 size={16} aria-hidden="true" />
              标为已读
            </button>
          ) : null}
          <button type="button" className="letter-desk__secondary" aria-pressed={Boolean(letter.pinned)} onClick={onPin}>
            <Pin size={16} aria-hidden="true" />
            {letter.pinned ? "取消置顶" : "置顶"}
          </button>
        </div>
      </div>
      <section className="letter-reader__paper" aria-labelledby="opened-letter-title">
        <header className="letter-reader__head">
          <h2 id="opened-letter-title" ref={headingRef} tabIndex={-1} aria-label={`${letter.author}的来信`}>来信</h2>
          <time dateTime={letter.date}>{formatDate(letter.date)}</time>
        </header>
        <p className="letter-reader__body">{letter.body}</p>
        <footer className="letter-reader__signature">{letter.author}</footer>
      </section>

      <div className="letter-reader__conversation">
        <div className="letter-reader__responses" role="group" aria-label="快捷回应">
          {(Object.keys(responseLabels) as MailResponse[]).map((response) => (
            <button
              className="letter-desk__secondary"
              aria-pressed={letter.response === response}
              key={response}
              type="button"
              onClick={() => onRespond(response)}
            >
              {responseLabels[response]}
            </button>
          ))}
        </div>
        {letter.response && letter.respondedAt ? (
          <p className="letter-desk__note">已回应「{responseLabels[letter.response]}」 · <time dateTime={letter.respondedAt}>{formatDate(letter.respondedAt)}</time></p>
        ) : null}
        {letter.replies?.length ? (
          <ul className="letter-reader__replies" aria-label="回信记录">
            {letter.replies.map((item) => (
              <li key={item.id}>
                <header><strong>{item.author}</strong><time dateTime={item.date}>{formatDate(item.date)}</time></header>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        ) : null}
        <form
          className="letter-desk__form"
          onSubmit={(event) => {
            event.preventDefault();
            if (trimmedReply) onReply(trimmedReply);
          }}
        >
          <label className="field">
            <span id="letter-reply-body-label">回信</span>
            <textarea
              ref={replyInput}
              aria-labelledby="letter-reply-body-label"
              rows={3}
              value={reply}
              placeholder="留下一句回应……"
              onChange={(event) => onReplyChange(event.target.value)}
              required
            />
          </label>
          <div className="letter-desk__form-actions">
            <button type="submit" className="letter-desk__primary" disabled={!trimmedReply}>
              <MessageCircle size={16} aria-hidden="true" />
              发送回信
            </button>
          </div>
        </form>
        <MailWritingAssist
          defaultLength="short"
          generate={(tone, length) => aiEngine.write.mailboxReply(letter, tone, length)}
          onApply={(draft) => {
            onReplyChange(draft);
            replyInput.current?.focus();
          }}
        />
      </div>
    </article>
  );
}

function MailWritingAssist({
  defaultLength,
  generate,
  onApply
}: {
  defaultLength: MailLength;
  generate: (tone: MailTone, length: MailLength) => Promise<{ body: string; note: string }>;
  onApply: (draft: string) => void;
}) {
  const [tone, setTone] = useState<MailTone>("soft");
  const [length, setLength] = useState<MailLength>(defaultLength);
  const [preview, setPreview] = useState<{ body: string; note: string }>();
  const [error, setError] = useState("");
  const [isWriting, setIsWriting] = useState(false);

  async function generatePreview() {
    setIsWriting(true);
    setError("");
    setPreview(undefined);
    try {
      setPreview(await generate(tone, length));
    } catch {
      setError("暂时无法生成草稿，可以重试或自己写。");
    } finally {
      setIsWriting(false);
    }
  }

  return (
    <details className="letter-desk__assist">
      <summary>
        <Sparkles size={17} aria-hidden="true" />
        AI 共写
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="letter-desk__assist-controls">
        <SelectField label="语气" value={tone} options={Object.entries(mailToneLabels)} onChange={(value) => setTone(value as MailTone)} />
        <SelectField label="篇幅" value={length} options={Object.entries(mailLengthLabels)} onChange={(value) => setLength(value as MailLength)} />
        <button className="letter-desk__secondary" type="button" onClick={() => void generatePreview()} disabled={isWriting}>
          {isWriting ? "生成中…" : "生成草稿"}
        </button>
      </div>
      <p className="letter-desk__note" role="status">{error || (isWriting ? "正在生成草稿。" : preview?.note)}</p>
      {preview ? (
        <div className="letter-desk__preview">
          <p>{preview.body}</p>
          <button className="letter-desk__secondary" type="button" onClick={() => {
            onApply(preview.body);
            setPreview(undefined);
          }}>
            使用草稿
          </button>
        </div>
      ) : null}
    </details>
  );
}

function ExpressionPlanner({ content }: { content: CoupleContent }) {
  const suggestions = useAiResult(
    () => aiEngine.plan.gentle(content),
    aiFallbacks.plan.gentle(content),
    [content],
    450
  );
  return <PlannerPanel suggestions={suggestions} />;
}

function WishRitualStudio({
  content,
  onWishComplete,
  onJournalAdd
}: {
  content: CoupleContent;
  onWishComplete: (id: string) => void;
  onJournalAdd: (draft: Omit<JournalEntry, "id">) => void;
}) {
  const activeWishes = content.wishes.filter((wish) => wish.status !== "done");
  const [selectedWishId, setSelectedWishId] = useState(activeWishes[0]?.id ?? content.wishes[0]?.id ?? "");
  const selectedWish = content.wishes.find((wish) => wish.id === selectedWishId) ?? activeWishes[0] ?? content.wishes[0] ?? null;
  const wishSteps = useAiResult(
    () => aiEngine.ritual.wishSteps(content),
    aiFallbacks.ritual.wishSteps(content),
    [content],
    450
  );
  const giftIdeas = useAiResult(
    () => aiEngine.ritual.giftIdeas(content),
    aiFallbacks.ritual.giftIdeas(content),
    [content],
    450
  );
  const smallTasks = useAiResult(
    () => aiEngine.ritual.smallTasks(content),
    aiFallbacks.ritual.smallTasks(content),
    [content],
    450
  );
  const evidenceChain = useAiResult(
    () => selectedWish ? aiEngine.ritual.wishEvidenceChain(content, selectedWish) : Promise.resolve(null),
    selectedWish ? aiFallbacks.ritual.wishEvidenceChain(content, selectedWish) : null,
    [content, selectedWish],
    450
  );

  const archiveRitual = (task: AiSmallRitualTask) => {
    onJournalAdd({
      category: "together",
      author: "我们",
      date: new Date().toISOString().slice(0, 10),
      mood: "hug",
      title: task.title,
      body: `${task.body}\n\n${task.steps.map((step, index) => `${index + 1}. ${step}`).join("\n")}`,
      tags: task.tags,
      linkedPhotoIds: [],
      linkedAlbumIds: [],
      prompt: "这个小仪式完成以后，最想留下什么？",
      weather: "小仪式",
      isPrivate: false,
      aiSummary: `预计 ${task.estimatedMinutes} 分钟，不设截止时间。`
    });
  };

  return (
    <section className="workspace-panel wish-ritual-studio">
      <header className="section-header"><h2>小礼物和小仪式</h2></header>

      <div className="wish-ritual-layout">
        <article className="gentle-step-board">
          <header>
            <Footprints size={18} />
            <div>
              <span>愿望温柔拆解</span>
              <strong>今天只做一小步</strong>
            </div>
          </header>
          <div className="gentle-step-list">
            {wishSteps.length ? (
              wishSteps.map((step) => (
                <button
                  key={step.wishId}
                  type="button"
                  className={selectedWishId === step.wishId ? "is-active" : ""}
                  onClick={() => setSelectedWishId(step.wishId)}
                >
                  <span>{step.timeBox}</span>
                  <strong>{step.stepTitle}</strong>
                  <p>{step.todayStep}</p>
                  <small>{step.reason}</small>
                </button>
              ))
            ) : (
              <EmptyState title="愿望都很安稳">可以先留白，不需要为了完成而完成。</EmptyState>
            )}
          </div>
        </article>

        <article className="gift-idea-library">
          <header>
            <Gift size={18} />
            <div>
              <span>礼物灵感库</span>
              <strong>轻量惊喜建议</strong>
            </div>
          </header>
          <div className="gift-idea-grid">
            {giftIdeas.map((idea) => (
              <section key={idea.id}>
                <span>{idea.subtitle}</span>
                <strong>{idea.title}</strong>
                <p>{idea.reason}</p>
                <div className="mini-chip-row">
                  {idea.materials.map((item) => <Tag key={item}>{item}</Tag>)}
                </div>
              </section>
            ))}
          </div>
        </article>

        <EvidenceChainCard chain={evidenceChain} onWishComplete={selectedWish?.status !== "done" ? onWishComplete : undefined} />

        <article className="small-ritual-board">
          <header>
            <PartyPopper size={18} />
            <div>
              <span>小仪式任务</span>
              <strong>不催办的双人动作</strong>
            </div>
          </header>
          <div className="small-ritual-grid">
            {smallTasks.map((task) => (
              <section key={task.id}>
                <div>
                  {ritualIcon(task.id)}
                  <span>{task.estimatedMinutes} 分钟</span>
                </div>
                <strong>{task.title}</strong>
                <p>{task.body}</p>
                <ol>
                  {task.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
                <button type="button" onClick={() => archiveRitual(task)}>
                  <NotebookPen size={15} />
                  归档成日记
                </button>
              </section>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
}

function EvidenceChainCard({
  chain,
  onWishComplete
}: {
  chain: AiWishEvidenceChain | null;
  onWishComplete?: (id: string) => void;
}) {
  if (!chain) {
    return (
      <article className="evidence-chain-card">
        <EmptyState title="还没有愿望">先写下一个想做的小愿望，证据链会从那里开始。</EmptyState>
      </article>
    );
  }

  return (
    <article className="evidence-chain-card">
      <header>
        <Link2 size={18} />
        <div>
          <span>愿望证据链</span>
          <strong>{chain.wishTitle}</strong>
        </div>
      </header>
      <div className="evidence-chain-map">
        <MapPinned size={17} />
        <span>{chain.city}</span>
        <p>{chain.eventTitle ? `已连接到「${chain.eventTitle}」` : "完成时会自动串起可能相关的照片、日记、地图和信件。"}</p>
      </div>
      <div className="evidence-chain-list">
        {chain.items.map((item, index) => (
          <section key={`${item.type}-${item.id ?? index}`}>
            {item.cover ? <img src={item.cover} alt="" /> : <span className="evidence-chain-icon">{evidenceIcon(item.type)}</span>}
            <div>
              <span>{item.meta}</span>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </div>
          </section>
        ))}
      </div>
      {onWishComplete ? (
        <button type="button" onClick={() => onWishComplete(chain.wishId)}>
          <BadgeCheck size={16} />
          完成愿望并生成证据链
        </button>
      ) : (
        <Tag>已完成 · 可继续补照片或信件</Tag>
      )}
    </article>
  );
}

function evidenceIcon(type: AiWishEvidenceChain["items"][number]["type"]) {
  if (type === "photo") return <Camera size={16} />;
  if (type === "journal") return <NotebookPen size={16} />;
  if (type === "letter") return <Mail size={16} />;
  if (type === "map") return <MapPinned size={16} />;
  return <Ribbon size={16} />;
}

function ritualIcon(id: string) {
  if (id === "same-sky") return <Sun size={18} />;
  if (id === "pick-photo") return <Image size={18} />;
  if (id === "wish-note") return <Ribbon size={18} />;
  return <NotebookPen size={18} />;
}

function ExpressionStudio({
  content,
  onUseDraft,
  onJournalAdd
}: {
  content: CoupleContent;
  onUseDraft: (draft: string) => void;
  onJournalAdd: (draft: Omit<JournalEntry, "id">) => void;
}) {
  const [toneText, setToneText] = useState("你怎么又忘了这件事，算了。");
  const [voiceSeed, setVoiceSeed] = useState("我想把今天的心情说给你听");
  const [fragments, setFragments] = useState("今天有点委屈\n但我不是想责怪你\n我只是想被认真听见");
  const [reviewText, setReviewText] = useState("我们因为消息回复慢有点不开心。\n后来都冷静了一会儿。\n晚上想重新说清楚。");
  const [privacyText, setPrivacyText] = useState("这是一段没说出口的委屈，我想先放在私密日记里。");

  const tone = useAiResult(
    () => aiEngine.expression.softenTone(toneText),
    aiFallbacks.expression.softenTone(toneText),
    [toneText],
    450
  );
  const voice = useAiResult(
    () => aiEngine.expression.voiceMemory(content, voiceSeed),
    aiFallbacks.expression.voiceMemory(content, voiceSeed),
    [content, voiceSeed],
    450
  );
  const longLetter = useAiResult(
    () => aiEngine.expression.longLetter(fragments, content),
    aiFallbacks.expression.longLetter(fragments),
    [content, fragments],
    450
  );
  const questions = useAiResult(
    () => aiEngine.expression.questionCards(content),
    aiFallbacks.expression.questionCards(content),
    [content],
    450
  );
  const review = useAiResult(
    () => aiEngine.expression.repairReview(reviewText),
    aiFallbacks.expression.repairReview(reviewText),
    [reviewText],
    450
  );
  const privacy = useAiResult(
    () => aiEngine.expression.draftPrivacy(privacyText),
    aiFallbacks.expression.draftPrivacy(privacyText),
    [privacyText],
    450
  );

  const archiveQuestion = (card: AiQuestionCard) => {
    onJournalAdd({
      category: "together",
      author: "我们",
      date: new Date().toISOString().slice(0, 10),
      mood: "expecting",
      title: "今晚的双人问答",
      body: `问题：${card.question}\n\n为什么现在问：${card.reason}`,
      tags: card.tags,
      linkedPhotoIds: [],
      linkedAlbumIds: [],
      prompt: card.question,
      weather: "信箱",
      isPrivate: false,
      aiSummary: card.reason
    });
  };

  return (
    <section className="workspace-panel expression-studio">
      <header className="section-header">
        <h2>理一理想说的话</h2>
        <p>写信前可以先用这些工具整理草稿。</p>
      </header>

      <div className="expression-grid">
        <article className="expression-card expression-card--tone">
          <header>
            <AlertTriangle size={18} />
            <div>
              <span>语气降噪器</span>
              <strong>{tone.title}</strong>
            </div>
          </header>
          <TextArea label="想说的话" value={toneText} onChange={setToneText} />
          <div className="expression-result expression-result--warning">
            <span>{tone.certainty === "possible" ? "可能相关" : "较有把握"}</span>
            <p>{tone.softened}</p>
            <small>{tone.note}</small>
          </div>
          <button type="button" onClick={() => onUseDraft(tone.softened)}>
            <Mail size={16} />
            放入写信框
          </button>
        </article>

        <article className="expression-card expression-card--voice">
          <header>
            <WandSparkles size={18} />
            <div>
              <span>口吻记忆</span>
              <strong>{voice.signature}</strong>
            </div>
          </header>
          <TextArea label="这次想表达什么" value={voiceSeed} onChange={setVoiceSeed} />
          <div className="expression-pill-row">
            {voice.phrases.map((phrase) => (
              <Tag key={phrase}>{phrase}</Tag>
            ))}
          </div>
          <div className="expression-result">
            <span>{voice.certainty === "possible" ? "可能相关" : "较像常用表达"}</span>
            <p>{voice.draft}</p>
          </div>
          <button type="button" onClick={() => onUseDraft(voice.draft)}>
            <Mail size={16} />
            用这个口吻写信
          </button>
        </article>

        <article className="expression-card expression-card--long">
          <header>
            <BookOpen size={18} />
            <div>
              <span>长信编辑器</span>
              <strong>{longLetter.title}</strong>
            </div>
          </header>
          <TextArea label="碎片原句，一行一句" value={fragments} onChange={setFragments} />
          <div className="long-letter-preview">
            {longLetter.sections.map((section) => (
              <section key={section.title}>
                <span>{section.title}</span>
                <p>{section.body}</p>
              </section>
            ))}
          </div>
          <details className="original-drawer">
            <summary>原句抽屉</summary>
            <ul>
              {longLetter.originalLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
          <button type="button" onClick={() => onUseDraft(longLetter.body)}>
            <Mail size={16} />
            放入写信框
          </button>
        </article>

        <article className="expression-card expression-card--questions">
          <header>
            <NotebookPen size={18} />
            <div>
              <span>双人问答卡</span>
              <strong>今晚可以回答的小问题</strong>
            </div>
          </header>
          <div className="question-card-grid">
            {questions.map((card) => (
              <div className="question-card" key={card.question}>
                <p>{card.question}</p>
                <small>{card.reason}</small>
                <div className="expression-pill-row">
                  {card.tags.map((tag) => (
                    <Tag key={tag}>{tag}</Tag>
                  ))}
                </div>
                <button type="button" onClick={() => archiveQuestion(card)}>
                  <NotebookPen size={15} />
                  归档成日记
                </button>
              </div>
            ))}
          </div>
        </article>

        <article className="expression-card expression-card--repair">
          <header>
            <HeartHandshake size={18} />
            <div>
              <span>复盘卡片</span>
              <strong>只整理事实和靠近方式</strong>
            </div>
          </header>
          <TextArea label="把发生的事写下来" value={reviewText} onChange={setReviewText} />
          <div className="repair-summary">{review.neutralSummary}</div>
          <div className="repair-list">
            <div>
              <span>事实</span>
              <ul>
                {review.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
            </div>
            <div>
              <span>后续修复</span>
              <ul>
                {review.repairSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
          <small>{review.boundary}</small>
        </article>

        <article className="expression-card expression-card--privacy">
          <header>
            <ShieldCheck size={18} />
            <div>
              <span>私密内容保护</span>
              <strong>{privacy.title}</strong>
            </div>
          </header>
          <TextArea label="准备保存或分享的内容" value={privacyText} onChange={setPrivacyText} />
          <div className={`privacy-warning privacy-warning--${privacy.suggestedVisibility}`}>
            <LockKeyhole size={18} />
            <div>
              <span>{privacy.suggestedVisibility === "private" ? "建议先私密" : "可继续编辑"}</span>
              <p>{privacy.body}</p>
              <small>{privacy.certainty === "possible" ? "可能相关" : "较有把握"} · 不自动处理</small>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

function WishBoard({
  wishes,
  onWishStatusChange,
  onWishComplete
}: {
  wishes: Wish[];
  onWishStatusChange: (id: string, status: WishStatus) => void;
  onWishComplete: (id: string) => void;
}) {
  const lanes: WishStatus[] = ["want", "planned", "done"];
  const [focusedWishId, setFocusedWishId] = useState<string | null>(null);
  const focusedWish = wishes.find((wish) => wish.id === focusedWishId) ?? wishes.find((wish) => wish.status !== "done") ?? wishes[0] ?? null;
  return (
    <section className="workspace-panel wish-workshop">
      <header className="section-header"><h2>一起想做的事</h2></header>
      {focusedWish ? (
        <div className="wish-spotlight">
          <span>{wishCategoryLabels[focusedWish.category]} · {formatDate(focusedWish.targetDate)}</span>
          <strong>{focusedWish.title}</strong>
          <p>{focusedWish.note}</p>
        </div>
      ) : null}
      <div className="wish-conveyor">
        <div className="wish-conveyor__track" aria-hidden="true" />
        <div className="wish-lanes">
          {lanes.map((lane) => (
            <div className={`wish-lane wish-lane--${lane}`} key={lane}>
              <h3>
                <span>{wishStatusLabels[lane]}</span>
                <small>{wishes.filter((wish) => wish.status === lane).length}</small>
              </h3>
              {wishes.filter((wish) => wish.status === lane).map((wish) => (
                <article
                  className={focusedWish?.id === wish.id ? "wish-card is-focused" : "wish-card"}
                  key={wish.id}
                  onFocusCapture={() => setFocusedWishId(wish.id)}
                  onMouseEnter={() => setFocusedWishId(wish.id)}
                >
                  <span>{wishCategoryLabels[wish.category]} · {formatDate(wish.targetDate)}</span>
                  <strong>{wish.title}</strong>
                  <p>{wish.note}</p>
                  <div className="response-row">
                    {lanes.map((nextStatus) => (
                      <button
                        className={wish.status === nextStatus ? "is-selected" : ""}
                        key={nextStatus}
                        type="button"
                        aria-pressed={wish.status === nextStatus}
                        onClick={() => onWishStatusChange(wish.id, nextStatus)}
                      >
                        {wishStatusLabels[nextStatus]}
                      </button>
                    ))}
                  </div>
                  {wish.status !== "done" ? (
                    <button type="button" onClick={() => onWishComplete(wish.id)}>
                      <Sparkles size={16} />
                      完成并生成事件
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PlannerPanel({ suggestions }: { suggestions: PlanSuggestion[] }) {
  return (
    <section className="workspace-panel planner-panel">
      <header className="section-header"><h2>小安排</h2></header>
      <div className="planner-grid">
        {suggestions.map((suggestion) => (
          <article className={`plan-card plan-card--${suggestion.tone}`} key={suggestion.id}>
            <header>
              <Sparkles size={18} />
              <div>
                <span>{suggestion.subtitle}</span>
                <strong>{suggestion.title}</strong>
              </div>
            </header>
            <ol>
              {suggestion.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p>{suggestion.note}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function CapsulePanel({
  content,
  capsules,
  onCapsuleOpen
}: {
  content: CoupleContent;
  capsules: TimeCapsule[];
  onCapsuleOpen: (id: string) => void;
}) {
  const today = formatDateKey(new Date());
  return (
    <section className="workspace-panel capsule-vault">
      <header className="section-header"><h2>留给以后的一封信</h2></header>
      <div className="mini-list">
        {capsules.map((capsule) => (
          <CapsuleCard
            key={capsule.id}
            capsule={capsule}
            content={content}
            today={today}
            onCapsuleOpen={onCapsuleOpen}
          />
        ))}
      </div>
    </section>
  );
}

function CapsuleCard({
  capsule,
  content,
  today,
  onCapsuleOpen
}: {
  capsule: TimeCapsule;
  content: CoupleContent;
  today: string;
  onCapsuleOpen: (id: string) => void;
}) {
  const canOpen = capsule.openDate <= today;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const openedFromCard = useRef(false);
  const ritual = useAiResult(
    () => capsule.opened ? aiEngine.ritual.capsuleRitual(capsule, content) : Promise.resolve(aiFallbacks.ritual.capsuleRitual(capsule)),
    aiFallbacks.ritual.capsuleRitual(capsule),
    [capsule, content],
    450
  );

  useLayoutEffect(() => {
    if (!capsule.opened || !openedFromCard.current) return;
    openedFromCard.current = false;
    headingRef.current?.focus();
  }, [capsule.opened]);

  return (
    <article className={`capsule-card ${capsule.opened ? "is-open" : canOpen ? "is-ready" : "is-sealed"}`}>
      {capsule.opened ? <BookOpen size={21} aria-hidden="true" /> : canOpen ? <Clock3 size={21} aria-hidden="true" /> : <LockKeyhole size={21} aria-hidden="true" />}
      <div>
        <span className="capsule-meta">
          <i className={roleClassName(capsule.author)}>{capsule.author}</i>
          <time dateTime={capsule.openDate}>{formatDate(capsule.openDate)}</time>
        </span>
        <h3 ref={headingRef} tabIndex={-1}>{capsule.title}</h3>
        {capsule.opened ? <CapsuleRitualPage body={capsule.body} ritual={ritual} /> : <p>{canOpen ? "可以拆封了。" : "到约定的那天再打开。"}</p>}
      </div>
      {!capsule.opened && canOpen ? (
        <button type="button" onClick={() => {
          openedFromCard.current = true;
          onCapsuleOpen(capsule.id);
        }}>拆封</button>
      ) : null}
    </article>
  );
}

function CapsuleRitualPage({ body, ritual }: { body: string; ritual: AiCapsuleRitual }) {
  return (
    <div className="capsule-ritual-page">
      <span>{ritual.openingLine}</span>
      <p>{body}</p>
      <ol>
        {ritual.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <div>
        {ritual.prompts.map((prompt) => (
          <small key={prompt}>{prompt}</small>
        ))}
      </div>
      <Tag>{ritual.keepsakeTitle}</Tag>
    </div>
  );
}

function QuestPanel({ quests, onQuestComplete }: { quests: Quest[]; onQuestComplete: (id: string) => void }) {
  return (
    <section className="workspace-panel quest-board">
      <header className="section-header"><h2>两个人的小任务</h2></header>
      <div className="mini-list">
        {quests.map((quest) => (
          <article key={quest.id}>
            {quest.status === "done" ? <CheckCircle2 size={18} /> : <ListChecks size={18} />}
            <div>
              <span>{quest.status === "done" ? "已完成" : "待完成"}</span>
              <strong>{quest.title}</strong>
              <p>{quest.proof || quest.body}</p>
            </div>
            {quest.status !== "done" ? <button type="button" onClick={() => onQuestComplete(quest.id)}>完成</button> : null}
          </article>
        ))}
      </div>
    </section>
  );
}
