import { useState } from "react";
import { CheckCircle2, LockKeyhole, Mail, MessageCircle, Pin, Sparkles } from "lucide-react";
import type { CoupleContent, MailResponse, MailboxLetter, Quest, TimeCapsule, Wish, WishStatus } from "../content";
import { formatDate, responseLabels, wishCategoryLabels, wishStatusLabels } from "../domain";
import { EmptyState, Field, SectionHeader, SelectField, StatTile, Tag, TextArea } from "../components/Primitives";

export function InteractionView({
  content,
  onMailboxAdd,
  onMailboxRespond,
  onMailboxReply,
  onMailboxRead,
  onMailboxPin,
  onWishStatusChange,
  onWishComplete,
  onCapsuleOpen,
  onQuestComplete
}: {
  content: CoupleContent;
  onMailboxAdd: (draft: Omit<MailboxLetter, "id" | "date">) => void;
  onMailboxRespond: (id: string, response: MailResponse) => void;
  onMailboxReply: (id: string, body: string) => void;
  onMailboxRead: (id: string) => void;
  onMailboxPin: (id: string) => void;
  onWishStatusChange: (id: string, status: WishStatus) => void;
  onWishComplete: (id: string) => void;
  onCapsuleOpen: (id: string) => void;
  onQuestComplete: (id: string) => void;
}) {
  const openLetters = content.mailbox.filter((letter) => !letter.readAt);
  const activeWishes = content.wishes.filter((wish) => wish.status !== "done");
  const todoQuests = content.quests.filter((quest) => quest.status !== "done");

  return (
    <div className="view-stack">
      <section className="interaction-hero">
        <SectionHeader eyebrow="Interaction" title="回应、计划和一起完成">
          这里把原来的信箱、愿望、时间胶囊和任务收成一个互动工作台。
        </SectionHeader>
        <div className="summary-tiles">
          <StatTile value={openLetters.length} label="未读信件" />
          <StatTile value={activeWishes.length} label="进行中愿望" />
          <StatTile value={todoQuests.length} label="待完成任务" />
          <StatTile value={content.timeCapsules.length} label="时间胶囊" />
        </div>
      </section>

      <section className="interaction-grid">
        <MailboxPanel
          mailbox={content.mailbox}
          onAdd={onMailboxAdd}
          onRespond={onMailboxRespond}
          onReply={onMailboxReply}
          onRead={onMailboxRead}
          onPin={onMailboxPin}
        />
        <WishBoard wishes={content.wishes} onWishStatusChange={onWishStatusChange} onWishComplete={onWishComplete} />
      </section>

      <section className="interaction-grid">
        <CapsulePanel capsules={content.timeCapsules} onCapsuleOpen={onCapsuleOpen} />
        <QuestPanel quests={content.quests} onQuestComplete={onQuestComplete} />
      </section>
    </div>
  );
}

function MailboxPanel({
  mailbox,
  onAdd,
  onRespond,
  onReply,
  onRead,
  onPin
}: {
  mailbox: MailboxLetter[];
  onAdd: (draft: Omit<MailboxLetter, "id" | "date">) => void;
  onRespond: (id: string, response: MailResponse) => void;
  onReply: (id: string, body: string) => void;
  onRead: (id: string) => void;
  onPin: (id: string) => void;
}) {
  const [author, setAuthor] = useState("我");
  const [body, setBody] = useState("");

  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Comet Mail" title="互动信箱" />
      <form
        className="compact-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!body.trim()) {
            return;
          }
          onAdd({ author, body });
          setBody("");
        }}
      >
        <Field label="署名" value={author} onChange={setAuthor} />
        <TextArea label="写一封只有我们能解码的信" value={body} onChange={setBody} />
        <button type="submit">
          <Mail size={17} />
          发射信号
        </button>
      </form>
      <div className="mail-stack">
        {mailbox.length ? (
          mailbox.map((letter) => (
            <LetterCard
              key={letter.id}
              letter={letter}
              onRespond={onRespond}
              onReply={onReply}
              onRead={onRead}
              onPin={onPin}
            />
          ))
        ) : (
          <EmptyState title="信箱是空的">先写一封很短的信也可以。</EmptyState>
        )}
      </div>
    </section>
  );
}

