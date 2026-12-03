// The cover and the title of a video linked from a check-in's note, as
// `video-preview` left them (`docs/checkin-video.md`). One row a video,
// read by anybody: a card asks by the id it found in the note.
//
// The picture is our copy, in the public bucket `video-thumbs`; its
// address is built here from the row's path. Nothing a card draws from
// this comes from TikTok or from the service that found it.

import type { VideoService } from '../noteVideo';
import { supabase } from '../supabase';

export type VideoPreview = {
  /** The video's own title; null when the service gave none. */
  title: string | null;
  /** Our copy of its cover. */
  uri: string;
  width: number | null;
  height: number | null;
};

/** The preview of one video, or null while there is none — not yet
 *  made, or never to be (the service had no picture for it). */
export async function fetchVideoPreview(provider: VideoService, id: string): Promise<VideoPreview | null> {
  const { data, error } = await supabase.from('video_previews')
    .select('title, path, width, height').eq('provider', provider).eq('video_id', id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const row = data as { title: string | null; path: string; width: number | null; height: number | null };
  return {
    title: row.title,
    uri: supabase.storage.from('video-thumbs').getPublicUrl(row.path).data.publicUrl,
    width: row.width,
    height: row.height,
  };
}
