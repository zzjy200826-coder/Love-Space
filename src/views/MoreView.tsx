import { useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowRight,
  Camera,
  CheckCircle2,
  Database,
  Download,
  FileText,
  ImagePlus,
  Inbox,
  AlertTriangle,
  History,
  KeyRound,
  LayoutDashboard,
  Link2Off,
  LockKeyhole,
  MessageSquareText,
  Mic,
  Plus,
  RefreshCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UsersRound
} from "lucide-react";
import type { CoupleConfig, CoupleContent, MaterialInboxItem, MaterialInboxKind, MemoryEvent } from "../content";
import {
  createBackupSnapshot,
  loadBackupSnapshots,
  removeBackupSnapshot,
  type BackupSnapshot,
  type ContentStoreStatus
} from "../storage";
import { aiEngine, aiFallbacks, type AiIncompleteReminder, type AiPhotoSelection, type OrganizerSuggestion } from "../aiEngine";
import { buildCleanReport, buildPermissionLayers, type CleanReport, type PermissionLayer } from "../collaboration";
import { buildActionableReport, eventKindLabels, formatDate, getEventCity } from "../domain";
import { useAiResult } from "../hooks/useAiResult";
import { EmptyState, Field, SectionHeader, Tag, TextArea } from "../components/Primitives";
import { chooseNativePhoto, isNativeApp, takeNativePhoto, type NativeImageAsset } from "../mobileRuntime";

type MaterialInboxDraft = Omit<MaterialInboxItem, "id" | "createdAt" | "status">;

const materialKindLabels: Record<MaterialInboxKind, string> = {
  text: "文字",
  photo: "照片",
  screenshot: "截图",
  voice: "语音"
};

