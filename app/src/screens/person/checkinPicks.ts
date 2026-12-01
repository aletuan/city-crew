// What the check-in picker offers (`CheckinPicker`), before a word is
// typed and after — `docs/profile-create-plan.md`, N2.
//
// Before: the places the reader is likeliest to mean without the phone
// knowing where it is. First where they have checked in before, newest
// first — a regular's café is the commonest second check-in — then what
// they saved and have not been to. The plan said "saved and lately
// seen"; the app keeps no list of places lately opened (only searches,
// `lib/recents`), and one kept for this alone was not worth a store.
// "Near you" is N3 and goes above both.
//
// After: the catalog's own search (`findPlaces`), exact hits only. Its
// second tier — places of a *kind* the words name — answers "somewhere
// like this", which is not the question of somebody standing in one.

import type { Checkin } from '../../lib/checkin';
import { findPlaces, type TermMap } from '../../lib/search';
import type { Place } from '../../lib/data';

/** Rows a shelf holds: five, as "near you" will (owner, 1 Dec 2026) — a
 *  list to choose from at a glance, not one to read. */
export const SHELF = 5;
/** Rows of an answer. A bound and not a measurement: a name typed in
 *  full has one or two hits, and twenty is already three sheets of rows
 *  that a fourth letter would have cut. */
export const HITS = 20;

export function shelves(
  places: readonly Place[], saved: ReadonlySet<string>, visits: readonly Pick<Checkin, 'place_slug' | 'at'>[],
): { been: Place[]; saved: Place[] } {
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
