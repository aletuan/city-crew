-- video_preview_misses: the function's own, and nobody else's.
--
-- It holds which videos a paid service was asked about in vain. A client
-- that could write it could keep a video without its cover (a row dated
-- now) or have the service asked without end (rows removed); one that
-- could read it learns nothing much, and has no reason to.

do $$
declare who text;
begin
  assert (select relrowsecurity from pg_class where oid = 'public.video_preview_misses'::regclass),
    'video_preview_misses has RLS off';
  assert not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'video_preview_misses'),
    'video_preview_misses has a policy: it is the service role''s alone';

  select string_agg(a || ':' || p, ',') into who
    from unnest(array['anon', 'authenticated']) a, unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p
   where has_table_privilege(a, 'public.video_preview_misses', p);
  assert who is null, format('video_preview_misses is open to a client: %s', who);
end $$;

-- One row a video: a second failure moves the date and adds nothing.
insert into public.video_preview_misses (provider, video_id, last_at) values ('tiktok', '7705740762251627784', now() - interval '2 days');
insert into public.video_preview_misses (provider, video_id) values ('tiktok', '7705740762251627784')
  on conflict (provider, video_id) do update set last_at = excluded.last_at;
do $$
begin
  assert (select count(*) = 1 and bool_and(last_at > now() - interval '1 minute') from public.video_preview_misses),
    'a second miss for a video did not replace the first';
end $$;

-- Only the shapes the function writes.
do $$
begin
  begin
    insert into public.video_preview_misses (provider, video_id) values ('youtube', '7705740762251627784');
    raise exception 'a provider the function does not know was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.video_preview_misses (provider, video_id) values ('tiktok', '../x');
    raise exception 'an id that is not a number was accepted';
  exception when check_violation then null; end;
end $$;
