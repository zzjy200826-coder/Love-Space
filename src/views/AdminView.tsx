import { useLayoutEffect, useRef, useState } from "react";
import {
  Archive, ArrowLeft, ArrowRight, BookHeart, CalendarDays, Camera, Database,
  Heart, Images, LayoutDashboard, LockKeyhole, PenLine, Plus, Settings
} from "lucide-react";
import type { CoupleConfig, CoupleContent, Occasion } from "../content";
import { formatDate, type NextOccasion } from "../domain";
import type { ContentStoreStatus } from "../storage";
import { AdminOccasions, type AdminOccasionDraft } from "./AdminOccasions";
import { AdminRecords, type AdminEventPatch } from "./AdminRecords";
import { DataPanel, SettingsPanel } from "./MoreView";
import "./AdminView.css";

const sections = [
  { id: "overview", label: "总览", icon: LayoutDashboard },
  { id: "records", label: "回忆管理", icon: BookHeart },
  { id: "occasions", label: "纪念日", icon: CalendarDays },
  { id: "photos", label: "照片与相册", icon: Images },
  { id: "settings", label: "站点设置", icon: Settings },
  { id: "data", label: "数据与备份", icon: Database }
] as const;

type AdminSection = (typeof sections)[number]["id"];

export function AdminView({
  content, daysTogether, nextOccasion, syncStatus, onExit, onLock, onOpenRecord, onOpenPhotoRecord,
  onOpenArchive, onEventOpen, onEventSave, onEventVisibilityChange, onOccasionSave,
  onOccasionDelete, canDeleteOccasion, onSettingsSave, onImport, onReset
}: {
  content: CoupleContent;
  daysTogether: number;
  nextOccasion: NextOccasion | null;
  syncStatus: ContentStoreStatus;
  onExit: () => void;
  onLock: () => void;
  onOpenRecord: () => void;
  onOpenPhotoRecord: () => void;
  onOpenArchive: () => void;
  onEventOpen: (id: string) => void;
  onEventSave: (id: string, patch: AdminEventPatch) => void;
  onEventVisibilityChange: (id: string, visibility: "private" | "shared") => void;
  onOccasionSave: (draft: AdminOccasionDraft, id?: string) => void;
  onOccasionDelete: (id: string) => void;
  canDeleteOccasion: (occasion: Occasion) => boolean;
  onSettingsSave: (config: CoupleConfig) => void;
  onImport: (raw: string) => void;
  onReset: () => void;
}) {
  const [section, setSection] = useState<AdminSection>("overview");
  const [initialEventId, setInitialEventId] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTitle = useRef(true);

  useLayoutEffect(() => {
    if (!focusTitle.current) return;
    focusTitle.current = false;
    if (!initialEventId) heading.current?.focus();
  }, [section, initialEventId]);

  const currentSection = sections.find(({ id }) => id === section);
  const showSection = (id: AdminSection, eventId?: string) => {
    if (id === section && !eventId) return;
    focusTitle.current = true;
    setInitialEventId(eventId);
    setSection(id);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span aria-hidden="true"><Heart size={18} /></span>
          <div><strong>Love Space</strong><small>管理后台</small></div>
        </div>
        <nav className="admin-sidebar__nav" aria-label="后台菜单">
          {sections.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-current={section === id ? "page" : undefined} onClick={() => showSection(id)}>
              <Icon aria-hidden="true" size={17} /> <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="admin-sidebar__footer">
          <button type="button" onClick={onExit}><ArrowLeft aria-hidden="true" size={17} /> 返回空间</button>
          <button type="button" onClick={onLock}><LockKeyhole aria-hidden="true" size={17} /> 锁定空间</button>
        </div>
      </aside>

      <main className="admin-main" aria-labelledby="admin-page-title">
        <div className="admin-canvas">
          <header className="admin-top">
            <div>
              <p>{content.config.coupleName}</p>
              <h1 id="admin-page-title" ref={heading} tabIndex={-1}>{currentSection?.label}</h1>
            </div>
            {section === "overview" && <button className="admin-button is-primary" type="button" onClick={onOpenRecord}>
              <Plus size={17} aria-hidden="true" /> 新建记录
            </button>}
          </header>

          {section === "overview" && <AdminOverview content={content} daysTogether={daysTogether} nextOccasion={nextOccasion} showSection={showSection} onEventOpen={onEventOpen} />}
          {section === "records" && <AdminRecords events={content.events} initialEventId={initialEventId} onEventOpen={onEventOpen} onOpenRecord={onOpenRecord} onEventSave={onEventSave} onEventVisibilityChange={onEventVisibilityChange} />}
          {section === "occasions" && <AdminOccasions occasions={content.occasions} onSave={onOccasionSave} onDelete={onOccasionDelete} canDelete={canDeleteOccasion} />}
          {section === "photos" && <AdminPhotos content={content} onOpenArchive={onOpenArchive} onOpenPhotoRecord={onOpenPhotoRecord} />}
          {section === "settings" && <div className="admin-panel admin-existing space-directory"><section className="organizer-room directory-page"><SettingsPanel config={content.config} onSettingsSave={onSettingsSave} /></section></div>}
          {section === "data" && <div className="admin-panel admin-existing space-directory"><section className="organizer-room directory-page"><DataPanel content={content} syncStatus={syncStatus} onImport={onImport} onReset={onReset} /></section></div>}
        </div>
      </main>
    </div>
  );
}

function AdminOverview({ content, daysTogether, nextOccasion, showSection, onEventOpen }: {
  content: CoupleContent;
  daysTogether: number;
  nextOccasion: NextOccasion | null;
  showSection: (section: AdminSection, eventId?: string) => void;
  onEventOpen: (id: string) => void;
}) {
  const recent = [...content.events].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const sharedTotal = content.events.filter((event) => event.visibility !== "private").length;
  const stats = [
    { label: "在一起", value: `${daysTogether.toLocaleString("zh-CN")} 天`, icon: Heart, note: "从相伴纪念日起算" },
    { label: "回忆记录", value: content.events.length, icon: BookHeart, note: `${sharedTotal} 条双方可见` },
    { label: "纪念日", value: content.occasions.length, icon: CalendarDays, note: nextOccasion ? nextOccasion.occasion.title : "近期无提醒" },
    { label: "照片", value: content.photos.length, icon: Camera, note: `${content.albums.length} 本相册` }
  ];
  return (
    <div className="admin-overview">
      <dl className="admin-stats">
        {stats.map(({ label, value, icon: Icon, note }) => (
          <div key={label}>
            <dt><Icon size={17} aria-hidden="true" /> {label}</dt>
            <dd>{value}</dd>
            <dd className="admin-stats__note">{note}</dd>
          </div>
        ))}
      </dl>
      <section className="admin-panel" aria-labelledby="admin-recent-title">
        <header className="admin-panel__head">
          <h2 id="admin-recent-title">最近的回忆</h2>
          <button type="button" className="admin-button" onClick={() => showSection("records")}>全部回忆 <ArrowRight size={16} aria-hidden="true" /></button>
        </header>
        {recent.length ? <ul className="admin-recent">
          {recent.map((event) => (
            <li key={event.id}>
              <div>
                <strong>{event.title}</strong>
                <time dateTime={event.date}>{event.date.replaceAll("-", "/")}</time>
              </div>
              <div className="admin-row-actions">
                <button type="button" className="admin-button" onClick={() => onEventOpen(event.id)} aria-label={`查看 ${event.title}`}>查看</button>
                <button type="button" className="admin-button" onClick={() => showSection("records", event.id)} aria-label={`编辑 ${event.title}`}><PenLine size={15} aria-hidden="true" /> 编辑</button>
              </div>
            </li>
          ))}
        </ul> : <p className="admin-empty">写下第一条回忆后，会在这里看到它。</p>}
      </section>
      <section className="admin-panel" aria-labelledby="admin-next-title">
        <header className="admin-panel__head">
          <h2 id="admin-next-title">接下来的日子</h2>
          <button type="button" className="admin-button" onClick={() => showSection("occasions")}>管理纪念日 <ArrowRight size={16} aria-hidden="true" /></button>
        </header>
        {nextOccasion ? <div className="admin-next"><strong>{nextOccasion.occasion.title}</strong><time dateTime={nextOccasion.targetDate}>{formatDate(nextOccasion.targetDate)}</time><span>{nextOccasion.daysLeft === 0 ? "就在今天" : `还有 ${nextOccasion.daysLeft} 天`}</span></div> : <p className="admin-empty">近期没有待提醒的纪念日。</p>}
      </section>
    </div>
  );
}

function AdminPhotos({ content, onOpenArchive, onOpenPhotoRecord }: {
  content: CoupleContent;
  onOpenArchive: () => void;
  onOpenPhotoRecord: () => void;
}) {
  const albums = [...content.albums].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="admin-panel" aria-labelledby="admin-albums-title">
      <header className="admin-panel__head">
        <div><h2 id="admin-albums-title">相册</h2><p>{albums.length} 本相册 · {content.photos.length} 张照片</p></div>
        <div className="admin-row-actions">
          <button type="button" className="admin-button" onClick={onOpenArchive}><Archive size={16} aria-hidden="true" /> 打开相册档案</button>
          <button type="button" className="admin-button is-primary" onClick={onOpenPhotoRecord}><Plus size={16} aria-hidden="true" /> 添加照片</button>
        </div>
      </header>
      {albums.length ? <ul className="admin-albums">
        {albums.map((album) => (
          <li key={album.id}>
            {album.coverUrl && <img src={album.coverUrl} alt="" loading="lazy" decoding="async" />}
            <strong>{album.title}</strong>
            <span>{album.city} · {album.photoCount} 张</span>
          </li>
        ))}
      </ul> : <p className="admin-empty">暂无相册，可以先添加照片。</p>}
    </section>
  );
}
