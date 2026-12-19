-- "Hoạt động nổi bật" reads the city's visits once, not once a card
-- and again for its faces.
--
-- `featured_checkins` asked `_featured_visits` for the whole city three
-- ways: once to put the places in order, once for every place to pick
-- the visit that fronts it, once for every card to find its faces —
-- twenty-one times for ten cards. Each asking runs `checkin_seen` (the
-- reader's blocks, the hides, the audience) and counts the hearts for
-- every visit, and comes back with the same rows.
--
-- At seven days that was 18 visits in Hanoi. At thirty (20261219100000)
-- it is 94, and the shelf took, on the live project the afternoon the
-- window changed, three calls each as an editor:
--
--   hanoi 536, 514, 1152 ms   dalat 704, 487, 783   hcmc 560, 802, 459
--   danang 206   hue 141   hoian 14   haiphong 20   ninhbinh 8
--
-- Now the rows are read once into `visits` and the three questions are
-- asked of that. The new body, run beside the live function on the
-- live project before this was merged (two readers, eight cities, the
-- old one first, so the new had the warmer cache): the same answer in
-- all sixteen, and for the editor
--
--   hanoi 797 → 48 ms   dalat 565 → 39   hcmc 560 → 35
--   danang 208 → 13     hue 158 → 10     hoian 22 → 3
-- What the function answers is the same, card for card:
-- `highlights_read_once_test.sql` holds the old answers, for every
-- reader and city the tests have, against the new.
--
-- Kept as jsonb and read back with `jsonb_to_recordset`, not an array
-- of a row type: a row type is one more thing in the schema to keep in
-- step with `_featured_visits`, and a few hundred small rows through
-- jsonb is not what the time went on. A timestamp comes back from
-- jsonb to the microsecond, so the newest-first orders are the same.
--
-- Rejected:
-- - **A temporary table.** The function is STABLE and is called inside
--   a read; a table made in it would make it VOLATILE.
-- - **One statement, with a CTE.** The seven-a-person cap depends on
--   the cards already chosen, in order; it is a loop.

create or replace function public.featured_checkins(p_city text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cards jsonb := '[]'::jsonb;
  fronting uuid[] := '{}';
  visits jsonb;
  pl record;
  v record;
begin
  select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) into visits
    from public._featured_visits(p_city) q;
  for pl in
    select q.place_id,
           count(distinct q.user_id) as visitors,
           sum(q.hearts) as hearts
      from jsonb_to_recordset(visits) as q(
             id uuid, user_id uuid, place_id uuid, at timestamptz, note text, hearts bigint, others bigint)
     group by q.place_id
     order by floor(extract(epoch from now() - max(q.at)) / 86400),
              count(distinct q.user_id) desc,
              sum(q.others) desc,
              bool_or(public.friends_with(q.user_id)) desc,
              bool_or(q.note is not null) desc,
              max(q.at) desc
  loop
    select q.* into v
      from jsonb_to_recordset(visits) as q(
             id uuid, user_id uuid, place_id uuid, at timestamptz, note text, hearts bigint, others bigint)
     where q.place_id = pl.place_id
       and (select count(*) from unnest(fronting) f where f = q.user_id) < 7
     order by (q.note is not null) desc, q.others desc, q.at desc
     limit 1;
    continue when not found;
    fronting := fronting || v.user_id;
    cards := cards || (
      select jsonb_build_object(
               'id', v.id,
               'place_slug', p.slug,
               'name_en', p.name_en,
               'name_vi', p.name_vi,
               'i18n', p.i18n,
               'handle', pr.handle,
               'full_name', pr.full_name,
               'avatar_url', pr.avatar_url,
               'note', v.note,
               'likes', pl.hearts,
               'liked', exists (select 1 from public.checkin_likes l
                                 where l.checkin_id = v.id and l.user_id = (select auth.uid())),
               'visitors', pl.visitors,
               -- Whoever was there last, first.
               'faces', (select jsonb_agg(jsonb_build_object(
                                  'handle', f.handle, 'full_name', f.full_name, 'avatar_url', f.avatar_url)
                                  order by f.last desc)
                           from (select fp.handle, fp.full_name, fp.avatar_url, max(q.at) as last
                                   from jsonb_to_recordset(visits) as q(
                                          id uuid, user_id uuid, place_id uuid, at timestamptz, note text, hearts bigint, others bigint)
                                   join public.profiles fp on fp.id = q.user_id
                                  where q.place_id = pl.place_id
                                  group by fp.handle, fp.full_name, fp.avatar_url, q.user_id
                                  order by max(q.at) desc
                                  limit 3) f),
               'photo', (select jsonb_build_object('id', ph.id, 'path', ph.path, 'width', ph.width, 'height', ph.height)
                           from public.checkin_photos ph
                          where ph.checkin_id = v.id and ph.hidden_at is null
                          order by ph.position
                          limit 1),
               -- The place's own cover, for a visit that brought words and
               -- no photograph: the catalog's pick (`coverOf` in the app),
               -- shown, the marked cover first, then the keeper's order.
               'cover', (select jsonb_build_object('id', pp.id, 'uri', pp.photo_uri)
                           from public.place_photos pp
                          where pp.place_id = v.place_id and not pp.is_hidden
                          order by pp.is_cover desc, pp.sort_order
                          limit 1))
        from public.places p, public.profiles pr
       where p.id = v.place_id and pr.id = v.user_id
    );
    exit when jsonb_array_length(cards) >= 10;
  end loop;
  return cards;
end;
$$;
