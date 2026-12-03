-- The videos `video-preview` tried and found no picture for (issue
-- #1739; owner, 3 Dec 2026). docs/checkin-video.md has the whole of it.
--
-- A cover was first asked for only by the author of a note, as it was
-- saved. A check-in a day older than covers then stayed without one to
-- everybody, and so would any whose one try failed. The reader who finds
-- no cover asks now — and a video the service has no picture of would be
-- asked about by every reader, three calls of a paid service each time.
-- This table is the function's memory of a try that failed, so a
-- reader's ask is refused for a day after one.
--
-- Keyed as `video_previews` is, by the video, and for the same reason:
-- nothing here names a person or a check-in. One row a video, its date
-- moved on each failure; a row is not removed when a later try succeeds,
-- because the function looks in `video_previews` first and never comes
-- here for a video that has its cover.
--
-- Nobody reads it but the function: RLS is on with no policy, and the
-- grants are taken away too. A client has no use for it — a card that
-- has no cover draws its chip either way.

create table if not exists public.video_preview_misses (
  provider  text not null check (provider in ('tiktok')),
  video_id  text not null check (video_id ~ '^[0-9]{8,25}$'),
  last_at   timestamptz not null default now(),
  primary key (provider, video_id)
);

alter table public.video_preview_misses enable row level security;
revoke all on public.video_preview_misses from anon, authenticated;
