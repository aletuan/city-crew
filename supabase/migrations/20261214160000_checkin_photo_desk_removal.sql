-- The desk takes a check-in's photo away for good (owner, 14 Dec 2026).
--
-- Until now an editor could delete only a photo the desk had attached
-- (`uploaded_by` set, `20261128123000_checkin_photo_uploader.sql`); one
-- its owner uploaded could be hidden (`moderate_checkin_photo`) and
-- nothing more. Asked which the ✕ on a review's photo should do for the
-- desk — hide, which can be undone and shows its owner an empty tile, or
-- delete — the owner chose delete: a photo the desk does not want on a
-- place's page is not one to leave its owner a gap for.
--
-- A deletion leaves nothing behind to ask about, so this is where the
-- record is made: the row goes and a line is written in one transaction,
-- or neither. The line holds what the row held — whose it was, which
-- visit, the path of the file, and who attached it if the desk did — and
-- who took it.
--
-- For the `checkin-photo` Edge Function alone, which holds the service
-- role and has asked GoTrue who the caller is; no client can call it.
-- The caller's email is checked against `editors` here as well: the
-- function in front checks it first, and a door with one lock is one
-- mistake from open.
--
-- The file is the Edge Function's to remove, after this returns the
-- path; one left behind is an orphan, and `prune-checkin-photos` takes
-- those.

alter table public.moderation_log drop constraint if exists moderation_log_action_check;
alter table public.moderation_log
  add constraint moderation_log_action_check check (action in (
    'hide_collection', 'show_collection', 'clear_profile', 'suspend', 'unsuspend', 'remove_comment',
    'hide_checkin_photo', 'show_checkin_photo',
    'hide_checkin', 'show_checkin', 'hide_checkin_note', 'show_checkin_note',
    'remove_checkin_photo'));

create or replace function public.desk_remove_checkin_photo(p_photo uuid, p_actor uuid, p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  ph public.checkin_photos%rowtype;
begin
  if p_actor is null or not exists (
    select 1 from public.editors e where e.email = lower(coalesce(p_email, ''))
  ) then
    raise exception 'not an editor' using errcode = '42501';
  end if;
  delete from public.checkin_photos where id = p_photo returning * into ph;
  if not found then
    return null;
  end if;
  insert into public.moderation_log (actor, actor_email, action, target_id, detail)
  values (
    p_actor, lower(p_email), 'remove_checkin_photo', ph.id,
    jsonb_build_object('owner', ph.user_id, 'checkin', ph.checkin_id, 'path', ph.path, 'uploaded_by', ph.uploaded_by)
  );
  return ph.path;
end;
$$;

revoke all on function public.desk_remove_checkin_photo(uuid, uuid, text) from public, anon, authenticated;
-- The throwaway Postgres the tests run on has no `service_role`.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.desk_remove_checkin_photo(uuid, uuid, text) to service_role;
  end if;
end $$;
