-- The desk's deletion of a check-in's photo (20261214160000): the row
-- and a line in the log together; nothing for a caller who is not an
-- editor; nothing to say about a photo that is not there; and no client
-- able to call it.
--
--   0ede…0a  the photo's owner     0ede…0e  the desk
--   0ede…c1  the visit, with two photos (b1 the owner's, b2 the desk's)

insert into auth.users (id, email, raw_user_meta_data) values
 ('0ede0000-0000-0000-0000-00000000000a', 'dr-a@x.com', '{"handle":"drowner"}'),
 ('0ede0000-0000-0000-0000-00000000000e', 'anhlt1983@gmail.com', '{"handle":"drdesk"}')
on conflict (id) do nothing;
insert into public.places (id, slug, city_id, is_published, review_status, name_en, categories) values
 ('0ede0000-0000-0000-0000-0000000000a1', 'dr-cong', 'hanoi', true, 'approved', 'Cong Removal', '{cafes}');
insert into public.checkins (id, user_id, place_id, city_id, audience, note) values
 ('0ede0000-0000-0000-0000-0000000000c1', '0ede0000-0000-0000-0000-00000000000a', '0ede0000-0000-0000-0000-0000000000a1', 'hanoi', 'public', 'two of them');
insert into public.checkin_photos (id, checkin_id, user_id, uploaded_by, position, path, width, height, bytes) values
 ('0ede0000-0000-0000-0000-0000000000b1', '0ede0000-0000-0000-0000-0000000000c1', '0ede0000-0000-0000-0000-00000000000a', null, 1,
  '0ede0000-0000-0000-0000-00000000000a/0ede0000-0000-0000-0000-0000000000c1/0ede0000-0000-0000-0000-0000000000b1.jpg', 1200, 900, 1),
 ('0ede0000-0000-0000-0000-0000000000b2', '0ede0000-0000-0000-0000-0000000000c1', '0ede0000-0000-0000-0000-00000000000a',
  '0ede0000-0000-0000-0000-00000000000e', 2,
  '0ede0000-0000-0000-0000-00000000000a/0ede0000-0000-0000-0000-0000000000c1/0ede0000-0000-0000-0000-0000000000b2.jpg', 1200, 900, 1);
delete from public.moderation_log;

-- ── not an editor: refused, the photo stands, nothing written ──
do $$
declare why text := 'went through';
begin
  begin
    perform public.desk_remove_checkin_photo('0ede0000-0000-0000-0000-0000000000b1', '0ede0000-0000-0000-0000-00000000000a', 'dr-a@x.com');
  exception when insufficient_privilege then why := sqlerrm;
  end;
  assert why = 'not an editor', format('the owner''s email: %s', why);
  why := 'went through';
  begin
    perform public.desk_remove_checkin_photo('0ede0000-0000-0000-0000-0000000000b1', null, 'anhlt1983@gmail.com');
  exception when insufficient_privilege then why := sqlerrm;
  end;
  assert why = 'not an editor', format('nobody, with the desk''s email: %s', why);
  why := 'went through';
  begin
    perform public.desk_remove_checkin_photo('0ede0000-0000-0000-0000-0000000000b1', '0ede0000-0000-0000-0000-00000000000e', null);
  exception when insufficient_privilege then why := sqlerrm;
  end;
  assert why = 'not an editor', format('no email: %s', why);
  assert (select count(*) from public.checkin_photos where checkin_id = '0ede0000-0000-0000-0000-0000000000c1') = 2, 'a refused removal took a photo';
  assert (select count(*) from public.moderation_log) = 0, 'a refused removal wrote a line';
end $$;

-- ── the desk: the owner's own photo, gone, and said ──
do $$
declare path text; l record;
begin
  -- The email as GoTrue may hand it, not as `editors` keeps it.
  path := public.desk_remove_checkin_photo('0ede0000-0000-0000-0000-0000000000b1', '0ede0000-0000-0000-0000-00000000000e', 'AnhLT1983@gmail.com');
  assert path like '%/0ede0000-0000-0000-0000-0000000000b1.jpg', format('the path answered: %s', path);
  assert not exists (select 1 from public.checkin_photos where id = '0ede0000-0000-0000-0000-0000000000b1'), 'the row stands';
  select * into l from public.moderation_log;
  assert l.action = 'remove_checkin_photo' and l.actor = '0ede0000-0000-0000-0000-00000000000e'
     and l.actor_email = 'anhlt1983@gmail.com' and l.target_id = '0ede0000-0000-0000-0000-0000000000b1'
     and l.detail ->> 'owner' = '0ede0000-0000-0000-0000-00000000000a'
     and l.detail ->> 'checkin' = '0ede0000-0000-0000-0000-0000000000c1'
     and l.detail ->> 'path' = path and l.detail ->> 'uploaded_by' is null,
    format('the line says %s', row_to_json(l));
end $$;

-- ── one the desk attached: the same, and who attached it kept ──
do $$
declare path text;
begin
  path := public.desk_remove_checkin_photo('0ede0000-0000-0000-0000-0000000000b2', '0ede0000-0000-0000-0000-00000000000e', 'anhlt1983@gmail.com');
  assert path is not null, 'the desk''s own attachment was not found';
  assert (select detail ->> 'uploaded_by' from public.moderation_log where target_id = '0ede0000-0000-0000-0000-0000000000b2')
         = '0ede0000-0000-0000-0000-00000000000e', 'who attached it was not kept';
end $$;

-- ── a photo that is not there: null, and no line ──
do $$
begin
  assert public.desk_remove_checkin_photo('0ede0000-0000-0000-0000-0000000000b1', '0ede0000-0000-0000-0000-00000000000e', 'anhlt1983@gmail.com') is null,
    'a photo already gone was found';
  assert (select count(*) from public.moderation_log) = 2, 'a removal of nothing wrote a line';
end $$;

-- ── the Edge Function's, and no client's ──
do $$
begin
  assert not has_function_privilege('anon', 'public.desk_remove_checkin_photo(uuid, uuid, text)', 'execute'), 'anon may call it';
  assert not has_function_privilege('authenticated', 'public.desk_remove_checkin_photo(uuid, uuid, text)', 'execute'), 'a signed-in reader may call it';
end $$;

-- ── the older actions still fit the log ──
insert into public.moderation_log (actor, actor_email, action, target_id)
values ('0ede0000-0000-0000-0000-00000000000e', 'anhlt1983@gmail.com', 'hide_checkin_note', '0ede0000-0000-0000-0000-0000000000c1');

delete from public.moderation_log;
delete from public.checkins where id = '0ede0000-0000-0000-0000-0000000000c1';
delete from public.places where id = '0ede0000-0000-0000-0000-0000000000a1';

select 'the desk''s removal of a check-in photo: ok' as result;
