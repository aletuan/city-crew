-- video_previews: everyone reads, only the service role writes — and a
-- row can only be the shape the function makes.
--
-- The table says a copy of a video's cover exists (issue #1739). What is
-- worth pinning: a guest can read it, since a guest reads the check-ins
-- on a place's page; no client can plant, change or remove a row or a
-- file, since the picture a card draws comes from here; and the path is
-- the key, so a row cannot point a card at somebody else's file.

-- Supabase's default grants on `storage.objects`, so a refusal below is
-- the policy's and not a missing grant's.
grant usage on schema storage to rls_client, anon;
grant select, insert, update, delete on storage.objects to rls_client, anon;

-- ── what the catalog says ──────────────────────────────────────────
do $$
declare who text;
begin
  assert (select relrowsecurity from pg_class where oid = 'public.video_previews'::regclass),
    'video_previews has RLS off';
  assert (select array_agg(cmd::text) from pg_policies where schemaname = 'public' and tablename = 'video_previews') = array['SELECT'],
    'video_previews has a policy beyond its public read';

  select string_agg(a, ',') into who from unnest(array['anon', 'authenticated']) a
   where not has_table_privilege(a, 'public.video_previews', 'select');
  assert who is null, format('video_previews is not readable by: %s', who);

  select string_agg(a || ':' || p, ',') into who
    from unnest(array['anon', 'authenticated']) a, unnest(array['insert', 'update', 'delete', 'truncate']) p
   where has_table_privilege(a, 'public.video_previews', p);
  assert who is null, format('video_previews can be written by a client: %s', who);

  assert (select public and file_size_limit = 1048576 and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
            from storage.buckets where id = 'video-thumbs'),
    'the video-thumbs bucket is not public, or not capped at 1 MB of three image types';
  assert (select array_agg(cmd::text) from pg_policies
           where schemaname = 'storage' and tablename = 'objects' and qual like '%video-thumbs%') = array['SELECT'],
    'video-thumbs has a storage policy beyond its public read';
end $$;

-- ── the shape of a row (as the service role, which RLS does not hold) ──
insert into public.video_previews (provider, video_id, title, path, width, height, bytes)
values ('tiktok', '7710571301353606408', '1 ngày thật ĐẬM lạt', 'tiktok/7710571301353606408.jpg', 960, 540, 19712);
insert into storage.objects (bucket_id, name) values ('video-thumbs', 'tiktok/7710571301353606408.jpg');

do $$
declare
  bad record;
  refused boolean;
begin
  for bad in
    select * from (values
      ('another service',        'youtube', '7710571301353606409', 'youtube/7710571301353606409.jpg', 20000),
      ('an id that is not one',  'tiktok',  '../../x',             'tiktok/../../x.jpg',              20000),
      ('a path off its key',     'tiktok',  '7710571301353606410', 'tiktok/7710571301353606408.jpg',  20000),
      ('a path outside its folder', 'tiktok', '7710571301353606411', 'avatars/7710571301353606411.jpg', 20000),
      ('a file that is not an image', 'tiktok', '7710571301353606412', 'tiktok/7710571301353606412.html', 20000),
      ('more than the bucket takes', 'tiktok', '7710571301353606413', 'tiktok/7710571301353606413.jpg', 1048577),
      ('an empty file',          'tiktok',  '7710571301353606414', 'tiktok/7710571301353606414.jpg',  0)
    ) as t(what, provider, video_id, path, bytes)
  loop
    refused := false;
    begin
      insert into public.video_previews (provider, video_id, path, bytes) values (bad.provider, bad.video_id, bad.path, bad.bytes);
    exception when check_violation or unique_violation then refused := true;
    end;
    assert refused, format('video_previews took %s', bad.what);
  end loop;

  -- One row a video.
  refused := false;
  begin
    insert into public.video_previews (provider, video_id, path, bytes)
    values ('tiktok', '7710571301353606408', 'tiktok/7710571301353606408.png', 20000);
  exception when unique_violation then refused := true;
  end;
  assert refused, 'video_previews took a second row for one video';

  -- A title is optional, and not empty when it is there.
  insert into public.video_previews (provider, video_id, path, bytes)
  values ('tiktok', '7710571301353606415', 'tiktok/7710571301353606415.webp', 20000);
  refused := false;
  begin
    update public.video_previews set title = '' where video_id = '7710571301353606415';
  exception when check_violation then refused := true;
  end;
  assert refused, 'video_previews took an empty title';
end $$;

-- ── a guest reads; nobody writes ───────────────────────────────────
set role anon;
do $$
declare n int; refused boolean;
begin
  select count(*) into n from public.video_previews where video_id = '7710571301353606408';
  assert n = 1, 'a guest cannot read a video preview';
  select count(*) into n from storage.objects where bucket_id = 'video-thumbs';
  assert n = 1, 'a guest cannot read a video thumb';

  refused := false;
  begin
    insert into public.video_previews (provider, video_id, path, bytes)
    values ('tiktok', '7710571301353606420', 'tiktok/7710571301353606420.jpg', 20000);
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'a guest planted a video preview';
end $$;
reset role;

set role rls_client;
do $$
declare n int; refused boolean;
begin
  select count(*) into n from public.video_previews;
  assert n = 2, format('a signed-in reader sees %s video previews, not the 2 there are', n);

  refused := false;
  begin
    insert into public.video_previews (provider, video_id, path, bytes)
    values ('tiktok', '7710571301353606421', 'tiktok/7710571301353606421.jpg', 20000);
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'a signed-in client planted a video preview';

  refused := false;
  begin
    update public.video_previews set title = 'mine now' where video_id = '7710571301353606408';
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'a signed-in client retitled a video preview';

  refused := false;
  begin
    delete from public.video_previews where video_id = '7710571301353606408';
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'a signed-in client removed a video preview';

  -- The file a card draws: no client may put one there, or swap it.
  refused := false;
  begin
    insert into storage.objects (bucket_id, name) values ('video-thumbs', 'tiktok/7710571301353606422.jpg');
  exception when insufficient_privilege then refused := true;
  end;
  assert refused, 'a signed-in client uploaded a video thumb';

  update storage.objects set metadata = '{"x":1}' where bucket_id = 'video-thumbs';
  get diagnostics n = row_count;
  assert n = 0, 'a signed-in client replaced a video thumb';

  delete from storage.objects where bucket_id = 'video-thumbs';
  get diagnostics n = row_count;
  assert n = 0, 'a signed-in client deleted a video thumb';
end $$;
reset role;
