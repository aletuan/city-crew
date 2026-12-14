-- The order of a check-in's photos, changed by hand (owner, 14 Dec 2026).
--
-- A check-in holds up to three photos and `position` 1–3 is their order
-- on the card; the first is the card's picture, and the one the shelf on
-- Explore draws (`featured_checkins`). Until now the order was the order
-- of upload and nothing changed it: to lead with the second photo an
-- owner removed the first and added it again. On live that morning 220
-- of 384 check-ins held two photos or more.
--
-- Who: the check-in's owner, and the desk on anybody's — the desk's hand
-- on a list's cover the day before (`deskMayCover` in the app) was a
-- courtesy drawn by the app; this one is the function's own rule,
-- because `checkin_photos` is closed to clients and nothing else can
-- write the column.
--
-- What it takes: the visit, and its photos' ids in the order wanted.
-- Every photo not hidden, once each, and no other — a list that leaves
-- one out or names a stranger's is refused whole (`photo:order`) rather
-- than guessed at. A hidden photo is not the owner's to place (it is
-- signed for nobody, `20261125120000_checkin_photo_desk.sql`): it keeps
-- its position, and the ones named share out the positions they already
-- held between them, lowest first.
--
-- ── the unique constraint, made deferrable ──
--
-- `unique (checkin_id, position)` was checked row by row, so the one
-- UPDATE that swaps two photos failed on its first row. The positions
-- have nowhere to step aside to either: `position between 1 and 3`.
-- Deferrable and still initially immediate, the same constraint is
-- checked at the end of each statement instead — a swap is one
-- statement — and an upload racing another for a slot is refused as it
-- was. Nothing uses it as an `on conflict` arbiter (which a deferrable
-- constraint cannot be): `checkin_photo_slot` reads the taken positions
-- and the Edge Function inserts.

alter table public.checkin_photos
  drop constraint if exists checkin_photos_checkin_id_position_key;
alter table public.checkin_photos
  add constraint checkin_photos_checkin_id_position_key
  unique (checkin_id, position) deferrable initially immediate;

create or replace function public.order_checkin_photos(p_checkin uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me    uuid := auth.uid();
  owner uuid;
  have  uuid[];
  slots smallint[];
begin
  select c.user_id into owner from public.checkins c where c.id = p_checkin;
  -- One answer for "no such visit" and "not yours": which of the two it
  -- was is not a stranger's to learn.
  if me is null or owner is null or (owner <> me and not public.is_editor()) then
    raise exception 'photo:not_yours' using errcode = '42501';
  end if;

  -- The visit's photos, held still for the length of the swap.
  perform 1 from public.checkin_photos p where p.checkin_id = p_checkin for update;
  select array_agg(p.id order by p.position), array_agg(p.position order by p.position)
    into have, slots
    from public.checkin_photos p
   where p.checkin_id = p_checkin and p.hidden_at is null;

  if have is null or p_ids is null
     or cardinality(p_ids) <> cardinality(have)
     or not (p_ids <@ have and have <@ p_ids) then
    raise exception 'photo:order' using errcode = '22023';
  end if;

  update public.checkin_photos p
     set position = slots[o.ord]
    from unnest(p_ids) with ordinality as o(id, ord)
   where p.id = o.id and p.position <> slots[o.ord];
end;
$$;

revoke all on function public.order_checkin_photos(uuid, uuid[]) from public, anon;
grant execute on function public.order_checkin_photos(uuid, uuid[]) to authenticated;