function LetterCard({
  letter,
  onRespond,
  onReply,
  onRead,
  onPin
}: {
  letter: MailboxLetter;
  onRespond: (id: string, response: MailResponse) => void;
  onReply: (id: string, body: string) => void;
  onRead: (id: string) => void;
  onPin: (id: string) => void;
}) {
  const [reply, setReply] = useState("");

  return (
    <article className={letter.pinned ? "letter-card is-pinned" : "letter-card"}>
      <header>
        <span>{formatDate(letter.date)} · {letter.author}</span>
        <div>
          {!letter.readAt ? (
            <button type="button" onClick={() => onRead(letter.id)}>
              <CheckCircle2 size={16} />
              已读
            </button>
          ) : null}
          <button type="button" onClick={() => onPin(letter.id)}>
            <Pin size={16} />
            {letter.pinned ? "取消" : "置顶"}
          </button>
        </div>
      </header>
      <p>{letter.body}</p>
      <div className="response-row">
        {(Object.keys(responseLabels) as MailResponse[]).map((response) => (
          <button key={response} type="button" onClick={() => onRespond(letter.id, response)}>
            {responseLabels[response]}
          </button>
        ))}
      </div>
      {letter.response ? <Tag>{responseLabels[letter.response]} · {letter.respondedAt}</Tag> : null}
      {letter.replies?.map((item) => (
        <div className="reply-bubble" key={item.id}>
          <strong>{item.author}</strong>
          <span>{item.body}</span>
        </div>
      ))}
      <form
        className="reply-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!reply.trim()) {
            return;
          }
          onReply(letter.id, reply);
          setReply("");
        }}
      >
        <input value={reply} placeholder="补一句文字回应" onChange={(event) => setReply(event.target.value)} />
        <button type="submit">
          <MessageCircle size={16} />
          回
        </button>
      </form>
    </article>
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
  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Plan Flow" title="愿望三列计划" />
      <div className="wish-lanes">
        {lanes.map((lane) => (
          <div className="wish-lane" key={lane}>
            <h3>{wishStatusLabels[lane]}</h3>
            {wishes.filter((wish) => wish.status === lane).map((wish) => (
              <article className="wish-card" key={wish.id}>
                <span>{wishCategoryLabels[wish.category]} · {formatDate(wish.targetDate)}</span>
                <strong>{wish.title}</strong>
                <p>{wish.note}</p>
                <div className="response-row">
                  {lanes.map((nextStatus) => (
                    <button key={nextStatus} type="button" onClick={() => onWishStatusChange(wish.id, nextStatus)}>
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
    </section>
  );
}

function CapsulePanel({ capsules, onCapsuleOpen }: { capsules: TimeCapsule[]; onCapsuleOpen: (id: string) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Capsule" title="时间胶囊" />
      <div className="mini-list">
        {capsules.map((capsule) => {
          const canOpen = capsule.opened || capsule.openDate <= today;
          return (
            <article key={capsule.id}>
              <LockKeyhole size={18} />
              <div>
                <span>{capsule.author} · {formatDate(capsule.openDate)}</span>
                <strong>{capsule.title}</strong>
                <p>{canOpen ? capsule.body : "还没到打开时间。"}</p>
              </div>
              {!capsule.opened && canOpen ? <button type="button" onClick={() => onCapsuleOpen(capsule.id)}>打开</button> : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function QuestPanel({ quests, onQuestComplete }: { quests: Quest[]; onQuestComplete: (id: string) => void }) {
  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Quest" title="双人任务" />
      <div className="mini-list">
        {quests.map((quest) => (
          <article key={quest.id}>
            <CheckCircle2 size={18} />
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
