-- The cover of a video linked from a check-in's note (issue #1739;
-- owner, 3 Dec 2026). docs/checkin-video.md has the whole of it.
--
-- A note carries a video as its address, and the app reads the creator
-- and the post out of the text (`app/src/lib/noteVideo.ts`). That needs
-- no table. A picture does: TikTok serves none to us (oEmbed answers
-- without a thumbnail, the page without an Open Graph image — measured
-- 2–3 Dec on two videos), a link-preview service does, and the address
-- it returns is TikTok's own and signed to die in about two days. So the
-- picture is copied the moment it is found, and this table says that a
-- copy exists and what the video is called.
--
-- ── keyed by the video, not by the check-in ──
--
-- (provider, video_id): one row and one file for a video however many
-- notes link it. A preview is a fact about a public video, not about
-- who visited where, so nothing here names a person or a check-in:
-- hiding a note, changing its audience or deleting the account leaves
-- nothing behind in this table to clean, and reading it tells nobody
-- who linked what. The price is that a row outlives the last note that
-- used it — some twenty kilobytes each, which a sweep can take later.
--
-- ── who writes ──
--
-- Only `video-preview`, the Edge Function, with the service role: it
-- asks the preview service, fetches the picture from TikTok's CDN and
-- nowhere else, and stores it. No client may insert, change or remove a
-- row or a file — there is no policy for it, and the grants say so too.
-- Everybody may read: a guest sees a place's page, and the check-ins on
-- it.
--
-- ── the bucket ──
--
-- `video-thumbs`, public, as `avatars` is: the file is a small picture
-- of a public video, read by address, and a signed link per card would
-- buy nothing. One megabyte and three image types at the door, whatever
-- the function is one day made to send. The path is the key:
-- `tiktok/7710571301353606408.jpg`.

create table if not exists public.video_previews (
  provider    text not null check (provider in ('tiktok')),
  video_id    text not null check (video_id ~ '^[0-9]{8,25}$'),
  -- The video's own title, trimmed of the service's suffix. Null when
  -- the service gave none: the card names the creator, which the note
  -- already holds.
  title       text check (title is null or char_length(title) between 1 and 200),
  path        text not null unique,
  width       integer check (width is null or width between 1 and 4096),
  height      integer check (height is null or height between 1 and 4096),
  bytes       integer not null check (bytes between 1 and 1048576),
  created_at  timestamptz not null default now(),
  primary key (provider, video_id),
  constraint video_previews_path_shape
    check (path ~ ('^' || provider || '/' || video_id || '\.(jpg|png|webp)$'))
);

-- The function's daily ceiling counts rows by age.
create index if not exists video_previews_by_age on public.video_previews (created_at desc);

alter table public.video_previews enable row level security;
revoke all on table public.video_previews from anon, authenticated;
grant select on table public.video_previews to anon, authenticated;

drop policy if exists "video previews are readable by anyone" on public.video_previews;
create policy "video previews are readable by anyone" on public.video_previews
  for select using (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video-thumbs', 'video-thumbs', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "video thumbs are readable by anyone" on storage.objects;
create policy "video thumbs are readable by anyone" on storage.objects
  for select using (bucket_id = 'video-thumbs');
