import { useMemo, useState } from "react";
import { Download, RefreshCcw, Save, ShieldCheck, Upload } from "lucide-react";
import type { CoupleConfig, CoupleContent, MemoryEvent } from "../content";
import type { ContentStoreStatus } from "../storage";
import { buildActionableReport, eventKindLabels, formatDate, getEventCity } from "../domain";
import { EmptyState, Field, SectionHeader, StatTile, Tag, TextArea } from "../components/Primitives";

export function MoreView({
  content,
  syncStatus,
  onSettingsSave,
  onImport,
  onReset,
  onEventDelete,
  onOpenRecord
}: {
  content: CoupleContent;
  syncStatus: ContentStoreStatus;
  onSettingsSave: (config: CoupleConfig) => void;
  onImport: (raw: string) => void;
  onReset: () => void;
  onEventDelete: (eventId: string) => void;
  onOpenRecord: () => void;
}) {
  const [tab, setTab] = useState<"report" | "studio" | "settings" | "data">("report");
  const report = useMemo(() => buildActionableReport(content), [content]);

  return (
    <div className="view-stack">
      <section className="more-hero">
        <SectionHeader eyebrow="More" title="报告、设置和数据安全">
          复杂功能收在这里，日常使用时首页和互动页保持轻。
        </SectionHeader>
        <div className="summary-tiles">
          <StatTile value={report.eventCount} label="本月事件" />
          <StatTile value={report.openLetters.length} label="待回应" />
          <StatTile value={report.incompleteEvents.length} label="待补全" />
          <StatTile value={syncStatus.mode === "supabase" ? "云" : "本地"} label="存储模式" />
        </div>
      </section>

      <nav className="sub-tabs" aria-label="更多功能">
        {[
          ["report", "回忆报告"],
          ["studio", "事件管理"],
          ["settings", "设置"],
          ["data", "数据"]
        ].map(([key, label]) => (
          <button className={tab === key ? "is-active" : ""} key={key} type="button" onClick={() => setTab(key as typeof tab)}>
            {label}
          </button>
        ))}
      </nav>

      {tab === "report" ? <ReportPanel report={report} /> : null}
      {tab === "studio" ? <StudioPanel events={content.events} onEventDelete={onEventDelete} onOpenRecord={onOpenRecord} /> : null}
      {tab === "settings" ? <SettingsPanel config={content.config} onSettingsSave={onSettingsSave} /> : null}
      {tab === "data" ? <DataPanel content={content} syncStatus={syncStatus} onImport={onImport} onReset={onReset} /> : null}
    </div>
  );
}

function ReportPanel({ report }: { report: ReturnType<typeof buildActionableReport> }) {
  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Local Report" title={`${report.month} 回忆报告`}>
        只根据本地内容生成，不请求外部 AI，也不做关系评分。
      </SectionHeader>
      <div className="report-card">
        <p>{report.draft}</p>
        <div className="tag-row">
          {report.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
          {report.moodWords.map((word) => <Tag key={word}>{word}</Tag>)}
          {report.cities.map((city) => <Tag key={city}>{city}</Tag>)}
        </div>
      </div>
      <div className="report-actions-grid">
        <ActionList title="待回应信件" items={report.openLetters.map((letter) => `${letter.author}：${letter.body.slice(0, 24)}`)} />
        <ActionList title="还在路上的愿望" items={report.activeWishes.map((wish) => wish.title)} />
        <ActionList title="建议补全的事件" items={report.incompleteEvents.map((event) => `${event.title}：补${event.linkedPhotoIds.length ? "日记" : "照片"}`)} />
      </div>
    </section>
  );
}

function ActionList({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="action-list">
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {items.map((item) => <li key={item}>{item}</li>)}
        </ul>
      ) : (
        <p>暂时没有待处理项。</p>
      )}
    </article>
  );
}

function StudioPanel({
  events,
  onEventDelete,
  onOpenRecord
}: {
  events: MemoryEvent[];
  onEventDelete: (eventId: string) => void;
  onOpenRecord: () => void;
}) {
  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Room Studio" title="事件管理">
        后台不再像数据库表单，优先围绕事件做管理。
      </SectionHeader>
      <button type="button" onClick={onOpenRecord}>新建记录信号</button>
      <div className="event-admin-list">
        {events.length ? (
          events.map((event) => (
            <article key={event.id}>
              <div>
                <span>{formatDate(event.date)} · {eventKindLabels[event.kind]} · {getEventCity(event)}</span>
                <strong>{event.title}</strong>
                <p>{event.summary}</p>
              </div>
              <button type="button" onClick={() => onEventDelete(event.id)}>删除</button>
            </article>
          ))
        ) : (
          <EmptyState title="暂无事件">先创建一条记录信号。</EmptyState>
        )}
      </div>
    </section>
  );
}

function SettingsPanel({ config, onSettingsSave }: { config: CoupleConfig; onSettingsSave: (config: CoupleConfig) => void }) {
  const [draft, setDraft] = useState(config);

  return (
    <form
      className="workspace-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onSettingsSave(draft);
      }}
    >
      <SectionHeader eyebrow="Settings" title="站点设置" />
      <div className="form-grid">
        <Field label="空间名称" value={draft.coupleName} onChange={(value) => setDraft({ ...draft, coupleName: value })} />
        <Field label="访问暗号" type="password" value={draft.password} onChange={(value) => setDraft({ ...draft, password: value })} />
        <Field label="开始日期" type="date" value={draft.startDate} onChange={(value) => setDraft({ ...draft, startDate: value })} />
        <Field label="首页背景图" value={draft.heroImage} onChange={(value) => setDraft({ ...draft, heroImage: value })} />
      </div>
      <Field label="首页标题" value={draft.heroTitle} onChange={(value) => setDraft({ ...draft, heroTitle: value })} />
      <TextArea label="首页副标题" value={draft.heroSubtitle} onChange={(value) => setDraft({ ...draft, heroSubtitle: value })} />
      <button type="submit">
        <ShieldCheck size={17} />
        保存设置
      </button>
    </form>
  );
}

function DataPanel({
  content,
  syncStatus,
  onImport,
  onReset
}: {
  content: CoupleContent;
  syncStatus: ContentStoreStatus;
  onImport: (raw: string) => void;
  onReset: () => void;
}) {
  const [buffer, setBuffer] = useState("");

  return (
    <section className="workspace-panel">
      <SectionHeader eyebrow="Backup" title="导入导出和同步状态">
        {syncStatus.message}
      </SectionHeader>
      <div className={syncStatus.ok ? "sync-banner" : "sync-banner is-warning"}>
        <strong>{syncStatus.mode === "supabase" ? "Supabase" : "LocalStorage"}</strong>
        <span>{syncStatus.updatedAt ? new Date(syncStatus.updatedAt).toLocaleString("zh-CN") : "等待同步"}</span>
      </div>
      <div className="button-row">
        <button type="button" onClick={() => setBuffer(JSON.stringify(content, null, 2))}>
          <Download size={17} />
          导出 JSON
        </button>
        <button type="button" onClick={() => onImport(buffer)}>
          <Upload size={17} />
          导入 JSON
        </button>
        <button type="button" onClick={onReset}>
          <RefreshCcw size={17} />
          恢复示例
        </button>
        <button type="button" onClick={() => setBuffer("")}>
          <Save size={17} />
          清空文本
        </button>
      </div>
      <textarea
        className="json-area"
        value={buffer}
        placeholder="导出的 JSON 会出现在这里，也可以粘贴旧版本备份后点击导入。"
        onChange={(event) => setBuffer(event.target.value)}
      />
    </section>
  );
}
