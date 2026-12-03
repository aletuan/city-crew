// The cover and the title of a video linked from a check-in's note, as
// `video-preview` left them (`docs/checkin-video.md`). One row a video,
// read by anybody: a card asks by the id it found in the note.
//
// The picture is our copy, in the public bucket `video-thumbs`; its
// address is built here from the row's path. Nothing a card draws from
// this comes from TikTok or from the service that found it.

import type { VideoService } from '../noteVideo';
import { supabase } from '../supabase';
import { askVideoPreview } from './functions';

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

// The videos a cover has been asked for since the app was opened.
const askedFor = new Set<string>();

/**
 * Asks the server to make the cover a card just found missing
 * (`video-preview`), once for a video in one opening of the app.
 *
 * A cover used to be made only when its note was saved, by its author.
 * That left a check-in written before there were covers — or one whose
 * cover failed that once — a chip for good, to every reader, with
 * nothing a reader could do about it: on 3 Dec 2026 one of the three
 * check-ins with a video was in that state, a day old, on a place page
 * its author was not looking at. So the reader who finds no cover asks.
 * The server decides whether it will be made (the video must be in some
 * check-in's note, and one it failed on is left alone for a day).
 *
 * Not for a guest: the function answers only someone signed in, and a
 * request that can only be refused is not sent. The session is read
 * from the phone, not from the network. Nothing waits for the answer —
 * the card looks again a little later (`COVER_RETRY_MS`) — and nothing
 * here throws.
 */
export async function askForCover(url: string): Promise<void> {
  if (askedFor.has(url)) return;
  askedFor.add(url);
  try {
    const { data } = await supabase.auth.getSession();
    if (!data?.session) { askedFor.delete(url); return; }
  } catch {
    askedFor.delete(url);
    return;
  }
  await askVideoPreview(url);
}

/** For tests: forget which covers were asked for. */
export function forgetAskedCovers(): void {
  askedFor.clear();
}
