import { useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, BookOpen, ChevronDown, PencilLine, Plus, Search, X } from "lucide-react";
import type { MemoryEvent, MemoryEventKind } from "../content";
import { eventKindLabels, getEventCity } from "../domain";
import { isHostedSpace } from "../hostedSpace";

export type AdminEventPatch = Pick<MemoryEvent, "title" | "date" | "summary">;

type EventVisibility = NonNullable<MemoryEvent["visibility"]>;

type AdminRecordsProps = {
  events: readonly MemoryEvent[];
  initialEventId?: string;
  onEventOpen: (id: string) => void;
  onOpenRecord: () => void;
  onEventSave: (id: string, patch: AdminEventPatch) => void;
  onEventVisibilityChange?: (id: string, visibility: EventVisibility) => void;
};

type RecordFilters = {
  query: string;
  date: string;
  kind: MemoryEventKind | "";
  city: string;
  visibility: EventVisibility | "";
};

const pageSize = 12;
const emptyFilters: RecordFilters = { query: "", date: "", kind: "", city: "", visibility: "" };
const eventKinds = Object.entries(eventKindLabels);
const visibilityLabels: Record<EventVisibility, string> = {
  private: "仅自己",
  shared: "双方可见"
};

function editDraft(event: MemoryEvent) {
  return { id: event.id, title: event.title, date: event.date, summary: event.summary };
}

