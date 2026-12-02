// What the check-in picker offers (`CheckinPicker`), before a word is
// typed and after — `docs/profile-create-plan.md`, N2.
//
// Before: the places the reader is likeliest to mean without the phone
// knowing where it is. First where they have checked in before, newest
// first — a regular's café is the commonest second check-in — then what
// they saved and have not been to. The plan said "saved and lately
// seen"; the app keeps no list of places lately opened (only searches,
// `lib/recents`), and one kept for this alone was not worth a store.
//
// Above both, once the phone says where it is: the places nearest it
// (N3). The rule is a number of places, with a distance only as its
// ceiling — the catalog is too uneven for a radius. Standing at a
// published place on 1 Dec 2026, the others within 300 m were 7 at the
// median in Sài Gòn, 9 in Hà Nội, 2 in Đà Lạt and 1 in Đà Nẵng; within
// 500 m, 20, 19, 6 and 5, and 71 at the most. So: the five nearest, and
// more of them when asked. Never the nearest one alone: in Sài Gòn a
// tenth of the places have another within 9 m, which no phone's fix
// tells apart. (`docs/profile-create-plan.md` has the table.)
//
// The ceiling is 2 km (owner, 1 Dec 2026, the evening the list first ran
// on a phone). It began at 300 m, reaching 500 m on a press: the
// distance at which more than half of the two large cities' places have
// five neighbours. That is the catalog measured from its own places; a
// reader is as often somewhere it is thin, and there 300 m is an empty
// shelf beside a place 400 m off. With the rows held to five the ceiling
// costs nothing where the catalog is dense — the five nearest are the
// same five — and where it is thin the shelf has something on it. What
// it gives up: a fifth row 1.8 km away is not "where I am", and the
// distance on each row is what says so.

import type { Checkin } from '../../lib/checkin';
import { distanceKm } from '../../lib/geo';
import { findPlaces, type TermMap } from '../../lib/search';
import type { Place } from '../../lib/data';

/** Rows a shelf holds: five, as "near you" will (owner, 1 Dec 2026) — a
 *  list to choose from at a glance, not one to read. */
export const SHELF = 5;
/** Rows of an answer. A bound and not a measurement: a name typed in
 *  full has one or two hits, and twenty is already three sheets of rows
 *  that a fourth letter would have cut. */
export const HITS = 20;

/** "Near you" is within this of the phone, in metres — see the top. */
export const NEAR_M = 2000;
/** Rows of the longer list, asked for: three shelves' worth. A bound, as
 *  `HITS` is: 52 places stand within 500 m at the ninetieth percentile in
 *  Sài Gòn, and the sixteenth nearest is nobody's "here". */
export const NEAR_MORE = 15;

export type Near = { place: Place; km: number };

/**
 * The city the phone is in: the one whose centre is nearest, of those it
 * stands within the radius of; none, standing outside them all.
 *
 * The sheet answers for this city and not the one chosen on Explore
 * (owner, 2 Dec 2026). It answered for the chosen one, and a reader who
 * landed in Hà Nội with Explore still on Sài Gòn was told there was no
 * place within 2 km and none by the name typed — which reads as the app
 * not having the place, the one thing a check-in must not say wrongly.
 * A check-in is about where you are; Explore's city is about where you
 * are looking.
 *
 * Nearest centre, not first match: the desk's radii (20–25 km) do not
 * overlap today, and the day two do — Hội An is 24 km from Đà Nẵng's
 * centre — the nearer centre is the city a person would name.
 */
export function cityAt<C extends { center_lat: number; center_lng: number; radius_km: number }>(
  cities: readonly C[], at: { lat: number; lng: number },
): C | null {
  let best: C | null = null;
  let bestKm = Infinity;
  for (const c of cities) {
    const km = distanceKm(at.lat, at.lng, c.center_lat, c.center_lng);
    if (km <= c.radius_km && km < bestKm) { best = c; bestKm = km; }
  }
  return best;
}

/** The places nearest `at`, nearest first, none further than `withinM`. */
export function nearby(places: readonly Place[], at: { lat: number; lng: number }, withinM: number, rows: number): Near[] {
  const out: Near[] = [];
  for (const place of places) {
    if (place.lat == null || place.lng == null) continue;
    const km = distanceKm(at.lat, at.lng, place.lat, place.lng);
    if (km * 1000 <= withinM) out.push({ place, km });
  }
  return out.sort((a, b) => a.km - b.km).slice(0, rows);
}

/** `skip`: the places already drawn as near, so none stands twice. */
export function shelves(
  places: readonly Place[], saved: ReadonlySet<string>, visits: readonly Pick<Checkin, 'place_slug' | 'at'>[],
  skip: ReadonlySet<string> = new Set(),
): { been: Place[]; saved: Place[] } {
  places = places.filter((p) => !skip.has(p.slug));
  const bySlug = new Map(places.map((p) => [p.slug, p]));
  const been: Place[] = [];
  for (const v of [...visits].sort((a, b) => b.at.localeCompare(a.at))) {
    const p = bySlug.get(v.place_slug);
    // Once each, and only what the catalog on screen holds: a visit in
    // another city has no row to draw here.
    if (p && !been.includes(p)) been.push(p);
  }
  const top = been.slice(0, SHELF);
  return { been: top, saved: places.filter((p) => saved.has(p.slug) && !top.includes(p)).slice(0, SHELF) };
}

export function hitsFor(places: readonly Place[], query: string, terms: TermMap): Place[] {
  return findPlaces(places, query, terms).hits.slice(0, HITS);
}
