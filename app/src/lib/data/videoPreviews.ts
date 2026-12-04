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

// Who is drawing each video now, to be told when the server has answered
// an ask about it (`useVideoPreview`).
const drawing = new Map<string, Set<() => void>>();

/**
 * Hear when an ask about this video goes out to `video-preview` and
 * when it has answered — whichever way it answered; `coverBeingMade`
 * says which of the two it was. Returns the way to stop hearing.
 *
 * A card that found no cover used to look once more ten seconds on. The
 * server was measured at seven seconds, once; on 4 Dec 2026 it took
 * 14.2 s for one video and 15.2 s for another the day before (its
 * second and third asks of the service, after a bot wall), the look
 * came back empty, and the cover — made four seconds later — was not
 * drawn until the page was left and opened again. No number is right
 * for a wait that runs from one second to fifteen. The answer itself
 * is the moment, so the card is told of it.
 */
export function onCoverAnswer(url: string, heard: () => void): () => void {
  const set = drawing.get(url) ?? new Set();
  drawing.set(url, set);
  set.add(heard);
  return () => { set.delete(heard); if (!set.size) drawing.delete(url); };
}

// The videos an ask is out for now.
const making = new Set<string>();

/** Whether the server is being asked for this video's cover right now —
 *  what the card draws its waiting frame from (`useVideoPreview`). */
export const coverBeingMade = (url: string): boolean => making.has(url);

const tell = (url: string) => { for (const heard of [...(drawing.get(url) ?? [])]) heard(); };

// Whoever is drawing the video hears twice: as the ask goes out, so the
// wait can be shown, and when its answer is in.
async function ask(url: string): Promise<void> {
  making.add(url);
  tell(url);
  await askVideoPreview(url);
  making.delete(url);
  tell(url);
}

/**
 * The author's ask, as their note is saved: always sent — it is the one
 * the server tries again at once after a failure — and counted as this
 * opening's ask for the video, so the card that then finds no cover
 * does not send a second behind it.
 */
export async function makeCover(url: string): Promise<void> {
  askedFor.add(url);
  await ask(url);
}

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
 * from the phone, not from the network. The card is told when the
 * answer is in (`onCoverAnswer`), and nothing here throws.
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
  await ask(url);
}

/** For tests: forget which covers were asked for, and who is drawing. */
export function forgetAskedCovers(): void {
  askedFor.clear();
  drawing.clear();
  making.clear();
}
