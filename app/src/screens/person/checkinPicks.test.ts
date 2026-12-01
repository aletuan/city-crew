// What the check-in picker offers: where you have been, newest first and
// once each; then what you saved; and the catalog's exact hits for a name.

import { describe, expect, it } from 'vitest';
import type { Place } from '../../lib/data';
import { HITS, hitsFor, SHELF, shelves } from './checkinPicks';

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
