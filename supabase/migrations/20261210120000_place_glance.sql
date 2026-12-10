-- A place at a glance: what the map's card shows when it is pulled up
-- into a sheet (owner, 9–10 Dec 2026) — the photographs after the cover,
-- how many there are, the newest words guests left, and how many visits.
--
-- One call, because the sheet is turned like a page: a reader swipes
-- from place to place with it open, and each place was going to cost two
-- questions — every photograph of the place (`fetchPlacePhotos`: a
-- median of 6 rows, 14 at the 90th percentile, 43 at most, measured 9
-- Dec 2026) and every guest review (`place_guest_reviews`: up to ten,
-- each with its photos and hearts) — to draw three tiles and two notes.
--
-- **The photographs are the second, third and fourth**, in the order a
-- card picks its cover (`oneCover` in the app: the marked cover first,
-- then `sort_order`, then `id` so a tie breaks the same way twice). The
-- first is the cover, which the catalog already put on the card the
-- sheet grew out of. `photo_count` is all that are visible, cover
-- included, so the app can say how many it is not showing.
--
-- **The words are `place_guest_reviews`' own, cut down** — asked of that
-- function, not written again: who may read whose visit is one rule
-- (`checkin_seen`, a public audience, a note the desk has not hidden),
-- and a second copy of it here is a copy that is forgotten the day the
-- first changes. Cut down to the two newest that have words — a sheet's
-- two lines cannot show a review that is only a photograph — and to what
-- two lines draw: no photos, no hearts. `count` is that function's too:
-- every visit to the place.
--
-- Null for a place that is not shown, as that function answers.
--
-- Rejected:
-- - **A limit argument on `place_guest_reviews`.** Its callers are in
--   builds already on phones; a second function leaves them alone.
-- - **A view over `place_photos`.** The table is readable as it is; what
--   the sheet needed was one round trip, not another way to ask twice.
-- - **Returning the cover too.** It is on screen before this is asked.

create function public.place_glance(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with place as (
    select id from public.places
     where slug = p_slug and is_published and review_status = 'approved'
  ),
  shots as (
    select ph.id, ph.photo_uri,
           row_number() over (order by ph.is_cover desc, ph.sort_order, ph.id) as n
      from public.place_photos ph
      join place on place.id = ph.place_id
     where not ph.is_hidden
  ),
  reviews as (
    select public.place_guest_reviews(p_slug) as j
  ),
  said as (
    select v.value as v, v.ordinality as n
      from reviews, jsonb_array_elements(coalesce(reviews.j -> 'visits', '[]'::jsonb)) with ordinality v
     where v.value ->> 'note' is not null
  )
  select jsonb_build_object(
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'photo_uri', s.photo_uri) order by s.n)
                          from shots s where s.n between 2 and 4), '[]'::jsonb),
    'photo_count', (select count(*) from shots),
    'visits', coalesce((select jsonb_agg(t.v - 'photos' - 'likes' - 'liked' order by t.n)
                          from (select * from said order by n limit 2) t), '[]'::jsonb),
    'count', coalesce((select (j ->> 'count')::integer from reviews), 0)
  )
  where exists (select 1 from place);
$$;

revoke all on function public.place_glance(text) from public;
grant execute on function public.place_glance(text) to anon, authenticated;
