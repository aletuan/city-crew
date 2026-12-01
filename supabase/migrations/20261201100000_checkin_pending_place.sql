-- A check-in at a place the desk has not reviewed yet, on its owner's
-- own page (N5 of docs/profile-create-plan.md; owner, 1 Dec 2026).
--
-- The check-in picker lets somebody add a place that is not in the app
-- and check in there at once (N4). The row is written — `may_check_in`
-- asks only for the rate, never for a published place — but until now
-- `person_checkins` dropped it for every reader, its owner included: a
-- check-in that was confirmed on the phone and then shown nowhere.
--
-- Now the owner gets it back, with `pending` true so the app can say
-- why nobody else sees it. Nobody else's read changes: a friend, a
-- stranger, the place's guest reviews and Explore's shelf all still ask
-- for a published, approved place (`place_guest_reviews`,
-- `_featured_visits` — unchanged here, held by the test beside this).
--
-- **Only 'pending', not every place off the catalog.** A place the desk
-- unpublished or flagged is not waiting for anything, and "awaiting
-- review" on its card would be a promise nobody keeps. Those stay
-- dropped, as before (`checkin_friends_test.sql`, the place "Gone").
--
-- Rejected:
-- - **Showing it to friends too.** A place nobody checked can be a home
--   address; the whole point of review is that it is seen first.
-- - **A policy on `checkins` instead.** The table is already the
--   owner's to read; what hid the row was this function's join.
-- - **Returning the place's review_status.** The app needs one bit, and
--   a status column would hand a friend's page the desk's vocabulary the
--   day somebody loosened the `where`.
--
-- The return type grows by a column, so the function is dropped and made
-- again. Adding a column breaks no reader: the app reads rows by name,
-- and a build from before this one ignores `pending` — and so draws the
-- card without its label, which is the old behaviour plus a card.

drop function if exists public.person_checkins(uuid);
create function public.person_checkins(p_person uuid)
returns table (
  id uuid, place_slug text, name_en text, name_vi text, i18n jsonb,
  categories text[], cover text, city_id text,
  day date, note text, audience text,
  likes integer, liked boolean,
  photos jsonb,
  hidden boolean, note_hidden boolean,
  pending boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with seen as (
    select distinct on (c.place_id) c.*
      from public.checkins c
     where c.user_id = p_person
       and (select auth.uid()) is not null
       and public.checkin_seen(c)
     order by c.place_id, c.at desc
  )
  select s.id, p.slug, p.name_en, p.name_vi, p.i18n, p.categories,
         (select ph.photo_uri from public.place_photos ph
           where ph.place_id = p.id and not ph.is_hidden
           order by ph.is_cover desc, ph.sort_order limit 1),
         s.city_id,
         (s.at at time zone coalesce(ci.tz, 'Asia/Ho_Chi_Minh'))::date,
         case when s.user_id = (select auth.uid()) or s.note_hidden_at is null then s.note end,
         case when s.user_id = (select auth.uid()) then s.audience
              when s.audience = 'public' then 'public' end,
         (select count(*)::integer from public.checkin_likes l where l.checkin_id = s.id),
         exists (select 1 from public.checkin_likes l
                  where l.checkin_id = s.id and l.user_id = (select auth.uid())),
         coalesce((select jsonb_agg(jsonb_build_object('id', cp.id, 'path', cp.path, 'width', cp.width, 'height', cp.height)
                                    order by cp.position)
                     from public.checkin_photos cp
                    where cp.checkin_id = s.id and cp.hidden_at is null), '[]'::jsonb),
         s.user_id = (select auth.uid()) and s.hidden_at is not null,
         s.user_id = (select auth.uid()) and s.note_hidden_at is not null,
         not (p.is_published and p.review_status = 'approved')
    from seen s
    join public.places p on p.id = s.place_id
    left join public.cities ci on ci.id = s.city_id
   where (p.is_published and p.review_status = 'approved')
      or (s.user_id = (select auth.uid()) and p.review_status = 'pending')
   order by s.at desc
   limit 60;
$$;

revoke all on function public.person_checkins(uuid) from public, anon;
grant execute on function public.person_checkins(uuid) to authenticated;
