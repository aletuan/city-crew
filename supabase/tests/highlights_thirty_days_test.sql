-- The shelf's window is thirty days (20261219100000). The people are the
-- ones `explore_highlights_test.sql` made; the city is Hue, emptied here.
--
--   Tra: Dan, two days ago
--   Sen: Ann 29 days ago (hearted by the reader), Chi 8 days ago
--   Che: Bao, 31 days ago — out

delete from public.checkins where city_id = 'hue';

insert into public.places (id, slug, city_id, is_published, review_status, name_en, categories) values
 ('f7fe0000-0000-0000-0000-0000000000a1', 'td-sen', 'hue', true, 'approved', 'Sen', '{eats}'),
 ('f7fe0000-0000-0000-0000-0000000000a2', 'td-che', 'hue', true, 'approved', 'Che', '{eats}'),
 ('f7fe0000-0000-0000-0000-0000000000a3', 'td-tra', 'hue', true, 'approved', 'Tra', '{eats}');

insert into public.checkins (id, user_id, place_id, city_id, at, note, audience) values
 ('f7fe0000-0000-0000-0000-0000000000c1', 'f8fe0000-0000-0000-0000-00000000000a', 'f7fe0000-0000-0000-0000-0000000000a1', 'hue', now() - interval '29 days', 'A month.', 'public'),
 ('f7fe0000-0000-0000-0000-0000000000c2', 'f8fe0000-0000-0000-0000-00000000000b', 'f7fe0000-0000-0000-0000-0000000000a2', 'hue', now() - interval '31 days', 'Too old.', 'public'),
 ('f7fe0000-0000-0000-0000-0000000000c3', 'f8fe0000-0000-0000-0000-00000000000c', 'f7fe0000-0000-0000-0000-0000000000a1', 'hue', now() - interval '8 days', null, 'public'),
 ('f7fe0000-0000-0000-0000-0000000000c4', 'f8fe0000-0000-0000-0000-00000000000d', 'f7fe0000-0000-0000-0000-0000000000a3', 'hue', now() - interval '2 days', 'Fresh.', 'public');
insert into public.checkin_photos (id, checkin_id, user_id, position, path, width, height, bytes)
select ('f7fe0000-0000-0000-0000-00000000010' || n)::uuid, c::uuid, u::uuid, 1,
       u || '/' || c || '/f7fe0000-0000-0000-0000-00000000010' || n || '.jpg', 10, 10, 1
  from (values
    (1, 'f7fe0000-0000-0000-0000-0000000000c1', 'f8fe0000-0000-0000-0000-00000000000a'),
    (2, 'f7fe0000-0000-0000-0000-0000000000c2', 'f8fe0000-0000-0000-0000-00000000000b'),
    (3, 'f7fe0000-0000-0000-0000-0000000000c3', 'f8fe0000-0000-0000-0000-00000000000c'),
    (4, 'f7fe0000-0000-0000-0000-0000000000c4', 'f8fe0000-0000-0000-0000-00000000000d')
  ) as t(n, c, u);
insert into public.checkin_likes (checkin_id, user_id) values
 ('f7fe0000-0000-0000-0000-0000000000c1', 'f8fe0000-0000-0000-0000-000000000010');

do $$
declare
  j jsonb;
  got text;
begin
  set local role rls_client;
  perform set_config('test.uid', 'f8fe0000-0000-0000-0000-000000000010', true);
  j := public.featured_checkins('hue');
  reset role;
  select string_agg((v ->> 'place_slug') || ':' || (v ->> 'handle') || ':' || coalesce(v ->> 'note', '-')
                    || ':' || (v ->> 'likes') || ':' || (v ->> 'visitors')
                    || ':' || (select string_agg(f ->> 'handle', '+' order by n)
                                 from jsonb_array_elements(v -> 'faces') with ordinality as x(f, n)),
                    ' ; ' order by ord)
    into got
    from jsonb_array_elements(j) with ordinality as e(v, ord);
  -- Tra first, the newer day. Sen is there on a visit 29 days back: Ann
  -- fronts it, hers has words; its heart and its two people are the
  -- place's thirty days', the newest face first. Che, 31 days, is not.
  assert got = 'td-tra:fcdan:Fresh.:0:1:fcdan ; td-sen:fcann:A month.:1:2:fcchi+fcann',
    format('thirty days back and no further: %s', got);
end $$;

select 'the shelf''s thirty days: ok' as result;