export function MoreView({
  content,
  syncStatus,
  onSettingsSave,
  onImport,
  onReset,
  onEventDelete,
  onOpenRecord,
  onInboxAdd,
  onInboxRemove,
  onInboxDraft,
  onAdminOpen
}: {
  content: CoupleContent;
  syncStatus: ContentStoreStatus;
  onSettingsSave: (config: CoupleConfig) => void;
  onImport: (raw: string) => void;
  onReset: () => void;
  onEventDelete: (eventId: string) => void;
  onOpenRecord: () => void;
  onInboxAdd: (draft: MaterialInboxDraft, openAsRecord?: boolean) => void;
  onInboxRemove: (id: string) => void;
  onInboxDraft: (item: MaterialInboxItem) => void;
  onAdminOpen?: () => void;
}) {
  const [tab, setTab] = useState<"couple" | "pro" | "report" | "studio" | "safe" | "settings" | "data">("couple");
  const report = useMemo(() => buildActionableReport(content), [content]);
  const organizerSuggestions = useAiResult(
    () => aiEngine.clean.organizerSuggestions(content),
    aiFallbacks.clean.organizerSuggestions(content),
    [content],
    450
  );
  const photoSelection = useAiResult(
    () => aiEngine.recommend.photoSet(content),
    aiFallbacks.recommend.photoSet(content),
    [content],
    450
  );
  const incompleteReminders = useAiResult(
    () => aiEngine.clean.incompleteReminders(content),
    aiFallbacks.clean.incompleteReminders(content),
    [content],
    450
  );
  const permissionLayers = useMemo(() => buildPermissionLayers(content), [content]);
  const cleanReport = useMemo(() => buildCleanReport(content), [content]);
  const bindingLabel = content.config.bindingStatus === "paired" ? "已绑定" : content.config.bindingStatus === "inviting" ? "邀请中" : "单人试用";
  const tierLabel = content.config.subscriptionTier === "pro" ? "Pro" : "Free";
  const tabItems = [
    { key: "couple", label: "情侣绑定", icon: UsersRound },
    { key: "pro", label: "会员", icon: Sparkles },
    { key: "report", label: "整理助手", icon: FileText },
    { key: "studio", label: "素材篮", icon: Archive },
    { key: "safe", label: "隐私安全", icon: ShieldCheck },
    { key: "settings", label: "设置", icon: Settings },
    { key: "data", label: "数据", icon: Database }
  ] as const;

  return (
    <div className="view-stack more-room space-directory">
      <header className="directory-cover">
        <div className="directory-cover__title">
          <h1>我的空间</h1>
          <p>{content.config.coupleName}</p>
          <a
            className="directory-cover__admin"
            href="/admin"
            onClick={(event) => {
              if (!onAdminOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onAdminOpen();
            }}
          >
            <LayoutDashboard size={16} aria-hidden="true" />
            管理后台
          </a>
        </div>
        <dl className="directory-cover__ledger">
          <div><dt>绑定状态</dt><dd>{bindingLabel}</dd></div>
          <div><dt>空间 ID</dt><dd>{content.config.coupleSpaceId?.slice(-6).toUpperCase() || "LOCAL"}</dd></div>
          <div><dt>隐私锁</dt><dd>{content.config.privacyLockEnabled === false ? "关闭" : "开启"}</dd></div>
          <div><dt>会员</dt><dd>{tierLabel}</dd></div>
        </dl>
      </header>

      <div className="directory-layout">
        <nav className="directory-index" aria-label="空间目录">
          {tabItems.map(({ key, label, icon: Icon }) => (
            <button
              id={`directory-tab-${key}`}
              aria-current={tab === key ? "true" : undefined}
              aria-controls="space-directory-page"
              key={key}
              type="button"
              onClick={() => setTab(key)}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          ))}
        </nav>

        <section className="organizer-room directory-page" id="space-directory-page" aria-labelledby={`directory-tab-${tab}`} key={tab}>
          {tab === "couple" ? <CoupleBindingPanel content={content} syncStatus={syncStatus} /> : null}
          {tab === "pro" ? <MembershipPanel content={content} syncStatus={syncStatus} /> : null}
          {tab === "report" ? <ReportPanel content={content} report={report} organizerSuggestions={organizerSuggestions} /> : null}
          {tab === "studio" ? (
            <StudioPanel
              content={content}
              suggestions={organizerSuggestions}
              photoSelection={photoSelection}
              incompleteReminders={incompleteReminders}
              cleanReport={cleanReport}
              onEventDelete={onEventDelete}
              onOpenRecord={onOpenRecord}
              onInboxAdd={onInboxAdd}
              onInboxRemove={onInboxRemove}
              onInboxDraft={onInboxDraft}
            />
          ) : null}
          {tab === "safe" ? <SafetyPanel layers={permissionLayers} cleanReport={cleanReport} /> : null}
          {tab === "settings" ? <SettingsPanel config={content.config} onSettingsSave={onSettingsSave} /> : null}
          {tab === "data" ? <DataPanel content={content} syncStatus={syncStatus} onImport={onImport} onReset={onReset} /> : null}
        </section>
      </div>
    </div>
  );
}

function ReportPanel({
  content,
  report,
  organizerSuggestions
}: {
  content: CoupleContent;
  report: ReturnType<typeof buildActionableReport>;
  organizerSuggestions: OrganizerSuggestion[];
}) {
  const [suggestions, setSuggestions] = useState<OrganizerSuggestion[]>([]);
  const [isThinking, setIsThinking] = useState(false);

  const generateSuggestions = async () => {
    setIsThinking(true);
    try {
      setSuggestions(organizerSuggestions);
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <section className="workspace-panel report-desk-panel">
      <SectionHeader title={`${report.month} 月度整理单`}>
        回看这个月的记录和待整理的素材。
      </SectionHeader>
      <div className="ai-organizer-callout">
        <div>
          <Sparkles size={18} />
          <span>整理建议</span>
          <strong>扫描缺口、待回应和可归档素材，给出下一步建议。</strong>
        </div>
        <button type="button" onClick={generateSuggestions} disabled={isThinking}>
          <Sparkles size={17} />
          {isThinking ? "整理中" : "整理一遍房间"}
        </button>
      </div>
      {suggestions.length ? <AiOrganizerBoard suggestions={suggestions} /> : null}
      <div className="report-desk">
        <article className="report-paper">
          <span>MONTHLY NOTE</span>
          <p>{report.draft}</p>
          <div className="tag-row">
            {report.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
            {report.moodWords.map((word) => <Tag key={word}>{word}</Tag>)}
            {report.cities.map((city) => <Tag key={city}>{city}</Tag>)}
          </div>
        </article>
        <div className="report-actions-grid pinboard-grid">
          <ActionList title="待回应信件" items={report.openLetters.map((letter) => `${letter.author}：${letter.body.slice(0, 24)}`)} />
          <ActionList title="还在路上的愿望" items={report.activeWishes.map((wish) => wish.title)} />
          <ActionList title="建议补全的事件" items={report.incompleteEvents.map((event) => `${event.title}：补${event.linkedPhotoIds.length ? "日记" : "照片"}`)} />
        </div>
      </div>
    </section>
  );
}

function AiOrganizerBoard({ suggestions }: { suggestions: OrganizerSuggestion[] }) {
  return (
    <div className="ai-organizer-board">
      {suggestions.map((item) => (
        <article className={`ai-suggestion-card ai-suggestion-card--${item.tone}`} key={item.id}>
          <span>{item.title}</span>
          <p>{item.body}</p>
          <strong>{item.action}</strong>
        </article>
      ))}
    </div>
  );
}

function ActionList({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="action-list drawer-note">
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

function CoupleBindingPanel({
  content,
  syncStatus
}: {
  content: CoupleContent;
  syncStatus: ContentStoreStatus;
}) {
  const [copyState, setCopyState] = useState("复制邀请链接");
  const config = content.config;
  const coupleSpaceId = config.coupleSpaceId ?? "local-love-space";
  const inviteCode = config.inviteCode ?? "LOVE-0000";
  const inviteLink = `https://love-space.app/invite/${inviteCode.toLowerCase()}?space=${encodeURIComponent(coupleSpaceId)}`;
  const statusLabel = config.bindingStatus === "paired" ? "已绑定" : config.bindingStatus === "inviting" ? "邀请中" : "单人试用";
  const steps = [
    "创建情侣空间",
    "填写昵称、恋爱开始日和关系称呼",
    "生成邀请码、二维码或链接",
    "对方加入并完成确认",
    "双方确认后解锁共享空间",
    "内容归入各自的空间"
  ];

  const copyInvite = () => {
    if (!navigator.clipboard) {
      setCopyState("复制不可用");
      window.setTimeout(() => setCopyState("复制邀请链接"), 1600);
      return;
    }
    void navigator.clipboard.writeText(inviteLink).then(() => {
      setCopyState("已复制");
      window.setTimeout(() => setCopyState("复制邀请链接"), 1600);
    });
  };

  return (
    <section className="workspace-panel couple-binding-panel">
      <SectionHeader title="情侣绑定">查看当前空间和邀请信息。</SectionHeader>
      <div className="binding-grid">
        <article className="binding-status-card">
          <span>当前空间</span>
          <strong>{config.coupleName}</strong>
          <p>{config.myNickname ?? "我"} 和 {config.partnerNickname ?? "TA"} · {config.relationshipTitle ?? "恋人"} · {statusLabel}</p>
          <div>
            <small>{coupleSpaceId}</small>
            <em>{syncStatus.mode === "supabase" ? "云同步可用" : "本地试用"}</em>
          </div>
        </article>
        <article className="invite-card">
          <span>邀请码</span>
          <strong>{inviteCode}</strong>
          <p>{inviteLink}</p>
          <button type="button" onClick={copyInvite}>
            <KeyRound size={16} />
            {copyState}
          </button>
        </article>
      </div>
      <div className="binding-steps">
        {steps.map((step, index) => (
          <article key={step}>
            <span>{index + 1}</span>
            <strong>{step}</strong>
          </article>
        ))}
      </div>
      <div className="binding-policy-grid">
        <article>
          <Link2Off size={17} />
          <strong>解绑 / 换伴侣</strong>
          <p>解绑不应直接删除对方可见内容，先冻结共享写入，再让双方选择导出、保留或删除。</p>
        </article>
        <article>
          <Trash2 size={17} />
          <strong>一方删除账号</strong>
          <p>删除账号前，可以到「数据」导出一份备份。</p>
        </article>
        <article>
          <LockKeyhole size={17} />
          <strong>数据隔离</strong>
          <p>到「隐私安全」可以查看私密、共享和信箱各自的内容。</p>
        </article>
      </div>
    </section>
  );
}

function MembershipPanel({
  content,
  syncStatus
}: {
  content: CoupleContent;
  syncStatus: ContentStoreStatus;
}) {
  const freeFeatures = ["一个情侣空间", "基础记录与信箱", "少量照片 / 相册", "有限云同步或本地保存"];
  const proFeatures = ["双人云同步", "原图备份", "AI 周报 / 月报", "年度回忆书", "高级隐私锁", "无限信箱 / 时间胶囊", "PDF / 长图 / 纪念册导出", "多设备同步"];
  return (
    <section className="workspace-panel membership-panel">
      <SectionHeader title="空间会员">查看当前空间版本和进阶权益规划。</SectionHeader>
      <div className="plan-grid">
        <article className={content.config.subscriptionTier === "pro" ? "plan-card" : "plan-card is-current"}>
          <span>Free</span>
          <strong>基础使用</strong>
          <ul>
            {freeFeatures.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
          <em>{content.config.subscriptionTier === "pro" ? "可作为降级方案" : "当前版本"}</em>
        </article>
        <article className={content.config.subscriptionTier === "pro" ? "plan-card is-current is-pro" : "plan-card is-pro"}>
          <span>Pro</span>
          <strong>进阶空间</strong>
          <ul>
            {proFeatures.map((feature) => <li key={feature}>{feature}</li>)}
          </ul>
          <em>{syncStatus.mode === "supabase" ? "云同步已具备接入条件" : "接入 Supabase 后可开放"}</em>
        </article>
      </div>
    </section>
  );
}

function StudioPanel({
  content,
  suggestions,
  photoSelection,
  incompleteReminders,
  cleanReport,
  onEventDelete,
  onOpenRecord,
  onInboxAdd,
  onInboxRemove,
  onInboxDraft
}: {
  content: CoupleContent;
  suggestions: OrganizerSuggestion[];
  photoSelection: AiPhotoSelection;
  incompleteReminders: AiIncompleteReminder[];
  cleanReport: CleanReport;
  onEventDelete: (eventId: string) => void;
  onOpenRecord: () => void;
  onInboxAdd: (draft: MaterialInboxDraft, openAsRecord?: boolean) => void;
  onInboxRemove: (id: string) => void;
  onInboxDraft: (item: MaterialInboxItem) => void;
}) {
  const events = content.events;
  return (
    <section className="workspace-panel archive-drawer-panel">
      <SectionHeader title="素材与归档">
        收下待整理的素材，给回忆补上照片或日记。
      </SectionHeader>
      <button className="drawer-create-button" type="button" onClick={onOpenRecord}>
        <Plus size={17} />
        新建记录信号
      </button>
      <MaterialInboxPanel
        items={content.materialInbox}
        onInboxAdd={onInboxAdd}
        onInboxRemove={onInboxRemove}
        onInboxDraft={onInboxDraft}
      />
      <PhotoSelectorPanel selection={photoSelection} />
      <IncompleteReminderPanel reminders={incompleteReminders} />
      <CleanReportPanel report={cleanReport} compact />
      <section className="drawer-ai-shelf" aria-label="整理建议">
        <div>
          <Sparkles size={18} />
          <span>整理建议</span>
          <strong>先看缺口，再决定要补照片、日记还是回信。</strong>
        </div>
        <AiOrganizerBoard suggestions={suggestions.slice(0, 3)} />
      </section>
      <div className="event-admin-list archive-drawer-list">
        {events.length ? (
          events.map((event) => {
            const missing = [
              event.linkedPhotoIds.length ? "" : "照片",
              event.linkedJournalIds.length ? "" : "日记"
            ].filter(Boolean);

            return (
              <article className={missing.length ? "drawer-file needs-filing" : "drawer-file is-filed"} key={event.id}>
                <div className="drawer-file__index">
                  <span>{formatDate(event.date)}</span>
                  <strong>{eventKindLabels[event.kind]}</strong>
                </div>
                <div>
                  <span>{getEventCity(event)} · {missing.length ? `缺 ${missing.join("、")}` : "已归档"}</span>
                  <strong>{event.title}</strong>
                  <p>{event.summary}</p>
                </div>
                <button type="button" onClick={() => onEventDelete(event.id)}>
                  <Trash2 size={16} />
                  删除
                </button>
              </article>
            );
          })
        ) : (
          <EmptyState title="暂无事件">先创建一条记录信号。</EmptyState>
        )}
      </div>
    </section>
  );
}

function MaterialInboxPanel({
  items,
  onInboxAdd,
  onInboxRemove,
  onInboxDraft
}: {
  items: MaterialInboxItem[];
  onInboxAdd: (draft: MaterialInboxDraft, openAsRecord?: boolean) => void;
  onInboxRemove: (id: string) => void;
  onInboxDraft: (item: MaterialInboxItem) => void;
}) {
  const activeItems = items.filter((item) => item.status !== "archived");

  return (
    <section className="material-inbox-panel">
      <div className="material-inbox-head">
        <div>
          <Inbox size={18} />
          <span>Material Inbox</span>
          <strong>素材收件箱：所有碎片先放进待整理篮</strong>
        </div>
        <small>{activeItems.length} 条待整理</small>
      </div>
      <MaterialInboxComposer onInboxAdd={onInboxAdd} />
      <div className="material-inbox-list">
        {activeItems.length ? (
          activeItems.map((item) => (
            <MaterialInboxCard
              key={item.id}
              item={item}
              onInboxDraft={onInboxDraft}
              onInboxRemove={onInboxRemove}
            />
          ))
        ) : (
          <EmptyState title="待整理篮是空的">可以先上传照片、截图，或写一句还没来得及归档的话。</EmptyState>
        )}
      </div>
    </section>
  );
}

function MaterialInboxCard({
  item,
  onInboxDraft,
  onInboxRemove
}: {
  item: MaterialInboxItem;
  onInboxDraft: (item: MaterialInboxItem) => void;
  onInboxRemove: (id: string) => void;
}) {
  const Icon = getMaterialIcon(item.kind);

  return (
    <article className={`material-card material-card--${item.kind}`}>
      {item.fileUrl ? <img src={item.fileUrl} alt="" /> : null}
      <div>
        <span>
          <Icon size={15} />
          {materialKindLabels[item.kind]} · {formatDate(item.date)}
        </span>
        <strong>{item.title}</strong>
        <p>{item.body || item.transcript || "还没有文字说明，适合先补一句。 "}</p>
        <div className="tag-row">
          {item.tags.slice(0, 5).map((tag) => <Tag key={tag}>{tag}</Tag>)}
        </div>
        {item.kind === "screenshot" ? <ScreenshotAiNote item={item} /> : null}
        {item.kind === "voice" ? <VoiceAiNote item={item} /> : null}
      </div>
      <div className="material-actions">
        <button type="button" onClick={() => onInboxDraft(item)}>
          <Sparkles size={15} />
          草稿
        </button>
        <button type="button" onClick={() => onInboxRemove(item.id)}>
          <Trash2 size={15} />
          移除
        </button>
      </div>
    </article>
  );
}

function ScreenshotAiNote({ item }: { item: MaterialInboxItem }) {
  const screenshotAi = useAiResult(
    () => aiEngine.extract.screenshot(item),
    aiFallbacks.extract.screenshot(item),
    [item],
    450
  );
  return (
    <div className="material-ai-note">
      <b>截图线索</b>
      <small>{screenshotAi.title} · {screenshotAi.keywords.join("、")}</small>
    </div>
  );
}

function VoiceAiNote({ item }: { item: MaterialInboxItem }) {
  const voiceAi = useAiResult(
    () => aiEngine.extract.voiceDiary(item.transcript || item.body, item.date),
    aiFallbacks.extract.voiceDiary(item.transcript || item.body, item.date),
    [item],
    450
  );
  return (
    <div className="material-ai-note">
      <b>声音日记草稿</b>
      <small>{voiceAi.title} · {voiceAi.keywords.join("、")}</small>
    </div>
  );
}

function MaterialInboxComposer({ onInboxAdd }: { onInboxAdd: (draft: MaterialInboxDraft, openAsRecord?: boolean) => void }) {
  const [kind, setKind] = useState<MaterialInboxKind>("text");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [mimeType, setMimeType] = useState("");
  const date = new Date().toISOString().slice(0, 10);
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
    if (!file) return;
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

  const reset = () => {
    setTitle("");
    setBody("");
    setFileUrl("");
    setSourceName("");
    setMimeType("");
  };

  const buildDraft = (): MaterialInboxDraft => {
    const aiTitle = kind === "screenshot" ? screenshotAi.title : kind === "voice" ? voiceAi.title : "";
    const aiTags = kind === "screenshot" ? screenshotAi.keywords : kind === "voice" ? voiceAi.keywords : [];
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

  const submit = (openAsRecord: boolean) => {
    onInboxAdd(buildDraft(), openAsRecord);
    reset();
  };

  return (
    <div className="material-composer">
      <div className="material-type-row">
        {(Object.keys(materialKindLabels) as MaterialInboxKind[]).map((item) => {
          const Icon = getMaterialIcon(item);
          return (
            <button className={kind === item ? "is-active" : ""} key={item} type="button" onClick={() => setKind(item)}>
              <Icon size={15} />
              {materialKindLabels[item]}
            </button>
          );
        })}
      </div>
      <div className="form-grid">
        <Field label="素材标题" value={title} onChange={setTitle} />
        {(kind === "photo" || kind === "screenshot") ? (
          <label className="material-file-input">
            <ImagePlus size={16} />
            <span>{sourceName || "选择图片文件"}</span>
            <input type="file" accept="image/*" onChange={(event) => onFileChange(event.target.files?.[0] ?? null)} />
          </label>
        ) : null}
      </div>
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
      {fileUrl ? <img className="material-preview-image" src={fileUrl} alt="" /> : null}
      <TextArea
        label={kind === "voice" ? "声音日记转写" : kind === "screenshot" ? "截图关键词/对话摘录" : "素材内容"}
        value={body}
        onChange={setBody}
      />
      {kind === "screenshot" ? (
        <div className="material-ai-note">
          <b>截图线索</b>
          <small>{screenshotAi.title} · {screenshotAi.date} · {screenshotAi.keywords.join("、")}</small>
        </div>
      ) : null}
      {kind === "voice" ? (
        <div className="material-ai-note">
          <b>声音日记草稿</b>
          <small>{voiceAi.draftSeed}</small>
        </div>
      ) : null}
      <div className="material-composer-actions">
        <button type="button" onClick={() => submit(false)}>
          <Inbox size={16} />
          放入待整理篮
        </button>
        <button className="is-primary" type="button" onClick={() => submit(true)}>
          <Sparkles size={16} />
          直接生成草稿
        </button>
      </div>
    </div>
  );
}

function PhotoSelectorPanel({ selection }: { selection: AiPhotoSelection }) {
  const photos = [selection.cover, ...selection.polaroidWall].filter(Boolean);

  return (
    <section className="photo-selector-panel">
      <div className="material-inbox-head">
        <div>
          <Camera size={18} />
          <span>Photo Picker</span>
          <strong>照片选片师：封面、同组和拍立得墙</strong>
        </div>
        <small>{selection.certainty === "possible" ? "可能相关" : "推荐"}</small>
      </div>
      <p>{selection.reason}</p>
      <div className="photo-pick-grid">
        {photos.map((item, index) => item ? (
          <article key={`${item.photo.id}-${index}`}>
            <img src={item.photo.url} alt="" />
            <span>{index === 0 ? "封面候选" : "拍立得墙"}</span>
            <strong>{item.photo.title}</strong>
            <small>{item.reason}</small>
          </article>
        ) : null)}
      </div>
      {selection.group.length ? (
        <div className="photo-group-strip">
          {selection.group.slice(0, 6).map((item) => (
            <img src={item.photo.url} alt={item.photo.title} key={item.photo.id} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function IncompleteReminderPanel({ reminders }: { reminders: AiIncompleteReminder[] }) {
  return (
    <section className="incomplete-reminder-panel">
      <div className="material-inbox-head">
        <div>
          <CheckCircle2 size={18} />
          <span>Gentle Reminder</span>
          <strong>待补线索提醒</strong>
        </div>
      </div>
      <div className="incomplete-reminder-grid">
        {reminders.length ? reminders.slice(0, 4).map((item) => (
          <article key={`${item.title}-${item.body}`}>
            <span>{item.certainty === "possible" ? "可能相关" : "相关"}</span>
            <strong>{item.title}</strong>
            <p>{item.body}</p>
            <small>{item.action}</small>
          </article>
        )) : <p>暂时没有明显缺口，房间很清爽。</p>}
      </div>
    </section>
  );
}

function SafetyPanel({ layers, cleanReport }: { layers: PermissionLayer[]; cleanReport: CleanReport }) {
  const privacyFoundations = [
    {
      icon: LockKeyhole,
      title: "隐私锁",
      body: "再次进入空间需要暗号，后续可升级系统生物识别和敏感操作二次确认。"
    },
    {
      icon: ShieldCheck,
      title: "AI 只建议",
      body: "截图、语音和照片整理只能生成草稿，不能自动发布到对方可见空间。"
    },
    {
      icon: Download,
      title: "导出与删除",
      body: "账号删除、空间删除、单方退出都要支持导出和删除进度可追踪。"
    }
  ];

  return (
    <section className="workspace-panel safety-room-panel">
      <SectionHeader title="隐私与安全">查看哪些记录仅自己可见、已经共享或留在信箱。</SectionHeader>
      <div className="privacy-foundation-grid">
        {privacyFoundations.map(({ icon: Icon, title, body }) => (
          <article key={title}>
            <Icon size={18} />
            <strong>{title}</strong>
            <p>{body}</p>
          </article>
        ))}
      </div>
      <div className="permission-layer-grid">
        {layers.map((layer) => (
          <PermissionLayerCard key={layer.id} layer={layer} />
        ))}
      </div>
      <CleanReportPanel report={cleanReport} />
    </section>
  );
}

function PermissionLayerCard({ layer }: { layer: PermissionLayer }) {
  const Icon = layer.tone === "private" ? LockKeyhole : layer.tone === "letter" ? KeyRound : UsersRound;
  return (
    <article className={`permission-layer permission-layer--${layer.tone}`}>
      <header>
        <Icon size={18} />
        <span>{layer.subtitle}</span>
        <strong>{layer.title}</strong>
        <em>{layer.count} 条</em>
      </header>
      <p>{layer.description}</p>
      <div className="permission-layer__list">
        {layer.items.length ? layer.items.map((item) => (
          <div key={item.id}>
            <strong>{item.title}</strong>
            <small>{item.meta}</small>
            <p>{item.body}</p>
          </div>
        )) : <small>这一层暂时很干净。</small>}
      </div>
    </article>
  );
}

function CleanReportPanel({ report, compact = false }: { report: CleanReport; compact?: boolean }) {
  const visibleIssues = compact ? report.issues.slice(0, 3) : report.issues;
  return (
    <section className={compact ? "clean-report-panel is-compact" : "clean-report-panel"}>
      <div className="clean-report-meter">
        <div>
          <AlertTriangle size={18} />
          <span>数据清洁管家</span>
          <strong>{report.score}</strong>
        </div>
        <p>{report.totalIssues ? `发现 ${report.totalIssues} 个需要人工确认的整理点。` : "没有发现明显断点，房间很清爽。"}</p>
      </div>
      <div className="clean-issue-grid">
        {visibleIssues.map((issue) => (
          <article className={`clean-issue clean-issue--${issue.severity}`} key={issue.id}>
            <header>
              <Link2Off size={16} />
              <span>{issue.title}</span>
              <strong>{issue.count}</strong>
            </header>
            <p>{issue.body}</p>
            <small>{issue.action}</small>
            {!compact && issue.items.length ? (
              <ul>
                {issue.items.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    <b>{item.title}</b>
                    <span>{item.meta}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}

function getMaterialIcon(kind: MaterialInboxKind) {
  if (kind === "photo") return Camera;
  if (kind === "screenshot") return ImagePlus;
  if (kind === "voice") return Mic;
  return MessageSquareText;
}

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export function SettingsPanel({ config, onSettingsSave }: { config: CoupleConfig; onSettingsSave: (config: CoupleConfig) => void }) {
  const [draft, setDraft] = useState(config);
  const hosted = import.meta.env.MODE === "private" || import.meta.env.MODE === "pages";

  return (
    <form
      className="workspace-panel room-settings-panel"
      onSubmit={(event) => {
        event.preventDefault();
        onSettingsSave(draft);
      }}
    >
      <SectionHeader title="房间设置">{hosted ? "两位成员都能看到这里的设置。" : "编辑空间名称、访问暗号和首页陈列。"}</SectionHeader>
      <div className="settings-cabinet">
        <div className="settings-group">
          <span>情侣空间</span>
          <div className="form-grid">
            <Field label="空间名称" value={draft.coupleName} onChange={(value) => setDraft({ ...draft, coupleName: value })} />
            <Field label="我的昵称" value={draft.myNickname ?? ""} onChange={(value) => setDraft({ ...draft, myNickname: value })} />
            <Field label="TA 的昵称" value={draft.partnerNickname ?? ""} onChange={(value) => setDraft({ ...draft, partnerNickname: value })} />
            <Field label="关系称呼" value={draft.relationshipTitle ?? ""} onChange={(value) => setDraft({ ...draft, relationshipTitle: value })} />
            <Field label="开始日期" type="date" value={draft.startDate} onChange={(value) => setDraft({ ...draft, startDate: value })} />
            {!hosted ? <Field label="访问暗号" type="password" value={draft.password} onChange={(value) => setDraft({ ...draft, password: value })} /> : null}
          </div>
        </div>
        {!hosted ? <div className="settings-group">
          <span>绑定信息</span>
          <div className="form-grid">
            <Field label="空间 ID" value={draft.coupleSpaceId ?? ""} onChange={(value) => setDraft({ ...draft, coupleSpaceId: value })} />
            <Field label="邀请码" value={draft.inviteCode ?? ""} onChange={(value) => setDraft({ ...draft, inviteCode: value })} />
          </div>
        </div> : null}
        <div className="settings-group">
          <span>首页陈列</span>
        {!hosted ? <div className="form-grid">
          <Field label="首页背景图" value={draft.heroImage} onChange={(value) => setDraft({ ...draft, heroImage: value })} />
        </div> : null}
        <Field label="首页标题" value={draft.heroTitle} onChange={(value) => setDraft({ ...draft, heroTitle: value })} />
        <TextArea label="首页副标题" value={draft.heroSubtitle} onChange={(value) => setDraft({ ...draft, heroSubtitle: value })} />
        </div>
      </div>
      <div className="settings-footer">
        <div className="settings-note">
          <ShieldCheck size={18} />
          <span>这些设置只影响展示，不会改动归档内容。</span>
        </div>
        <button className="settings-save-button" type="submit">
          <ShieldCheck size={17} />
          保存房间
        </button>
      </div>
    </form>
  );
}

export function DataPanel({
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
  const [isReadingBackup, setIsReadingBackup] = useState(false);
  const [backupReadError, setBackupReadError] = useState("");
  const backupInputRef = useRef<HTMLInputElement>(null);
  const hosted = syncStatus.mode === "hosted";
  const [snapshots, setSnapshots] = useState<BackupSnapshot[]>(() => hosted ? [] : loadBackupSnapshots());

  const refreshSnapshots = () => setSnapshots(loadBackupSnapshots());

  const exportJson = () => {
    setBuffer(JSON.stringify(content, null, 2));
  };

  const downloadJson = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(content)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "love-space-local-backup.json";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importJsonFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setBackupReadError("");
    if (file.size > 128 * 1024 * 1024) {
      setBackupReadError("JSON 备份文件不能超过 128 MiB。");
      return;
    }

    setIsReadingBackup(true);
    let raw: string;
    try {
      raw = await file.text();
    } catch {
      setBackupReadError("无法读取备份文件，请重新选择。");
      return;
    } finally {
      setIsReadingBackup(false);
    }

    if (input.isConnected) onImport(raw);
  };

  const createSnapshot = () => {
    createBackupSnapshot(content);
    refreshSnapshots();
  };

  const restoreSnapshot = (snapshot: BackupSnapshot) => {
    const raw = JSON.stringify(snapshot.content, null, 2);
    setBuffer(raw);
    onImport(raw);
  };

  const deleteSnapshot = (id: string) => {
    removeBackupSnapshot(id);
    refreshSnapshots();
  };

  return (
    <section className="workspace-panel vault-panel">
      <SectionHeader title="数据与备份">
        {syncStatus.message}
      </SectionHeader>
      {hosted ? (
        <p>共享库仅供已登录的两位成员使用。导出的 JSON 记录引用云端原图，完整备份由服务器保管。</p>
      ) : (
      <div className="vault-mode-grid">
        <article>
          <Database size={18} />
          <span>本地 JSON</span>
          <strong>{content.events.length} 事件</strong>
          <p>当前浏览器保存完整内容，可随时导出。</p>
        </article>
        <article>
          <Upload size={18} />
          <span>云端同步</span>
          <strong>{syncStatus.mode === "supabase" ? "已接入" : "未启用"}</strong>
          <p>{syncStatus.mode === "supabase" ? "保存时会本地优先，再同步 Supabase。" : "配置 Supabase 环境变量后可升级云端快照。"}</p>
        </article>
        <article>
          <History size={18} />
          <span>版本回滚</span>
          <strong>{snapshots.length} 份</strong>
          <p>手动快照会保留最近 12 份。</p>
        </article>
        <article>
          <Trash2 size={18} />
          <span>删除流水线</span>
          <strong>待接入</strong>
          <p>账号删除、空间删除、媒体清理和 AI 派生数据需要统一追踪。</p>
        </article>
      </div>
      )}
      <div className={syncStatus.ok ? "sync-banner vault-status" : "sync-banner vault-status is-warning"}>
        <strong>{hosted ? "两人共享库" : syncStatus.mode === "supabase" ? "Supabase" : "LocalStorage"}</strong>
        <span>{syncStatus.updatedAt ? new Date(syncStatus.updatedAt).toLocaleString("zh-CN") : "等待同步"}</span>
      </div>
      <div className="button-row vault-actions">
        <button type="button" onClick={exportJson}>
          <Download size={17} />
          导出 JSON
        </button>
        {!hosted ? <button type="button" onClick={downloadJson}>
          <Download size={17} />
          下载 JSON
        </button> : null}
        {!hosted ? <button type="button" onClick={createSnapshot}>
          <History size={17} />
          创建快照
        </button> : null}
        <button type="button" onClick={() => onImport(buffer)} disabled={isReadingBackup}>
          <Upload size={17} />
          导入 JSON
        </button>
        <button type="button" onClick={() => backupInputRef.current?.click()} disabled={isReadingBackup}>
          <FileText size={17} />
          {isReadingBackup ? "正在读取备份…" : "从文件导入"}
        </button>
        {!hosted ? <button type="button" onClick={onReset}>
          <RefreshCcw size={17} />
          恢复示例
        </button> : null}
        <button type="button" onClick={() => setBuffer("")}>
          <Save size={17} />
          清空文本
        </button>
      </div>
      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        disabled={isReadingBackup}
        onChange={(event) => void importJsonFile(event.currentTarget)}
      />
      {backupReadError ? <p className="sync-banner is-warning" role="alert">{backupReadError}</p> : null}
      {!hosted ? <BackupSnapshotList snapshots={snapshots} onRestore={restoreSnapshot} onDelete={deleteSnapshot} /> : null}
      <textarea
        className="json-area vault-json"
        aria-label="数据备份 JSON"
        value={buffer}
        placeholder="导出的 JSON 会出现在这里，也可以粘贴旧版本备份后点击导入。"
        onChange={(event) => setBuffer(event.target.value)}
      />
    </section>
  );
}

function BackupSnapshotList({
  snapshots,
  onRestore,
  onDelete
}: {
  snapshots: BackupSnapshot[];
  onRestore: (snapshot: BackupSnapshot) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <section className="backup-timeline">
      <div className="material-inbox-head">
        <div>
          <History size={18} />
          <span>Backup Timeline</span>
          <strong>版本回滚只从这里手动触发</strong>
        </div>
        <small>{snapshots.length} 份快照</small>
      </div>
      {snapshots.length ? (
        <div className="backup-list">
          {snapshots.map((snapshot) => (
            <article key={snapshot.id}>
              <div>
                <span>{snapshot.title}</span>
                <strong>{snapshot.summary}</strong>
                <small>{new Date(snapshot.createdAt).toLocaleString("zh-CN")} · {snapshot.source === "auto" ? "自动" : "手动"}</small>
              </div>
              <button type="button" onClick={() => onRestore(snapshot)}>
                <RefreshCcw size={15} />
                回滚
              </button>
              <button type="button" onClick={() => onDelete(snapshot.id)}>
                <Trash2 size={15} />
                删除
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title="还没有快照">先点一次“创建快照”，保险柜就会保存当前版本。</EmptyState>
      )}
    </section>
  );
}
