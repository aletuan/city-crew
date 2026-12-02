// What the check-in picker offers: where you have been, newest first and
// once each; then what you saved; and the catalog's exact hits for a name.

import { describe, expect, it } from 'vitest';
import type { Place } from '../../lib/data';
import { cityAt, HITS, hitsFor, NEAR_M, NEAR_MORE, nearby, SHELF, shelves } from './checkinPicks';

const place = (slug: string, name = slug): Place => ({ slug, name_en: name, name_vi: name, categories: ['cafes'] }) as unknown as Place;
const at = (place_slug: string, day: number) => ({ place_slug, at: `2026-11-${String(day).padStart(2, '0')}T10:00:00Z` });

describe('shelves', () => {
  const places = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((s) => place(s));

  it('lists where you have been newest first, each once', () => {
    const { been } = shelves(places, new Set(), [at('b', 3), at('a', 1), at('c', 5), at('a', 9)]);
    expect(been.map((p) => p.slug)).toEqual(['a', 'c', 'b']);
  });

  it('leaves out a visit to a place this catalog does not hold', () => {
    expect(shelves(places, new Set(), [at('elsewhere', 2), at('b', 1)]).been.map((p) => p.slug)).toEqual(['b']);
  });

  it('lists what you saved and have not been to, in the catalog’s order', () => {
    const { saved } = shelves(places, new Set(['f', 'a', 'd']), [at('a', 1)]);
    expect(saved.map((p) => p.slug)).toEqual(['d', 'f']);
  });

  it('holds five of each, and a place cut from the first shelf may stand on the second', () => {
    const visits = ['a', 'b', 'c', 'd', 'e', 'f'].map((s, i) => at(s, 20 - i));
    const out = shelves(places, new Set(places.map((p) => p.slug)), visits);
    expect(out.been.map((p) => p.slug)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(out.been).toHaveLength(SHELF);
    expect(out.saved.map((p) => p.slug)).toEqual(['f', 'g']);
  });

  it('leaves out what is already drawn as near, and fills the shelf from the rest', () => {
    const visits = ['a', 'b', 'c', 'd', 'e', 'f'].map((s, i) => at(s, 20 - i));
    const out = shelves(places, new Set(['a', 'g']), visits, new Set(['a', 'c']));
    expect(out.been.map((p) => p.slug)).toEqual(['b', 'd', 'e', 'f']);
    expect(out.saved.map((p) => p.slug)).toEqual(['g']);
  });

  it('is two empty shelves for somebody new', () => {
    expect(shelves(places, new Set(), [])).toEqual({ been: [], saved: [] });
  });
});

describe('hitsFor', () => {
  const places = [place('okkio', 'OKKIO Caffe'), place('slow', 'Café Slow'), place('pho', 'Phở Thìn')];

  it('finds a place by its name, whatever the accents', () => {
    expect(hitsFor(places, 'cafe slow', {}).map((p) => p.slug)).toEqual(['slow']);
  });

  it('is nothing for nothing typed, and nothing for a name not here', () => {
    expect(hitsFor(places, '  ', {})).toEqual([]);
    expect(hitsFor(places, 'zzz', {})).toEqual([]);
  });

  // "Somewhere like this" is the search screen's second tier, not ours.
  it('does not answer a kind with places of that kind', () => {
    expect(hitsFor(places, 'coffee', { cafes: ['coffee'] })).toEqual([]);
  });

  it('stops at twenty', () => {
    const many = Array.from({ length: HITS + 6 }, (_, i) => place(`bar-${i}`, `Bar ${i}`));
    expect(hitsFor(many, 'bar', {})).toHaveLength(HITS);
  });
});

// One degree of latitude is 111.2 km, so 0.001 is 111 m: the places
// below stand 111, 222, … m due north of the reader.
describe('nearby', () => {
  const here = { lat: 10.78, lng: 106.7 };
  const north = (slug: string, steps: number) => ({ ...place(slug), lat: here.lat + steps * 0.001, lng: here.lng }) as Place;
  const places = [north('far', 4), north('third', 3), north('first', 1), north('second', 2), north('edge', 4.4)];

  it('lists what stands within the distance, nearest first, each with how far', () => {
    const out = nearby(places, here, 300, SHELF);
    expect(out.map((n) => n.place.slug)).toEqual(['first', 'second']);
    expect(out.map((n) => Math.round(n.km * 1000))).toEqual([111, 222]);
  });

  it('takes more of them the further it reaches: 500 m adds the ones at 334, 445 and 489', () => {
    expect(nearby(places, here, 500, NEAR_MORE).map((n) => n.place.slug)).toEqual(['first', 'second', 'third', 'far', 'edge']);
  });

  it('holds no more rows than asked for, and keeps the nearest', () => {
    expect(nearby(places, here, 500, 2).map((n) => n.place.slug)).toEqual(['first', 'second']);
  });

  // The owner's ceiling (1 Dec 2026): 2 km, where it began at 300 m.
  it('reaches 2 km as the picker asks, and not past it', () => {
    const wide = [north('at-1900', 17.1), north('at-2100', 18.9), north('first', 1)];
    expect(NEAR_M).toBe(2000);
    expect(nearby(wide, here, NEAR_M, SHELF).map((n) => n.place.slug)).toEqual(['first', 'at-1900']);
  });

  it('counts a place at the distance itself as within it', () => {
    const onIt = { ...place('at'), lat: here.lat, lng: here.lng } as Place;
    expect(nearby([onIt], here, 0, SHELF).map((n) => n.place.slug)).toEqual(['at']);
  });

  it('passes over a place with nowhere on the map', () => {
    const lost = [{ ...place('no-lat'), lat: null, lng: 106.7 }, { ...place('no-lng'), lat: 10.78, lng: null }] as unknown as Place[];
    // However far is asked for: with no longitude a place is not "far", it is nowhere.
    expect(nearby(lost, here, Infinity, SHELF)).toEqual([]);
  });
});

// The desk's centres and radii for three cities; Hội An is 24 km from Đà
// Nẵng's centre, so a wide enough Đà Nẵng would hold it.
describe('cityAt', () => {
  const hcmc = { id: 'hcmc', center_lat: 10.7769, center_lng: 106.7009, radius_km: 25 };
  const danang = { id: 'danang', center_lat: 16.0544, center_lng: 108.2022, radius_km: 25 };
  const hoian = { id: 'hoian', center_lat: 15.8801, center_lng: 108.338, radius_km: 10 };

  it('is the city the phone stands inside, and none outside them all', () => {
    expect(cityAt([hcmc, danang], { lat: 16.06, lng: 108.21 })?.id).toBe('danang');
    expect(cityAt([hcmc, danang], { lat: 10.78, lng: 106.7 })?.id).toBe('hcmc');
    // Huế: 80 km from Đà Nẵng's centre.
    expect(cityAt([hcmc, danang], { lat: 16.4637, lng: 107.5909 })).toBeNull();
    expect(cityAt([], { lat: 10.78, lng: 106.7 })).toBeNull();
  });

  it('holds to the radius: just inside counts, just outside does not', () => {
    // 0.22° of latitude is 24.5 km; 0.23° is 25.6 km.
    expect(cityAt([hcmc], { lat: 10.7769 + 0.22, lng: 106.7009 })?.id).toBe('hcmc');
    expect(cityAt([hcmc], { lat: 10.7769 + 0.23, lng: 106.7009 })).toBeNull();
  });

  it('is the nearer centre where two cities both reach the phone, whichever is listed first', () => {
    // In Hội An's old town: 0 km from its centre, 24 from Đà Nẵng's.
    const there = { lat: 15.8801, lng: 108.338 };
    expect(cityAt([danang, hoian], there)?.id).toBe('hoian');
    expect(cityAt([hoian, danang], there)?.id).toBe('hoian');
  });
});