export function AdminRecords({
  events,
  initialEventId,
  onEventOpen,
  onOpenRecord,
  onEventSave,
  onEventVisibilityChange
}: AdminRecordsProps) {
  const [filters, setFilters] = useState(emptyFilters);
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const [draft, setDraft] = useState(() => {
    const initialEvent = initialEventId ? events.find((event) => event.id === initialEventId) : undefined;
    return initialEvent ? editDraft(initialEvent) : null;
  });
  const [titleError, setTitleError] = useState(false);
  const [feedback, setFeedback] = useState("");
  const editorId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const editorTitleRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnFocusId = useRef<string | null>(null);

  const entries = useMemo(
    () => events
      .map((event) => ({ event, city: getEventCity(event), visibility: event.visibility ?? "shared" }))
      .sort((a, b) => b.event.date.localeCompare(a.event.date) || b.event.createdAt.localeCompare(a.event.createdAt)),
    [events]
  );
  const cities = useMemo(
    () => [...new Set(entries.map((entry) => entry.city))].sort((a, b) => a.localeCompare(b, "zh-CN")),
    [entries]
  );
  const query = filters.query.trim().toLocaleLowerCase();
  const hasFilters = Boolean(query || filters.date || filters.kind || filters.city || filters.visibility);
  const matchingEntries = entries.filter(({ event, city, visibility }) => (
    (!query || event.title.toLocaleLowerCase().includes(query)) &&
    (!filters.date || event.date === filters.date) &&
    (!filters.kind || event.kind === filters.kind) &&
    (!filters.city || city === filters.city) &&
    (!filters.visibility || visibility === filters.visibility)
  ));
  const visibleEntries = matchingEntries.slice(0, visibleLimit);
  const editingEntry = draft ? entries.find(({ event }) => event.id === draft.id) : undefined;
  const editingVisible = visibleEntries.some(({ event }) => event.id === editingEntry?.event.id);
  if (editingEntry && !editingVisible) {
    visibleEntries.push(editingEntry);
  }
  const editId = draft?.id;

  useLayoutEffect(() => {
    if (editId) {
      editorTitleRef.current?.focus();
      return;
    }
    if (returnFocusId.current) {
      (editButtons.current.get(returnFocusId.current) ?? searchRef.current)?.focus();
      returnFocusId.current = null;
    }
  }, [editId]);

  function changeFilter<Key extends keyof RecordFilters>(key: Key, value: RecordFilters[Key]) {
    setFilters((current) => ({ ...current, [key]: value }));
    setVisibleLimit(pageSize);
  }

  function resetFilters() {
    setFilters(emptyFilters);
    setVisibleLimit(pageSize);
    searchRef.current?.focus();
  }

  function startEdit(event: MemoryEvent) {
    setTitleError(false);
    setFeedback("");
    setDraft(editDraft(event));
  }

  function closeEditor() {
    returnFocusId.current = draft?.id ?? null;
    setDraft(null);
  }

  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    if (!title) {
      setTitleError(true);
      editorTitleRef.current?.focus();
      return;
    }
    onEventSave(draft.id, { title, date: draft.date, summary: draft.summary });
    setFeedback(`已保存「${title}」。`);
    closeEditor();
  }

  return (
    <section className="admin-panel admin-records" aria-labelledby="admin-records-heading">
      <header className="admin-panel__head">
        <div>
          <h2 id="admin-records-heading">往事管理</h2>
          <p>查找和编辑已归档的回忆。</p>
        </div>
        <button className="admin-button is-primary" type="button" onClick={onOpenRecord}>
          <Plus size={16} aria-hidden="true" /> 新建记录
        </button>
      </header>

      <div className="admin-records__filters" role="group" aria-label="筛选往事">
        <label className="admin-field admin-records__search">
          <span>标题</span>
          <span className="admin-records__search-input">
            <Search size={16} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={filters.query}
              placeholder="搜索回忆标题"
              onChange={(event) => changeFilter("query", event.currentTarget.value)}
            />
          </span>
        </label>
        <label className="admin-field">
          <span>日期</span>
          <input type="date" value={filters.date} onChange={(event) => changeFilter("date", event.currentTarget.value)} />
        </label>
        <label className="admin-field">
          <span id={`${editorId}-filter-kind`}>类型</span>
          <select aria-labelledby={`${editorId}-filter-kind`} value={filters.kind} onChange={(event) => changeFilter("kind", event.currentTarget.value as RecordFilters["kind"])}>
            <option value="">全部类型</option>
            {eventKinds.map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </select>
        </label>
        <label className="admin-field">
          <span id={`${editorId}-filter-city`}>城市</span>
          <select aria-labelledby={`${editorId}-filter-city`} value={filters.city} onChange={(event) => changeFilter("city", event.currentTarget.value)}>
            <option value="">全部城市</option>
            {cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
        </label>
        {!isHostedSpace ? (
          <label className="admin-field">
            <span id={`${editorId}-filter-visibility`}>可见范围</span>
            <select aria-labelledby={`${editorId}-filter-visibility`} value={filters.visibility} onChange={(event) => changeFilter("visibility", event.currentTarget.value as RecordFilters["visibility"])}>
              <option value="">全部范围</option>
              <option value="private">{visibilityLabels.private}</option>
              <option value="shared">{visibilityLabels.shared}</option>
            </select>
          </label>
        ) : null}
      </div>

      <div className="admin-records__status">
        <p role="status">
          {feedback ? <span>{feedback} </span> : null}
          {hasFilters ? `筛选出 ${matchingEntries.length} 段往事` : `共 ${entries.length} 段往事`}
          {matchingEntries.length > visibleLimit ? ` · 已显示 ${visibleLimit} 段` : ""}
          {editingEntry && !editingVisible ? " · 保留正在编辑的记录" : ""}
        </p>
        {hasFilters ? (
          <button className="admin-button" type="button" onClick={resetFilters}>
            <X size={15} aria-hidden="true" /> 清除筛选
          </button>
        ) : null}
      </div>

      {visibleEntries.length ? (
        <div className="admin-table__wrap">
          <table className="admin-table" aria-label="往事记录">
            <thead>
              <tr>
                <th scope="col">回忆</th>
                <th scope="col" aria-sort="descending">日期</th>
                <th scope="col">类型</th>
                <th scope="col">城市</th>
                <th scope="col">可见范围</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            {visibleEntries.map(({ event, city, visibility }) => {
              const isEditing = draft?.id === event.id;
              return (
                <tbody key={event.id}>
                  <tr>
                    <th className="admin-records__main" scope="row">
                      <strong>{event.title || "未命名往事"}</strong>
                      {event.summary ? <small>{event.summary}</small> : null}
                    </th>
                    <td data-label="日期"><time dateTime={event.date}>{event.date}</time></td>
                    <td data-label="类型">{eventKindLabels[event.kind]}</td>
                    <td data-label="城市">{city}</td>
                    <td data-label="可见范围">
                      <span className="admin-tag" data-visibility={visibility}>{visibilityLabels[visibility]}</span>
                    </td>
                    <td data-label="操作">
                      <div className="admin-records__actions">
                        <button
                          className="admin-button"
                          type="button"
                          aria-expanded={isEditing}
                          aria-controls={isEditing ? editorId : undefined}
                          aria-label={`编辑 ${event.title}`}
                          ref={(button) => {
                            if (button) editButtons.current.set(event.id, button);
                            else editButtons.current.delete(event.id);
                          }}
                          onClick={() => isEditing ? closeEditor() : startEdit(event)}
                          disabled={Boolean(draft && !isEditing)}
                        >
                          <PencilLine size={15} aria-hidden="true" /> 编辑
                        </button>
                        <button className="admin-button" type="button" aria-label={`查看 ${event.title}`} onClick={() => onEventOpen(event.id)}>
                          <ArrowUpRight size={15} aria-hidden="true" /> 查看
                        </button>
                      </div>
                    </td>
                  </tr>
                  {isEditing ? (
                    <tr className="admin-records__edit-row">
                      <td colSpan={6}>
                        <form id={editorId} className="admin-records__editor" aria-label={`编辑往事 ${event.title}`} onSubmit={saveEvent}>
                          <div className="admin-records__edit-fields">
                            <label className="admin-field">
                              <span id={`${editorId}-title`}>往事标题</span>
                              <input
                                ref={editorTitleRef}
                                required
                                value={draft.title}
                                aria-labelledby={`${editorId}-title`}
                                aria-invalid={titleError || undefined}
                                aria-describedby={titleError ? `${editorId}-error` : undefined}
                                onChange={(change) => {
                                  setTitleError(false);
                                  setDraft({ ...draft, title: change.currentTarget.value });
                                }}
                              />
                              {titleError ? <small id={`${editorId}-error`} role="alert">请输入标题。</small> : null}
                            </label>
                            <label className="admin-field">
                              <span>往事日期</span>
                              <input type="date" required value={draft.date} onChange={(change) => setDraft({ ...draft, date: change.currentTarget.value })} />
                            </label>
                            {!isHostedSpace && onEventVisibilityChange ? (
                              <label className="admin-field">
                                <span id={`${editorId}-visibility`}>记录可见范围</span>
                                <select
                                  aria-labelledby={`${editorId}-visibility`}
                                  aria-describedby={`${editorId}-visibility-hint`}
                                  value={visibility}
                                  onChange={(change) => onEventVisibilityChange(event.id, change.currentTarget.value as EventVisibility)}
                                >
                                  <option value="private">{visibilityLabels.private}</option>
                                  <option value="shared">{visibilityLabels.shared}</option>
                                </select>
                                <small id={`${editorId}-visibility-hint`}>更改后即时生效</small>
                              </label>
                            ) : null}
                            <label className="admin-field admin-records__summary">
                              <span>摘要</span>
                              <textarea rows={3} value={draft.summary} onChange={(change) => setDraft({ ...draft, summary: change.currentTarget.value })} />
                            </label>
                          </div>
                          <div className="admin-records__actions">
                            <button className="admin-button is-primary" type="submit">保存修改</button>
                            <button className="admin-button" type="button" onClick={closeEditor}>取消</button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              );
            })}
          </table>
        </div>
      ) : (
        <div className="admin-empty">
          <BookOpen size={24} aria-hidden="true" />
          <strong>{hasFilters ? "没有符合筛选条件的往事" : "还没有归档往事"}</strong>
          <p>{hasFilters ? "试试调整关键词或清除筛选。" : "用「新建记录」写下第一段回忆。"}</p>
        </div>
      )}

      {matchingEntries.length > visibleLimit ? (
        <div className="admin-records__more">
          <button className="admin-button" type="button" onClick={() => setVisibleLimit((count) => count + pageSize)}>
            <ChevronDown size={16} aria-hidden="true" /> 查看更多往事
          </button>
        </div>
      ) : null}
    </section>
  );
}
