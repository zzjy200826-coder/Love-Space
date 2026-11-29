begin;

create table public.love_space_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  slot smallint not null unique check (slot in (1, 2)),
  display_name text not null check (
    char_length(btrim(display_name)) between 1 and 80
    and display_name !~ '[[:cntrl:]]'
  )
);

-- Provision after creating the two Auth accounts, using their UUIDs as the database administrator.
-- insert into public.love_space_members (user_id, slot, display_name)
-- values ('<auth-user-uuid-1>'::uuid, 1, '<display-name-1>'),
--        ('<auth-user-uuid-2>'::uuid, 2, '<display-name-2>');

create table public.love_space_snapshot (
  id smallint primary key default 1 check (id = 1),
  revision bigint not null default 0 check (revision >= 0),
  content jsonb check (content is null or jsonb_typeof(content) = 'object')
);

insert into public.love_space_snapshot (id) values (1);

alter table public.love_space_members enable row level security;
alter table public.love_space_snapshot enable row level security;

revoke all on table public.love_space_members, public.love_space_snapshot
from public, anon, authenticated, service_role;
grant select on table public.love_space_members, public.love_space_snapshot to authenticated;

create policy love_space_members_read_self
on public.love_space_members
for select to authenticated
using (user_id = (select auth.uid()));

create policy love_space_snapshot_read_members
on public.love_space_snapshot
for select to authenticated
using (
  exists (
    select 1 from public.love_space_members
    where user_id = (select auth.uid())
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'love-space-photos', 'love-space-photos', false, 12582912,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']
);

-- Scope the restrictive policies to this bucket so other bucket rules remain independent.
create policy love_space_bucket_admin_only
on storage.buckets as restrictive
for all to anon, authenticated
using (id is distinct from 'love-space-photos')
with check (id is distinct from 'love-space-photos');

create policy love_space_photos_no_anonymous_access
on storage.objects as restrictive
for all to anon
using (bucket_id is distinct from 'love-space-photos')
with check (bucket_id is distinct from 'love-space-photos');

create policy love_space_photos_member_keys
on storage.objects as restrictive
for all to authenticated
using (
  bucket_id is distinct from 'love-space-photos'
  or (
    name collate "C" ~ '^[A-Za-z0-9_-]{24}$'
    and exists (
      select 1 from public.love_space_members
      where user_id = (select auth.uid())
    )
  )
);

create policy love_space_photos_read_members
on storage.objects
for select to authenticated
using (bucket_id = 'love-space-photos');

create policy love_space_photos_insert_members
on storage.objects
for insert to authenticated
with check (bucket_id = 'love-space-photos');

create policy love_space_photos_no_update
on storage.objects as restrictive
for update to authenticated
using (bucket_id is distinct from 'love-space-photos')
with check (bucket_id is distinct from 'love-space-photos');

create policy love_space_photos_no_delete
on storage.objects as restrictive
for delete to authenticated
using (bucket_id is distinct from 'love-space-photos');

create function public.save_love_space_snapshot(expected_revision bigint, next_content jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  caller_id uuid := auth.uid();
  updated_revision bigint;
  field_name text;
  config jsonb;
  media_reference jsonb;
  media_url text;
  collection_fields constant text[] := array[
    'articles', 'journalEntries', 'memories', 'events', 'albums', 'photos',
    'materialInbox', 'messages', 'occasions', 'dailyMoods', 'mailbox', 'wishes',
    'timeCapsules', 'quests'
  ];
begin
  if caller_id is null or not exists (
    select 1 from public.love_space_members where user_id = caller_id
  ) then
    raise exception using errcode = '42501', message = 'Space membership is required.';
  end if;

  if expected_revision is null or expected_revision < 0
    or jsonb_typeof(next_content) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Expected a nonnegative revision and a content object.';
  end if;

  config := next_content -> 'config';
  if config is not null and jsonb_typeof(config) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Expected config to be an object.';
  end if;
  if config ? 'inviteCode' or (
    config ? 'password' and config -> 'password' is distinct from '""'::jsonb
  ) then
    raise exception using errcode = '22023', message = 'Remove legacy access credentials before saving.';
  end if;

  foreach field_name in array collection_fields loop
    if next_content ? field_name then
      if jsonb_typeof(next_content -> field_name) is distinct from 'array' then
        raise exception using errcode = '22023', message = 'Expected content collections to be arrays.';
      end if;
      if exists (
        select 1 from jsonb_array_elements(next_content -> field_name) as items(item)
        where jsonb_typeof(item) is distinct from 'object'
      ) then
        raise exception using errcode = '22023', message = 'Expected collection entries to be objects.';
      end if;
    end if;
  end loop;

  if jsonb_path_exists(next_content, '$.** ? (@.visibility == "private" || @.isPrivate == true)')
    or exists (
      select 1 from jsonb_array_elements(coalesce(next_content -> 'journalEntries', '[]'::jsonb)) as entries(entry)
      where entry ->> 'category' in ('mine', 'unsaid')
        and entry ->> 'visibility' is distinct from 'shared'
    ) then
    raise exception using errcode = '22023', message = 'Remove personal private records from the shared space.';
  end if;

  for media_reference in
    select distinct reference
    from (
      select config -> 'heroImage' as reference
      union all
      select item -> field.property
      from (values
        ('photos', 'url'), ('albums', 'coverUrl'), ('articles', 'cover'), ('memories', 'cover'),
        ('events', 'cover'), ('occasions', 'heroImage'), ('materialInbox', 'fileUrl')
      ) as field(collection, property)
      cross join lateral jsonb_array_elements(
        coalesce(next_content -> field.collection, '[]'::jsonb)
      ) as items(item)
    ) as references_used
    where reference is not null and reference not in ('null'::jsonb, '""'::jsonb)
  loop
    if jsonb_typeof(media_reference) is distinct from 'string' then
      raise exception using errcode = '22023', message = 'Expected a same-origin image reference.';
    end if;
    media_url := media_reference #>> '{}';
    if media_url = '/icons/love-space-icon.svg' then
      continue;
    end if;
    if media_url collate "C" !~ '^/api/photos/[A-Za-z0-9_-]{24}$' then
      raise exception using errcode = '22023', message = 'Upload images before saving the shared space.';
    end if;
    if not exists (
      select 1 from storage.objects
      where bucket_id = 'love-space-photos' and name = substring(media_url from 13)
    ) then
      raise exception using errcode = '22023', message = 'A referenced photo does not exist.';
    end if;
  end loop;

  update public.love_space_snapshot
  set content = next_content, revision = revision + 1
  where id = 1 and revision = expected_revision
    and exists (select 1 from public.love_space_members where user_id = caller_id)
  returning revision into updated_revision;

  return updated_revision;
end;
$function$;

revoke all on function public.save_love_space_snapshot(bigint, jsonb)
from public, anon, authenticated, service_role;
grant execute on function public.save_love_space_snapshot(bigint, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
