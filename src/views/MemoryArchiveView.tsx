import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { BookHeart, Camera, Images, Mail } from "lucide-react";
import type { CoupleContent, MemoryEvent, MemoryEventKind } from "../content";
import {
  eventKindLabels,
  formatDate,
  getAllTags,
  getEventCity,
  getEventCover,
  getRelated
} from "../domain";
import { EmptyState, Field, SectionHeader, SelectField, StatTile, Tag } from "../components/Primitives";

export function MemoryArchiveView({
  content,
  selectedEventId,
  onEventOpen
}: {
  content: CoupleContent;
  selectedEventId: string | null;
  onEventOpen: (eventId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | MemoryEventKind>("all");
  const [city, setCity] = useState("all");
  const [tag, setTag] = useState("all");
  const tags = getAllTags(content);
  const cities = Array.from(new Set(content.events.map(getEventCity))).sort((a, b) => a.localeCompare(b, "zh-CN"));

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
    });
  }, [city, content.events, kind, query, tag]);

  const activeEvent = content.events.find((event) => event.id === selectedEventId) ?? visibleEvents[0] ?? null;

  return (
    <div className="view-stack archive-layout">
      <section className="archive-hero">
        <SectionHeader eyebrow="Memory Archive" title="事件档案馆">
          用一次事件把照片、日记、地点、信件和愿望串起来，打开时就能看到完整上下文。
        </SectionHeader>
        <div className="summary-tiles">
          <StatTile value={content.events.length} label="事件" />
          <StatTile value={content.photos.length} label="照片" />
          <StatTile value={content.journalEntries.length} label="日记" />
          <StatTile value={content.albums.length} label="相册" />
        </div>
      </section>

      <section className="filter-bar">
        <Field label="搜索" value={query} onChange={setQuery} placeholder="城市、标题、关键词" />
        <SelectField
          label="类型"
          value={kind}
          options={[["all", "全部类型"], ...(Object.keys(eventKindLabels) as MemoryEventKind[]).map((item) => [item, eventKindLabels[item]] as [string, string])]}
          onChange={(value) => setKind(value as "all" | MemoryEventKind)}
        />
        <SelectField
          label="城市"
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
      </section>

      <div className="archive-grid">
        <section className="event-list">
          {visibleEvents.length ? (
            visibleEvents.map((event) => (
              <button
                className={activeEvent?.id === event.id ? "event-row is-active" : "event-row"}
                key={event.id}
                type="button"
                onClick={() => onEventOpen(event.id)}
              >
                <img src={getEventCover(content, event)} alt="" />
                <div>
                  <span>{formatDate(event.date)} · {eventKindLabels[event.kind]} · {getEventCity(event)}</span>
                  <strong>{event.title}</strong>
                  <p>{event.summary}</p>
                </div>
              </button>
            ))
          ) : (
            <EmptyState title="没有匹配的事件">换一个关键词，或者用“记录信号”补一条新的记忆。</EmptyState>
          )}
        </section>

        {activeEvent ? <EventDetail content={content} event={activeEvent} /> : null}
      </div>
    </div>
  );
}

export function EventDetail({ content, event }: { content: CoupleContent; event: MemoryEvent }) {
  const related = getRelated(content, event);

  return (
    <aside className="event-detail">
      <img className="event-detail__cover" src={getEventCover(content, event)} alt="" />
      <div className="event-detail__body">
        <span>{formatDate(event.date)} · {eventKindLabels[event.kind]}</span>
        <h3>{event.title}</h3>
        <p>{event.summary}</p>
        <div className="tag-row">
          {event.tags.map((item) => <Tag key={item}>{item}</Tag>)}
        </div>
        <div className="related-grid">
          <RelatedBlock icon={<Images size={18} />} title="相册" items={related.albums.map((item) => item.title)} />
          <RelatedBlock icon={<Camera size={18} />} title="照片" items={related.photos.map((item) => item.title)} />
          <RelatedBlock icon={<BookHeart size={18} />} title="日记" items={related.journals.map((item) => item.title)} />
          <RelatedBlock icon={<Mail size={18} />} title="信件" items={related.letters.map((item) => item.body.slice(0, 18))} />
        </div>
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
      </div>
    </aside>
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
