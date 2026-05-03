import { useState } from "react";
import { CalendarDays, Heart, Mail, MapPinned, PenLine, Sparkles } from "lucide-react";
import type { CoupleContent, DailyMood, MailboxLetter, MemoryEvent, MoodKey } from "../content";
import { formatDate, getEventCover, getGreeting, moodMeta, type AppView, type NextOccasion } from "../domain";
import { IconButton, SectionHeader, StatTile, Tag, TextArea, SelectField, Field } from "../components/Primitives";

export function TodayView({
  content,
  daysTogether,
  nextOccasion,
  todayMood,
  latestEvents,
  onNavigate,
  onOpenRecord,
  onMoodSave,
  onMailboxAdd,
  onEventOpen
}: {
  content: CoupleContent;
  daysTogether: number;
  nextOccasion: NextOccasion | null;
  todayMood: DailyMood | null;
  latestEvents: MemoryEvent[];
  onNavigate: (view: AppView) => void;
  onOpenRecord: () => void;
  onMoodSave: (draft: Omit<DailyMood, "id" | "date">) => void;
  onMailboxAdd: (draft: Omit<MailboxLetter, "id" | "date">) => void;
  onEventOpen: (eventId: string) => void;
}) {
  const openLetters = content.mailbox.filter((letter) => !letter.response && (letter.replies?.length ?? 0) === 0);
  const openWishes = content.wishes.filter((wish) => wish.status !== "done");
  const activeMood = todayMood?.mood ?? "happy";
  const activeMoodMeta = moodMeta[activeMood];

  return (
    <div className="view-stack">
      <section className={`today-hero mood-${activeMoodMeta.tone}`}>
        <div className="today-hero__copy">
          <span>{getGreeting()} · {content.config.coupleName}</span>
          <h1>今天先把最重要的一件小事存好。</h1>
          <p>{todayMood?.note || activeMoodMeta.help}</p>
          <div className="hero-actions">
            <button type="button" onClick={onOpenRecord}>
              <PenLine size={18} />
              记录信号
            </button>
            <button type="button" onClick={() => onNavigate("memory")}>
              <Sparkles size={18} />
              打开记忆
            </button>
          </div>
        </div>
        <div className="today-panel">
          <StatTile value={daysTogether} label="在一起天数" />
          <StatTile value={content.events.length} label="事件档案" />
          <StatTile value={openLetters.length} label="待回应来信" />
          <StatTile value={openWishes.length} label="路上的愿望" />
        </div>
      </section>

      <section className="daily-grid">
        <MoodQuickForm todayMood={todayMood} onMoodSave={onMoodSave} />
        <QuickLetterForm onMailboxAdd={onMailboxAdd} />
        <article className="daily-card daily-card--occasion">
          <SectionHeader eyebrow="Next" title={nextOccasion?.occasion.title ?? "暂无纪念日"}>
            {nextOccasion ? `${nextOccasion.daysLeft} 天后 · ${nextOccasion.occasion.note}` : "可以在更多里补一个重要日期。"}
          </SectionHeader>
          {nextOccasion ? (
            <div className="occasion-line">
              <CalendarDays size={20} />
              <strong>{formatDate(nextOccasion.targetDate)}</strong>
              <span>{nextOccasion.occasion.displayDate || "阳历"}</span>
            </div>
          ) : null}
        </article>
      </section>

      <section>
        <SectionHeader eyebrow="Recent Events" title="最近被整理好的记忆">
          这里不是照片墙，而是照片、日记、信件和愿望汇合后的事件流。
        </SectionHeader>
        <div className="event-grid">
          {latestEvents.map((event) => (
            <button className="event-card" key={event.id} type="button" onClick={() => onEventOpen(event.id)}>
              <img src={getEventCover(content, event)} alt="" />
              <div>
                <span>{formatDate(event.date)}</span>
                <h3>{event.title}</h3>
                <p>{event.summary}</p>
                <div className="tag-row">
                  {event.tags.slice(0, 3).map((tag) => <Tag key={tag}>{tag}</Tag>)}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="action-strip">
        <IconButton label="记忆档案" icon={Sparkles} onClick={() => onNavigate("memory")} />
        <IconButton label="城市地图" icon={MapPinned} onClick={() => onNavigate("map")} />
        <IconButton label="互动信箱" icon={Mail} onClick={() => onNavigate("interaction")} />
      </section>
    </div>
  );
}

function MoodQuickForm({
  todayMood,
  onMoodSave
}: {
  todayMood: DailyMood | null;
  onMoodSave: (draft: Omit<DailyMood, "id" | "date">) => void;
}) {
  const [author, setAuthor] = useDraft(todayMood?.author ?? "我");
  const [mood, setMood] = useDraft<MoodKey>(todayMood?.mood ?? "happy");
  const [note, setNote] = useDraft(todayMood?.note ?? "");
  const [needsHug, setNeedsHug] = useDraft(todayMood?.needsHug ?? false);

  return (
    <form
      className="daily-card"
      onSubmit={(event) => {
        event.preventDefault();
        onMoodSave({ author, mood, note, needsHug });
      }}
    >
      <SectionHeader eyebrow="Mood" title="今日心情" />
      <div className="form-grid">
        <Field label="是谁" value={author} onChange={setAuthor} />
        <SelectField
          label="心情"
          value={mood}
          options={(Object.keys(moodMeta) as MoodKey[]).map((item) => [item, moodMeta[item].label])}
          onChange={(value) => setMood(value as MoodKey)}
        />
      </div>
      <TextArea label="一句小纸条" value={note} onChange={setNote} placeholder="今天真实发生过什么？" />
      <label className="check-row">
        <input type="checkbox" checked={needsHug} onChange={(event) => setNeedsHug(event.target.checked)} />
        <span>今天需要抱抱</span>
      </label>
      <button type="submit">
        <Heart size={17} />
        保存心情
      </button>
    </form>
  );
}

function QuickLetterForm({ onMailboxAdd }: { onMailboxAdd: (draft: Omit<MailboxLetter, "id" | "date">) => void }) {
  const [author, setAuthor] = useDraft("我");
  const [body, setBody] = useDraft("");

  return (
    <form
      className="daily-card"
      onSubmit={(event) => {
        event.preventDefault();
        if (!body.trim()) {
          return;
        }
        onMailboxAdd({ author, body });
        setBody("");
      }}
    >
      <SectionHeader eyebrow="Letter" title="顺手放进信箱" />
      <Field label="署名" value={author} onChange={setAuthor} />
      <TextArea label="想说的话" value={body} onChange={setBody} placeholder="不用长，真实就好。" />
      <button type="submit">
        <Mail size={17} />
        发送
      </button>
    </form>
  );
}

function useDraft<T>(initial: T): [T, (value: T) => void] {
  return useState(initial);
}
