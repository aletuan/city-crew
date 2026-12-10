-- A place at a glance (20261210120000): the three photographs after the
-- cover in the cover's own order, how many are visible, the two newest
-- guests' words by `place_guest_reviews`' rule, and every visit counted.
--
--   91…0a  Ann, public, words (newest)
--   91…0b  Bao, public, words
--   91…0c  Chi, public, words (oldest of the three)
--   91…0d  Dan, public, a photograph and no words
--   91…0e  Eve, friends-only words (not the reader's friend)
--   91…10  the reader

grant usage on schema public, storage to rls_client, anon;

insert into auth.users (id, email, raw_user_meta_data) values
 ('91a00000-0000-0000-0000-00000000000a', 'gl-a@x.com', '{"handle":"glann"}'),
 ('91a00000-0000-0000-0000-00000000000b', 'gl-b@x.com', '{"handle":"glbao"}'),
 ('91a00000-0000-0000-0000-00000000000c', 'gl-c@x.com', '{"handle":"glchi"}'),
 ('91a00000-0000-0000-0000-00000000000d', 'gl-d@x.com', '{"handle":"gldan"}'),
 ('91a00000-0000-0000-0000-00000000000e', 'gl-e@x.com', '{"handle":"gleve"}'),
 ('91a00000-0000-0000-0000-000000000010', 'gl-r@x.com', '{"handle":"glreader"}');
insert into public.places (id, slug, city_id, is_published, review_status, name_en, categories) values
 ('91a00000-0000-0000-0000-0000000000a1', 'gl-dom', 'hanoi', true, 'approved', 'Dom', '{cafes}'),
 ('91a00000-0000-0000-0000-0000000000a2', 'gl-bare', 'hanoi', true, 'approved', 'Bare', '{cafes}'),
 ('91a00000-0000-0000-0000-0000000000a3', 'gl-draft', 'hanoi', false, 'pending', 'Draft', '{cafes}');

-- Six photographs: the marked cover is not the lowest sort_order; one is
-- hidden; two tie on sort_order and the id breaks it.
insert into public.place_photos (id, place_id, photo_uri, sort_order, is_cover, is_hidden) values
 ('91a00000-0000-0000-0000-0000000000f1', '91a00000-0000-0000-0000-0000000000a1', 'u/one', 1, false, false),
 ('91a00000-0000-0000-0000-0000000000f2', '91a00000-0000-0000-0000-0000000000a1', 'u/cover', 5, true, false),
 ('91a00000-0000-0000-0000-0000000000f3', '91a00000-0000-0000-0000-0000000000a1', 'u/hidden', 0, false, true),
 ('91a00000-0000-0000-0000-0000000000f5', '91a00000-0000-0000-0000-0000000000a1', 'u/tie-b', 2, false, false),
 ('91a00000-0000-0000-0000-0000000000f4', '91a00000-0000-0000-0000-0000000000a1', 'u/tie-a', 2, false, false),
 ('91a00000-0000-0000-0000-0000000000f6', '91a00000-0000-0000-0000-0000000000a1', 'u/last', 9, false, false),
 ('91a00000-0000-0000-0000-0000000000f7', '91a00000-0000-0000-0000-0000000000a3', 'u/draft', 1, true, false);

insert into public.checkins (id, user_id, place_id, city_id, at, note, audience) values
 ('91a00000-0000-0000-0000-0000000000c1', '91a00000-0000-0000-0000-00000000000a', '91a00000-0000-0000-0000-0000000000a1', 'hanoi', '2026-12-08 03:00+00', 'Newest.', 'public'),
 ('91a00000-0000-0000-0000-0000000000c2', '91a00000-0000-0000-0000-00000000000b', '91a00000-0000-0000-0000-0000000000a1', 'hanoi', '2026-12-06 03:00+00', 'Middle.', 'public'),
 ('91a00000-0000-0000-0000-0000000000c3', '91a00000-0000-0000-0000-00000000000c', '91a00000-0000-0000-0000-0000000000a1', 'hanoi', '2026-12-05 03:00+00', 'Oldest.', 'public'),
 ('91a00000-0000-0000-0000-0000000000c4', '91a00000-0000-0000-0000-00000000000d', '91a00000-0000-0000-0000-0000000000a1', 'hanoi', '2026-12-07 03:00+00', null, 'public'),
 ('91a00000-0000-0000-0000-0000000000c5', '91a00000-0000-0000-0000-00000000000e', '91a00000-0000-0000-0000-0000000000a1', 'hanoi', '2026-12-09 03:00+00', 'For friends.', 'friends'),
 ('91a00000-0000-0000-0000-0000000000c6', '91a00000-0000-0000-0000-00000000000a', '91a00000-0000-0000-0000-0000000000a3', 'hanoi', '2026-12-09 03:00+00', 'Draft place.', 'public');
insert into public.checkin_photos (id, checkin_id, user_id, position, path, width, height, bytes) values
 ('91a00000-0000-0000-0000-000000000101', '91a00000-0000-0000-0000-0000000000c4', '91a00000-0000-0000-0000-00000000000d', 1,
  '91a00000-0000-0000-0000-00000000000d/91a00000-0000-0000-0000-0000000000c4/91a00000-0000-0000-0000-000000000101.jpg', 10, 10, 1);

-- One reader's answer, as "photos | photo_count | handle:note ; … | count | keys of a visit".
create function public._gl_read(as_user text, slug text) returns text
language plpgsql set search_path = public as $$
declare j jsonb; out text;
begin
  execute 'set local role ' || (case when as_user = '' then 'anon' else 'rls_client' end);
  perform set_config('test.uid', as_user, true);
  j := public.place_glance(slug);
  reset role;
  if j is null then return 'null'; end if;
  select coalesce((select string_agg(p ->> 'photo_uri', ',') from jsonb_array_elements(j -> 'photos') p), '')
      || ' | ' || (j ->> 'photo_count')
      || ' | ' || coalesce((select string_agg((v ->> 'handle') || ':' || (v ->> 'note'), ' ; ') from jsonb_array_elements(j -> 'visits') v), '')
      || ' | ' || (j ->> 'count')
      || ' | ' || coalesce((select string_agg(k, ',' order by k) from jsonb_object_keys(j -> 'visits' -> 0) k), '')
    into out;
  return out;
end $$;

do $$
declare
  r constant text := '91a00000-0000-0000-0000-000000000010';
  got text;
begin
  got := public._gl_read(r, 'gl-dom');
  assert got = 'u/one,u/tie-a,u/tie-b | 5 | glann:Newest. ; glbao:Middle. | 5 | avatar_url,day,full_name,handle,id,note,user_id',
    format('the three after the cover, the hidden one neither shown nor counted; the two newest with words, a photograph-only visit and a stranger''s friends-only one passed over; every visit counted; no photos or hearts sent: %s', got);

  got := public._gl_read('', 'gl-dom');
  assert got = 'u/one,u/tie-a,u/tie-b | 5 |  | 5 | ',
    format('signed out: the photographs and the count, and nobody''s words: %s', got);

  got := public._gl_read(r, 'gl-bare');
  assert got = ' | 0 |  | 0 | ', format('a place with nothing: empty, not null: %s', got);

  got := public._gl_read(r, 'gl-draft');
  assert got = 'null', format('a place not published says nothing: %s', got);
  got := public._gl_read(r, 'no-such-place');
  assert got = 'null', format('nor a place that is not there: %s', got);

  -- The cover alone: nothing after it to show, and one counted.
  delete from public.place_photos where place_id = '91a00000-0000-0000-0000-0000000000a1' and not is_cover;
  got := public._gl_read(r, 'gl-dom');
  assert got like ' | 1 | %', format('only the cover: no tile, one counted: %s', got);

  -- A hidden note takes that guest out and the next one steps up.
  update public.checkins set note_hidden_at = now() where id = '91a00000-0000-0000-0000-0000000000c1';
  got := public._gl_read(r, 'gl-dom');
  assert got like '% | glbao:Middle. ; glchi:Oldest. | 5 | %', format('the next two with words: %s', got);
end $$;

drop function public._gl_read(text, text);

select 'a place at a glance: ok' as result;
