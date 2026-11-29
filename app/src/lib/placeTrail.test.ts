// The list a place was opened from, as its page draws it — `placeTrail`.
import { describe, expect, it } from 'vitest';
import type { Place } from './types';
import { placeIn, trailOf } from './placeTrail';

const place = (slug: string, name: string, over: Record<string, unknown> = {}) =>
  ({ slug, name_en: name, name_vi: `${name} (vi)`, name_ja: null, place_photos: [], ...over } as unknown as Place);

describe('trailOf', () => {
  it('keeps the list\u2019s name and its places in the order given', () => {
    const trail = trailOf('Pizza night', [place('b', 'Bravo'), place('a', 'Alpha')], 'en');
    expect(trail.title).toBe('Pizza night');
    expect(trail.places.map((p) => p.slug)).toEqual(['b', 'a']);
  });

  // The brand, as the place's own page titles it: the half after a dash
  // is a branch or a tagline, and a chip has room for neither.
  it('names each place by its brand, in the reader\u2019s language', () => {
    const cong = place('cong', 'Cộng Cà Phê - Old Quarter', { name_vi: 'Cộng Cà Phê - Phố Cổ' });
    expect(trailOf('x', [cong], 'en').places[0].name).toBe('Cộng Cà Phê');
    expect(trailOf('x', [place('p', 'Pho 10')], 'vi').places[0].name).toBe('Pho 10 (vi)');
  });

  it('carries the cover the list showed, and the emoji for a place with no photograph', () => {
    const shot = place('s', 'Shot', {
      emoji: '☕',
      place_photos: [{ photo_uri: 'b.jpg', sort_order: 1 }, { photo_uri: 'a.jpg', sort_order: 0, is_cover: true }],
    });
    expect(trailOf('x', [shot], 'en').places[0]).toEqual({ slug: 's', name: 'Shot', cover: 'a.jpg', emoji: '☕' });
    expect(trailOf('x', [place('n', 'None')], 'en').places[0]).toEqual({ slug: 'n', name: 'None', cover: null, emoji: null });
  });
});

describe('placeIn', () => {
  const trail = trailOf('x', [place('a', 'A'), place('b', 'B'), place('c', 'C')], 'en');

  it('says where a place stands and which comes after it', () => {
    expect(placeIn(trail, 'a')).toEqual({ at: 0, next: trail.places[1] });
    expect(placeIn(trail, 'b')).toEqual({ at: 1, next: trail.places[2] });
  });

  // The list does not wrap round.
  it('has nothing after the last', () => {
    expect(placeIn(trail, 'c')).toEqual({ at: 2, next: null });
  });

  it('is nothing with no trail, for a list of one, or for a place that is not in it', () => {
    expect(placeIn(undefined, 'a')).toBeNull();
    expect(placeIn(trailOf('x', [place('a', 'A')], 'en'), 'a')).toBeNull();
    expect(placeIn(trail, 'z')).toBeNull();
  });
});
