// A collection's places on a map (owner, 8 Dec 2026): which of them can
// be pinned, and whether the reader is near enough to be on the map with
// them.
//
// The map is the places' and never the reader's. It opens fitted to the
// pins; and then asks, once and unasked, where the reader is (owner, 8
// Dec 2026, the evening of the day it shipped: with the question kept
// behind the crosshair, nobody could know that was where the distances
// were). A reader never asked is asked by iOS then, over the drawn map;
// one who has refused is not asked again by anything, and the map says
// nothing. The crosshair asks the same, and answers aloud. What happens
// next is `reachOf`'s answer:
//
//   - near: the map widens just enough to hold the reader and every pin,
//     and each place's card says how far it is;
//   - far: the map stays on the places, and — to a reader who pressed
//     the crosshair — says how far away they are.
//
// Why a far reader is not put on the map. The list the feature was drawn
// from (seven cafés around Hoàn Kiếm, 8 Dec 2026) is 1.5 km by 1.2 km. A
// reader twelve kilometres off would need a frame eight times as wide,
// in which seven pins are one heap — the fault Explore's map has when it
// fits every pin of a city (measured the same day: 97 × 110 km for
// Hanoi's 609 places, 10.7 × 8.8 km for the middle nine tenths). And a
// map taken to the reader instead has no place on it at all.

import { distanceKm } from './geo';

/**
 * How far the nearest place may be for the reader to count as there.
 *
 * Ten kilometres (owner, 8 Dec 2026; five until that evening, and he was
 * 4.8 km off when he tried it): across a city, not only "I could stop
 * by". NOT MEASURED — what a frame ten kilometres wider does to a small
 * list's pins is the heap described above, and nobody has looked at how
 * bad it is at the edge. One constant so it is one edit.
 */
export const NEAR_KM = 10;

type Spot = { lat: number; lng: number };
type MaybeSpot = { lat?: number | null; lng?: number | null };

/** The places that have somewhere to stand, in the list's own order. */
export function pinnable<P extends MaybeSpot>(members: readonly P[]): (P & Spot)[] {
  return members.filter((p): p is P & Spot => typeof p.lat === 'number' && typeof p.lng === 'number');
}

/**
 * The reader against the list's places: how far the nearest is, and
 * whether that is near. Null with no place to measure to.
 */
export function reachOf(here: Spot, pins: readonly Spot[]): { km: number; near: boolean } | null {
  if (!pins.length) return null;
  const km = Math.min(...pins.map((p) => distanceKm(here.lat, here.lng, p.lat, p.lng)));
  return { km, near: km <= NEAR_KM };
}

/**
 * A far distance as it is said: whole kilometres, and never fewer than
 * the threshold that made it far — 10.2 km must not be told as "about 10",
 * which is the distance at which the map would have shown the reader.
 */
export function farKm(km: number): number {
  return Math.max(NEAR_KM + 1, Math.round(km));
}
