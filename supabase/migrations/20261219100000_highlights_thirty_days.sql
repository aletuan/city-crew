-- "Hoạt động nổi bật" reaches back thirty days, not seven (owner,
-- 19 Dec 2026).
--
-- A visit stood on Explore's shelf for a week. On the day this was
-- asked, the visits the shelf may show (public, with words or a photo,
-- at a published place — hides and blocks not counted) were at this
-- many places, in seven days and in thirty:
--
--   hanoi 16 → 66   dalat 7 → 39   hcmc 4 → 39   danang 1 → 10
--   hue    4 →  9   haiphong 1 → 2 hoian 0 → 2   ninhbinh 1 → 1
--
-- The shelf holds ten cards, a place each. Only Hanoi filled it in a
-- week; Da Nang showed one card and Hoi An none.
--
-- ── what changes, and what does not ──
--
-- The window, here, in the one place it is written. The order is as it
-- was — the newest day first — so a city that fills ten cards from this
-- week still does, and an older visit is seen only where the newer ones
-- run out. The caps are as they were: ten cards, seven a person.
--
-- A card's hearts, its count of people and its faces are the place's
-- over the window, so they are now its thirty days'.
--
-- Thirty days and not `interval '1 month'`: a month is 28 to 31 days by
-- the day it is asked, and the app's heading says "30 days".
--
-- Rejected:
-- - **Thirty days only for a city that is short of ten.** Two windows,
--   and a card's hearts counted over a different span from the card
--   beside it. The order already does what that was for.
-- - **A window the app sends.** `_featured_visits` is asked for by a
--   definer function; a span from the caller is a way to ask for a
--   year.

create or replace function public._featured_visits(p_city text)
returns table (
  id uuid, user_id uuid, place_id uuid, at timestamptz, note text,
  hearts bigint, others bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.user_id, c.place_id, c.at,
         case when c.note_hidden_at is null then nullif(btrim(c.note), '') end,
         (select count(*) from public.checkin_likes l where l.checkin_id = c.id),
         (select count(*) from public.checkin_likes l where l.checkin_id = c.id and l.user_id <> c.user_id)
    from public.checkins c
    join public.places p on p.id = c.place_id
   where c.city_id = p_city
     and c.audience = 'public'
     and c.at > now() - interval '30 days'
     and p.is_published and p.review_status = 'approved'
     and (exists (select 1 from public.checkin_photos ph
                   where ph.checkin_id = c.id and ph.hidden_at is null)
          or (c.note_hidden_at is null and nullif(btrim(c.note), '') is not null))
     and public.checkin_seen(c);
$$;
