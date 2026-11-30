// Signed links for check-in photos, as they are written to the phone.
//
// A link is asked for because the bucket is private, but a picture
// already on the phone is found by its `cacheKey` (the photo's id), not
// by the link: expo-image 58 hands the key to SDWebImage as the cache
// key on iOS (`createCacheKeyFilter`) and to Glide on Android
// (`GlideUrlWithCustomCacheKey`), and the link is only used when the
// cache has nothing. So a link that expired yesterday still draws a
// picture seen yesterday — if the card has any link to hand the image.
//
// Until 30 Nov 2026 it had none: links lived in memory, so every launch
// began with no link, the card drew its empty ground, and the picture —
// on the disk all along — waited for the session, the signing and the
// answer. Measured off a screen recording that day (60 fps, 5G): the
// shelf's two photos came 3.4 and 3.8 s after Explore's first frame,
// where the collection covers above them, public and cached, took 0.5.
//
// What it does not do: a picture never fetched is no sooner. Its old
// link is refused (one wasted request), and the new one draws it as
// before. A smaller rendition is the answer to that, and its own change.
//
// An expired link opens nothing, so keeping one gives away nothing the
// private bucket holds back.
//
// Pure, as `recents.ts` is: the read and the write are in the hook
// (`components/useSignedPhotos`), the parse and the pack are here where
// the coverage gate can see them.

/** One row, every reader: a path is a photo's and says whose only to
 *  the server, which decides which cards a reader is handed. */
export const LINKS_KEY = 'citycrew.signedLinks';

/**
 * How many links are kept. A link with its path and its hour is about
 * 650 characters (114 for the path, every one of the 76 on live that
 * day; 512 for the link, built to the storage API's shape), so 120 is
 * about 78,000 — a twentieth of what one row may hold
 * (`CACHE_MAX_CHARS`). It is the shelf, a person's first page (twenty
 * visits of up to three) and a place's reviews (ten of up to three)
 * with room over: what the next launch is likely to draw first.
 */
export const LINKS_KEPT = 120;

export type KeptLink = { url: string; until: number };

/**
 * Whatever storage handed back, as links safe to hand an image. Storage
 * is the input this module does not control; anything that is not a
 * list of `[path, url, until]` is dropped, and a lost link is only a
 * picture that waits as it used to.
 */
export function parseLinks(raw: string | null | undefined): Map<string, KeptLink> {
  const out = new Map<string, KeptLink>();
  if (!raw) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!Array.isArray(parsed)) return out;
  for (const row of parsed) {
    if (!Array.isArray(row)) continue;
    const [path, url, until] = row as unknown[];
    if (typeof path === 'string' && path && typeof url === 'string' && url && typeof until === 'number' && Number.isFinite(until)) {
      out.set(path, { url, until });
    }
  }
  return out;
}

/** The links to write: the `kept` that expire last, which are the ones
 *  signed last — a link is always signed for the same hour. */
export function packLinks(links: ReadonlyMap<string, KeptLink>, kept: number = LINKS_KEPT): string {
  const rows = [...links].map(([path, l]) => [path, l.url, l.until] as const);
  rows.sort((a, b) => b[2] - a[2]);
  return JSON.stringify(rows.slice(0, kept));
}
