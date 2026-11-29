# Love Space 手机 App / Android 迁移说明

## 迁移目标

把现有 Vite + React 的 Love Space 功能完整包进 Capacitor Android App，不重写业务 UI，保证当前 Web 端已有的核心能力在安卓端都有入口：

- 首页：今日心情、纪念日、快速入口、3D/视觉主页。
- 记录信号：故事、信、愿望、照片四类记录，保存前可编辑。
- 记忆：事件档案、相册、照片墙、AI 策展、纪念日展厅、月度/年度导出。
- 地图：城市聚合、路线、地点回到事件证据链。
- 互动：信箱、文字回复、愿望、时间胶囊、双人任务、表达工作室。
- 后台：素材收件箱、隐私分层、备份、JSON 导入导出、站点设置、Supabase 快照同步。
- AI：Web 调试仍走 Vite 代理；手机 App 需要配置正式后端代理地址。

## 已接入的移动端能力

- Capacitor Android 工程：`android/`
- Android 构建配置：`capacitor.config.ts`
- 安卓原生插件：App、Camera、Filesystem、Keyboard、StatusBar
- 安卓返回键：优先关闭搜索/弹窗/详情，再回到首页，最后最小化 App
- 安卓拍照/相册：快速记录和后台素材收件箱都有“拍照 / 相册”入口
- 安全区域：状态栏、底部导航、键盘弹出时的布局避让
- PWA 元信息：manifest、theme color、安装图标

## AI 代理配置

手机 App 内不能依赖 Vite 的 `/api/deepseek/chat` 开发代理，也不能把 `DEEPSEEK_API_KEY` 打进 APK。

Web 开发默认：

```text
VITE_DEEPSEEK_PROXY_URL=
DEEPSEEK_API_KEY=...
```

安卓正式包必须配置真实 HTTPS 后端：

```text
VITE_DEEPSEEK_PROXY_URL=https://your-domain.com/api/deepseek/chat
```

这个后端接口保持和当前 Vite 代理一致：

```json
{
  "messages": [],
  "temperature": 0.35,
  "max_tokens": 3200,
  "response_format": { "type": "json_object" }
}
```

返回：

```json
{ "content": "{...json...}" }
```

## 安卓命令

```bash
pnpm install
pnpm mobile:sync
pnpm mobile:android
pnpm mobile:android:build
```

命令含义：

- `mobile:sync`：先构建 Web，再把 `dist/` 同步到 Android。
- `mobile:android`：同步后打开 Android Studio。
- `mobile:android:build`：同步后用 Gradle 生成 debug APK。

## Android 构建环境

Capacitor 8 生成的 Android 工程使用：

- `compileSdkVersion = 36`
- `targetSdkVersion = 36`
- Android Gradle Plugin `8.13.0`

本机需要 Android Studio / Android SDK，并使用 JDK 21。若命令行构建失败，优先在 Android Studio 里设置 Gradle JDK 为 21 或更高版本，然后重新运行：

```bash
pnpm mobile:android:build
```

国内网络下 Google Maven 可能超时，项目已提供 `android/gradle/init-mirrors.gradle`，`mobile:android:build` 会自动注入阿里云镜像。

## 功能验收清单

- [ ] Android App 可安装并打开，显示暗号页。
- [ ] 暗号 `<本地暗号>` 可进入主界面。
- [ ] 底部五个入口：首页、故事、地图、信箱、后台。
- [ ] 安卓返回键能关闭弹窗、详情、搜索，再回首页。
- [ ] 快速记录可新增文字素材。
- [ ] 快速记录可拍照并进入记录台。
- [ ] 快速记录可从相册选择图片。
- [ ] 后台素材收件箱可上传照片/截图。
- [ ] 信箱、愿望、胶囊、任务操作后能保存。
- [ ] JSON 导入导出和本地备份可用。
- [ ] 配置 `VITE_DEEPSEEK_PROXY_URL` 后，AI 搜索、记录草稿、截图/语音整理、策展、展厅等能力可用。
- [ ] 无 AI 后端时，界面仍使用本地 fallback，不阻塞核心记录功能。

## 情侣绑定的下一步

当前迁移保留现有“本地优先 + 可选 Supabase 快照”的能力。正式情侣绑定仍建议按 PRD 拆成独立后端规格：

- Supabase Auth / 手机号或邮箱登录
- `couple_spaces`
- `couple_members`
- `couple_invites`
- 私密/共享/信箱级 RLS
- Android 深链邀请：`lovespace://invite/:token`

这样做可以避免把“单机可用 App”和“正式双人账号系统”混在一次迁移里，降低数据丢失风险。
