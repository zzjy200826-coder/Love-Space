# Supabase 本地优先同步方案

新版 Love Space 默认仍使用 `localStorage`。当 `VITE_ENABLE_SUPABASE=true` 且 URL/Anon Key 可用时，前端会把完整 `CoupleContent` 作为 JSON 快照同步到 Supabase。这样可以先稳定产品体验，再逐步拆成多表。

## 推荐快照表

```sql
create table love_space_snapshots (
  space_id text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now()
);

alter table love_space_snapshots enable row level security;
```

开发期只给登录用户读写：

```sql
create policy "love space read snapshot"
on love_space_snapshots
for select
to authenticated
using (true);

create policy "love space write snapshot"
on love_space_snapshots
for insert
to authenticated
with check (true);

create policy "love space update snapshot"
on love_space_snapshots
for update
to authenticated
using (true)
with check (true);

create policy "love space delete snapshot"
on love_space_snapshots
for delete
to authenticated
using (true);
```

如果暂时不接 Supabase Auth，也可以先在 Supabase 侧为 anon 做更严格的访问控制，例如只允许指定 `space_id`。正式使用不建议把私密数据暴露给匿名写策略。

## 环境变量

```text
VITE_ENABLE_SUPABASE=true
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=...
VITE_SUPABASE_SPACE_ID=default
```

`VITE_SUPABASE_SPACE_ID` 用来区分不同情侣空间或测试环境。

## 前端行为

- 启动时先读取本地 v7 内容，随后尝试从 Supabase 拉取快照。
- 拉取成功：规范化为 `CoupleContent` 并回写本地。
- 拉取失败：保留本地内容，并在“更多 / 数据”里展示同步失败原因。
- 保存时先写本地，再尝试 `upsert` 云端快照。
- 云端保存失败不会阻断用户操作。

## 长期拆表方向

当事件模型稳定后，可以把快照拆为：

- `memory_events`
- `photos`
- `journal_entries`
- `mailbox_letters`
- `mailbox_replies`
- `wishes`
- `quests`
- `time_capsules`

拆表时保留 `event_id` 外键。每张表都应开启 RLS，并限制到你们两个账号或同一个 `space_id`。图片如果不再使用 URL，可以迁移到 Supabase Storage，再把公开或签名 URL 写回 `Photo.url`。
