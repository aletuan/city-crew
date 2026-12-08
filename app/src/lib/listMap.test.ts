import { describe, expect, it } from 'vitest';
import { farKm, NEAR_KM, pinnable, reachOf } from './listMap';

// The list the feature was drawn from: seven cafés around Hoàn Kiếm, in
// the list's own order (live, 8 Dec 2026).
const LIST = [
  { slug: 'starbucks-reserve', lat: 21.0292532, lng: 105.8502676 },
  { slug: 'nyna', lat: 21.0229327, lng: 105.855407 },
  { slug: 'folders', lat: 21.0193355, lng: 105.848513 },
  { slug: 'terra', lat: 21.0252843, lng: 105.8551073 },
  { slug: 'black-market', lat: 21.0260765, lng: 105.8435939 },
  { slug: 'xofa', lat: 21.0293721, lng: 105.8435468 },
  { slug: 'tranquil', lat: 21.0325127, lng: 105.845655 },
];

describe('pinnable', () => {
  it('keeps the places with somewhere to stand, in the list’s order', () => {
    const members = [LIST[0], { slug: 'nowhere', lat: null, lng: null }, { slug: 'half', lat: 21, lng: null }, { slug: 'unset' }, LIST[1]];
    expect(pinnable(members).map((p) => p.slug)).toEqual(['starbucks-reserve', 'nyna']);
  });
  it('keeps a place on the equator or the meridian: zero is somewhere', () => {
    expect(pinnable([{ lat: 0, lng: 0 }])).toHaveLength(1);
  });
  it('is nothing for a list with nothing in it', () => {
    expect(pinnable([])).toEqual([]);
  });
});

describe('reachOf', () => {
  it('measures to the nearest place, not to the first', () => {
    // By the lake, between Terra (4th) and the Starbucks (1st).
    const reach = reachOf({ lat: 21.0268, lng: 105.8528 }, LIST)!;
    expect(reach.near).toBe(true);
    expect(reach.km).toBeGreaterThan(0.2);
    expect(reach.km).toBeLessThan(0.4);
  });
  it('is near up to ten kilometres and far past it', () => {
    const north = (km: number) => ({ lat: LIST[6].lat + km / 111.19, lng: LIST[6].lng });
    expect(reachOf(north(NEAR_KM - 0.05), LIST)!.near).toBe(true);
    expect(reachOf(north(NEAR_KM + 0.05), LIST)!.near).toBe(false);
  });
  it('is far from another city, by about the distance there', () => {
    // Đà Lạt's market.
    const reach = reachOf({ lat: 11.9427, lng: 108.4369 }, LIST)!;
    expect(reach.near).toBe(false);
    expect(Math.round(reach.km / 10)).toBe(105);
  });
  it('has no answer with no place to measure to', () => {
    expect(reachOf({ lat: 21, lng: 105 }, [])).toBeNull();
  });
});

describe('farKm', () => {
  it('is whole kilometres', () => {
    expect(farKm(12.4)).toBe(12);
    expect(NEAR_KM).toBe(10);
    expect(farKm(1049.6)).toBe(1050);
  });
  it('never says the distance at which the reader would have been near', () => {
    expect(farKm(10.2)).toBe(11);
    expect(farKm(10.01)).toBe(11);
    expect(farKm(11.4)).toBe(11);
  });
});
