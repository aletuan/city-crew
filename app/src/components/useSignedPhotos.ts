// Links for check-in photos, wherever a visit is drawn with them (K4 of
// `docs/checkin-photos-plan.md`): a person's page, the check-ins list.
//
// ── one ask for a screenful ──
//
// The bucket is private, so every picture needs a signed link, and the
// link is a request. A page of twenty visits asks once, for every path
// it holds (`createSignedUrls` takes a list), not twenty times as the
// cards draw.
//
// ── kept for the app's life, not the screen's ──
//
// A link lives an hour (`SIGNED_FOR_S`). Held here, in the module, the
// list and the page and the page opened again share them: a path signed
// a minute ago is not asked for again, one signed fifty-five minutes ago
// is. Five minutes short of the hour, so a link handed to a card is not
// one that stops working while the card is looked at.
//
// The picture itself is cached by the photo's id (`cacheKey`, at the
// card), not by the link: the link changes every time it is asked for,
// and a cache keyed by it would fetch the same bytes each hour.
//
// A screen left open past the hour keeps the links it had. They are only
// read again by a picture that is not in the cache yet — a card scrolled
// to for the first time — and the next pull, or the next visit to the
// page, asks again. Rejected: a timer per screen to re-sign on the hour,
// for a case that costs one empty tile until a pull.

// ── and across launches ──
//
// The links are written to the phone as they are signed and read back
// once, by the first card that asks (`lib/signedLinks` has why: the
// picture on the disk is found by its id, and only needed a link — any
// link — to be asked for). A link read back is most often expired; it is
// handed to the card all the same, and signed again behind it exactly
// as a link past its hour always was. Nothing is asked of the bucket
// until the read is back, so a launch inside the hour signs nothing it
// already holds.

import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CheckinPhoto } from '../lib/checkin';
import { SIGNED_FOR_S, signCheckinPhotos } from '../lib/data';
import { LINKS_KEY, packLinks, parseLinks } from '../lib/signedLinks';

const kept = new Map<string, { url: string; until: number }>();
const MARGIN_S = 300;

/** The one read of the launch; null until a card asks. */
let read: Promise<void> | null = null;

/** The phone's links, under the ones this launch has signed already: a
 *  link signed a moment ago is not replaced by yesterday's. A phone
 *  that will not read is a phone with no links, as before. */
function remembered(): Promise<void> {
  read ??= AsyncStorage.getItem(LINKS_KEY).then((raw) => {
    for (const [path, link] of parseLinks(raw)) if (!kept.has(path)) kept.set(path, link);
  }, () => {});
  return read;
}

/** Forget every link, the phone's too — for tests, which share the
 *  module and the phone. */
export function forgetSignedPhotos() {
  kept.clear();
  read = null;
  AsyncStorage.removeItem(LINKS_KEY).catch(() => {});
}

/** A link already signed and still good, or null — for a screen that
 *  draws a photo the page under it has just signed (the check-in sheet
 *  over a card, 26 Nov 2026), so its first frame has the picture. */
export function keptLink(path: string): string | null {
  const k = kept.get(path);
  return k && k.until > Date.now() ? k.url : null;
}

/** Links signed elsewhere, kept for the next screen to find — and for
 *  the next launch. A write that fails costs that launch its first
 *  frame of pictures and nothing else. */
export function keepLinks(links: Record<string, string>) {
  const until = Date.now() + (SIGNED_FOR_S - MARGIN_S) * 1000;
  for (const [path, url] of Object.entries(links)) kept.set(path, { url, until });
  AsyncStorage.setItem(LINKS_KEY, packLinks(kept)).catch(() => {});
}

/**
 * A link for each of `photos`' paths, once the bucket has signed it or
 * the phone has remembered one; null before, for a path it would not
 * sign, and for everything while `on` is false (the switch off: nothing
 * is asked). A remembered link may be past its hour: it is for a picture
 * the phone already holds, and the new one follows.
 */
export function useSignedPhotos(photos: readonly CheckinPhoto[], on: boolean): (photo: CheckinPhoto) => string | null {
  const [, signed] = useState(0);
  const key = photos.map((p) => p.path).join('\n');

  useEffect(() => {
    if (!on || !key) return undefined;
    const first = read === null;
    remembered().then(() => {
      const paths = [...new Set(key.split('\n'))];
      // Only the first card of the launch waited for the read; the rest
      // found the links at their first frame and have nothing to redraw.
      if (first && paths.some((p) => kept.has(p))) signed((n) => n + 1);
      const now = Date.now();
      const need = paths.filter((p) => !((kept.get(p)?.until ?? 0) > now));
      if (need.length === 0) return;
      // An answer after the screen has gone is still kept, for the next
      // one; the render it asks for is nobody's, and React drops it.
      signCheckinPhotos(need).then((links) => {
        keepLinks(links);
        signed((n) => n + 1);
      }, () => {});
    });
    return undefined;
  }, [on, key]);

  return (photo) => (on ? kept.get(photo.path)?.url ?? null : null);
}
