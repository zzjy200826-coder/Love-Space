# Love Space 情侣私密记忆空间

Love Space 是一个本地优先的情侣私密空间。新版从“功能集合”重构为以 `MemoryEvent` 为中心的记忆产品：照片、日记、地图、信件、愿望和任务都会挂到同一个事件档案里。

## 核心体验

- 五个主入口：`今天`、`记忆`、`地图`、`互动`、`更多`
- `今天`：今日心情、快速写信、最近事件、纪念日和待处理提醒
- `记录信号`：一次创建事件，并可同时附加照片、日记、信件和愿望
- `记忆`：按事件浏览，可按类型、城市、标签和关键词筛选
- `地图`：按城市聚合事件，打开地点即可回到证据链
- `互动`：信箱线程、文字回复、已读/置顶、愿望三列计划、时间胶囊和双人任务
- `更多`：本地回忆报告、事件管理、站点设置、JSON 导入导出

## 数据模型

核心字段是：

```ts
type CoupleContent = {
  events: MemoryEvent[];
  photos: Photo[];
  journalEntries: JournalEntry[];
  albums: MemoryAlbum[];
  mailbox: MailboxLetter[];
  wishes: Wish[];
  quests: Quest[];
};
```

`MemoryEvent` 会保存 `linkedPhotoIds`、`linkedJournalIds`、`linkedAlbumIds`、`linkedMailboxIds`、`linkedWishIds` 和 `linkedQuestIds`。旧版 v6 数据会在首次读取时自动迁移到 `love-space-content-v7`，不会删除原照片、日记或相册内容。

## 本地运行

```bash
pnpm install
pnpm dev
```

打开：

```text
http://localhost:5188/
```

全新检出的项目以空白记录启动。本地体验页可留空暗号直接进入，再在设置中配置自己的暗号。

## 验证

```bash
pnpm lint
pnpm build
pnpm audit:ui
```

`audit:ui` 默认访问 `http://localhost:5188`，需要先启动开发服务器。可通过环境变量覆盖：

```bash
LOVE_SPACE_URL=http://localhost:5188 LOVE_SPACE_PASSWORD="<本地暗号>" pnpm audit:ui
```

## 手机 App / Android

项目已接入 Capacitor，可把当前 Web 功能同步到 Android App：

```bash
pnpm mobile:sync
pnpm mobile:android
pnpm mobile:android:build
```

手机 App 内不能依赖 Vite 的 DeepSeek 开发代理。正式安卓包需要配置：

```text
VITE_DEEPSEEK_PROXY_URL=https://your-domain.com/api/deepseek/chat
```

详细迁移说明、安卓功能验收清单和情侣绑定下一步见 `docs/MOBILE_APP_ANDROID.md`。

## 本地优先与 Supabase

默认使用浏览器 `localStorage`，即使没有 Supabase 配置也能完整使用。需要云端快照同步时，配置：

```text
VITE_ENABLE_SUPABASE=true
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_SUPABASE_SPACE_ID=default
```

同步是“本地优先”：保存时先写入当前浏览器，再尝试写入 Supabase；云端失败不会丢本地数据。详细建表和权限说明见 `docs/SUPABASE_UPGRADE.md`。

## 部署提醒

零预算托管可以使用 Cloudflare Pages 和 Supabase。运行 `pnpm build:pages`，生成包含同源接口的 `dist-pages`。两个成员账号、数据库权限和私有照片使用 [Cloudflare Pages + Supabase 部署配置](docs/PAGES_SUPABASE.md)。

正式共享站使用 Node、SQLite 和 HTTPS 反向代理。用 `pnpm build:private` 生成的 `dist-private` 与 `server/` 配套发布。部署、账户初始化和数据库备份见 [正式版部署](docs/PRIVATE_DEPLOYMENT.md)。

常规 `pnpm build` 产物面向本地。项目存在本地种子和照片时，构建会包含这些文件。发布托管网站请使用上面的部署构建。
