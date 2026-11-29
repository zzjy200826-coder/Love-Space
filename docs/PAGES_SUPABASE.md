# Cloudflare Pages + Supabase 部署

Cloudflare Pages 提供 HTTPS 和同源接口。Supabase 管理账号、Postgres 版本记录和私有照片。两位成员各自用邮箱和密码登录，共享同一份回忆库。个人私密记录留在本地。

## 初始化 Supabase

1. 创建 [Supabase 免费项目](https://supabase.com/dashboard/new)。可用时选新加坡区。
2. 在 SQL Editor 执行 `supabase/migrations/202611290001_love_space_cloud.sql`。迁移创建专用表、版本检查函数和 `love-space-photos` 私有桶。
3. 在 Authentication → Sign In / Providers 关闭新用户自行注册和匿名登录，保留 Email。到 Authentication → Users 手动创建两个用户，按实际需要勾选 Auto Confirm User。
4. 在 SQL Editor 注册这两个用户的 UID。将示例值替换成 Authentication → Users 显示的实际 UID 和你们选择的称呼。仅两个槽位可授权。

```sql
insert into public.love_space_members (user_id, slot, display_name)
values
  ('<first-auth-uid>'::uuid, 1, '第一位成员'),
  ('<second-auth-uid>'::uuid, 2, '第二位成员');
```

API 登录使用 Supabase Publishable Key，与用户自己的会话令牌一起受 RLS 限制。项目的 Secret Key、service-role 和数据库密码均无需提供给 Pages。

## 发布到 Cloudflare

在项目根目录运行 `pnpm build:pages`。产物目录包含 Cloudflare 支持的单文件 Worker `_worker.js`，可以用 Pages 的 Direct Upload 从控制台上传整个目录，或者上传以 `index.html` 和 `_worker.js` 为根的 ZIP。

也可以用 Wrangler 发布。项目名用你自己的名称替换。保持 Cloudflare 与 Supabase 免费计划。

```sh
pnpm install --frozen-lockfile
pnpm build:pages
pnpm exec wrangler login
pnpm exec wrangler pages project create <project-name> --production-branch main
pnpm exec wrangler pages deploy dist-pages --project-name <project-name> --branch main
```

在项目 Settings → Variables and Secrets 的 Production 环境添加以下绑定，再部署一次使设置生效。域名以控制台分配的地址为准，末尾省略斜杠。可将这些绑定留空于 Preview 环境，避免预览接入正式库。

| 名称 | 值 |
| --- | --- |
| `SUPABASE_URL` | Supabase 项目 API URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase API Keys 页的 Publishable Key |
| `LOVE_SPACE_ORIGIN` | 完整的生产 HTTPS 来源，例如 `https://my-love-space.pages.dev` |

在 Cloudflare 项目 Runtime 选择 Fail closed。在 Supabase URL Configuration 设置相同 Site URL。发布后到 `/api/session` 确认响应是 JSON。

## 验收

先使用合成图。用两个独立浏览器分别登录，在一端保存一条记录并绑定照片，另一端刷新后查看。在匿名会话打开该图和 `/api/content`，预期均为 401。两台设备从同一版本并发编辑时，第二次保存应通知版本冲突并提供下载改动的入口。

正式站的 `dist-pages/` 只包含中性默认数据与界面资源。真实照片通过登录后的文件入口上传。已有本地备份的静态照片路径需要改为私有存储引用，个人私密记录继续留在本地。JSON 导出只包含照片引用。需要保管完整副本时同时导出数据库记录和私有桶文件。

[Cloudflare Pages Functions](https://developers.cloudflare.com/pages/functions/get-started/) · [Supabase 存储访问控制](https://supabase.com/docs/guides/storage/security/access-control)
