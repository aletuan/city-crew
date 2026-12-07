// The two Edge Functions the app calls by name, and nothing else.
//
// `fetch-place` (Google search, suggestion, reverse geocoding) and
// `plan-assist` (Claude reading a sentence, Claude narrating a plan) were
// called from `suggest.ts`, `findplace.ts` and `assist.ts` directly until
// 20 Oct 2026, which put the Supabase client inside the pure half of
// `lib/`. Lint now holds `lib/*.ts` to not importing it, so the call
// itself lives here and everything around it stays where it was.
//
// Deliberately dumber than its neighbours: the reply comes back exactly as
// supabase-js gave it — `{ data, error }`, or a throw when the request
// never left the phone. Every caller reads that reply differently, and
// that reading is the logic: `searchPlaces` turns a 401 into
// `SignedOutError` by reading `error.context`, `findSpots` turns the same
// throw into an empty list, `narrate` into a plan with no lines of its
// own. A wrapper that threw on `error`, the way the table writes here do,
// would have flattened the one field the first of those needs.
//
// Not re-exported from `index.ts`, like `export.ts`: its callers are
// `lib/*.ts`, and the barrel carries the React hooks they must not load.

import { supabase } from '../supabase';

/** `fetch-place`, with the body its `action` asks for. */
export function invokeFetchPlace(body: Record<string, unknown>) {
  return supabase.functions.invoke('fetch-place', { body });
}

/** `plan-assist`, with the body its `action` asks for. */
export function invokePlanAssist(body: Record<string, unknown>) {
  return supabase.functions.invoke('plan-assist', { body });
}

// How long a note's save waits to learn where a share link leads. The
// function's own wait is five seconds (`resolve-video`); a person who
// pressed Save is not kept longer than that for a link — the note is
// saved as typed, and the link stays the words it was.
export const RESOLVE_WAIT_MS = 5000;

/**
 * `resolve-video`: the full address a TikTok share link leads to, or
 * null — refused, unreachable, not a video, or too slow. Never throws:
 * a note is saved either way (`lib/noteVideo.ts` › `settled`).
 */
export async function resolveVideo(link: string): Promise<string | null> {
  let late: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<null>((done) => { late = setTimeout(() => done(null), RESOLVE_WAIT_MS); });
  const asked = supabase.functions.invoke('resolve-video', { body: { url: link } })
    .then(({ data, error }) => (!error && typeof data?.url === 'string' ? data.url as string : null))
    .catch(() => null);
  const led = await Promise.race([asked, slow]);
  clearTimeout(late);
  return led;
}

/**
 * `video-preview`: asks the server to find a video's cover and title and
 * keep a copy (`docs/checkin-video.md`). It takes some seven seconds
 * there and nothing here waits for it or reads its answer — a card asks
 * `video_previews` — so this resolves when the request has gone, and
 * never throws: a preview that was not made is a card that draws its
 * chip.
 */
export async function askVideoPreview(url: string): Promise<void> {
  try {
    await supabase.functions.invoke('video-preview', { body: { url } });
  } catch {
    // Offline, or the function is not there: nothing to tell anybody.
  }
}
