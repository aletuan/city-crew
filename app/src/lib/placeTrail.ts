// The list a place was opened from, cut down to what its page draws of
// each of the list's places: a name and a picture (`placeDetail/Trail`).
//
// Made where the list is, by the screen that has it in the order and the
// filter its reader chose, and carried in the route — see `PlaceDetail`
// in `nav`.
import { coverOf } from './place';
import { localized } from './localized';
import { splitName } from './name';
import type { Lang } from './lang';
import type { Place } from './types';

/** A list's places as a place's page lists them. */
export type PlaceTrail = {
  title: string;
  places: { slug: string; name: string; cover: string | null; emoji: string | null }[];
};

/** The brand, as the place's own page titles it, and the cover the list
 *  showed; the emoji for a place with no photograph yet. */
export function trailOf(title: string, places: readonly Place[], lang: Lang): PlaceTrail {
  return {
    title,
    places: places.map((p) => ({
      slug: p.slug,
      name: splitName(localized(p, 'name', lang)).title,
      cover: coverOf(p)?.photo_uri ?? null,
      emoji: p.emoji ?? null,
    })),
  };
}

/** Where `slug` stands in the trail, and the place after it; null when
 *  there is no trail to speak of — none, a list of one, or a place that
 *  is not in it. */
export function placeIn(trail: PlaceTrail | undefined, slug: string): { at: number; next: PlaceTrail['places'][number] | null } | null {
  if (!trail || trail.places.length < 2) return null;
  const at = trail.places.findIndex((p) => p.slug === slug);
  if (at < 0) return null;
  return { at, next: trail.places[at + 1] ?? null };
}
