// The pure catalog helpers. No React Native here, and none in what these
// import — that is the whole reason they were split out of `data.ts`.

import { describe, expect, it } from 'vitest';
import {
  chosenCoverOf, deskMayCover, cityCoverUri, cityOfList, coverOf, coverUriOf, heroPlace, fmtCount, fmtScore, holds, isFree, membersOf, nextSortOrder, photosOf, priceLabel, slugify, touchesCity, withPhotos,
} from './place';
import type { Collection, Place, PlacePhoto } from './types';

const photo = (p: Partial<PlacePhoto>): PlacePhoto => ({
  photo_uri: 'a', is_cover: false, is_hidden: false, sort_order: 0, attribution_name: null, ...p,
});

const place = (p: Partial<Place> = {}): Place => ({
  slug: 'p', name_en: 'P', name_vi: 'P', name_ja: null, category: 'food',
  is_featured: false, vibe_tags: [], neighborhood_en: null, neighborhood_vi: null,
  neighborhood_ja: null, address: null, lat: null, lng: null, rating: null,
  rating_count: null, price_display: null, price_vnd: null, duration_min: null,
  duration_max: null, desc_en: null, desc_vi: null, desc_ja: null, emoji: null,
  opening_hours: null, website: null, phone: null, place_photos: [], ...p,
});

const collection = (c: Partial<Collection> = {}): Collection => ({
  slug: 'c', title_en: 'C', title_vi: 'C', title_ja: null, desc_en: null,
  desc_vi: null, desc_ja: null, curator_handle: null, cover: null,
  collection_places: [], ...c,
});

describe('withPhotos', () => {
  const cover = photo({ id: 'c', is_cover: true });
  const rest = [photo({ id: 'x', sort_order: 1 }), photo({ id: 'y', sort_order: 2 })];

  it('takes the whole set when it leads with the catalog’s cover', () => {
    const p = place({ place_photos: [cover] });
    expect(photosOf(withPhotos(p, [...rest, cover])).map((ph) => ph.id)).toEqual(['c', 'x', 'y']);
  });

  it('keeps the cover alone while the set still leads with an older one', () => {
    // The keeper has just made `x` the cover; the set was fetched before.
    const p = place({ place_photos: [photo({ id: 'x', is_cover: true })] });
    expect(withPhotos(p, [cover, ...rest])).toBe(p);
  });

  it('keeps the place as it is until the set arrives', () => {
    const p = place({ place_photos: [cover] });
    expect(withPhotos(p, undefined)).toBe(p);
  });

  it('takes an empty set for a place with no photographs', () => {
    const p = place();
    expect(withPhotos(p, [])).toEqual(p);
  });
});

describe('photosOf', () => {
  it('puts the cover first, whatever its sort order', () => {
    const p = place({ place_photos: [
      photo({ photo_uri: 'b', sort_order: 1 }),
      photo({ photo_uri: 'cover', sort_order: 9, is_cover: true }),
      photo({ photo_uri: 'a', sort_order: 0 }),
    ] });
    expect(photosOf(p).map((x) => x.photo_uri)).toEqual(['cover', 'a', 'b']);
  });

  it('drops hidden photos', () => {
    const p = place({ place_photos: [
      photo({ photo_uri: 'shown' }),
      photo({ photo_uri: 'hidden', is_hidden: true }),
    ] });
    expect(photosOf(p).map((x) => x.photo_uri)).toEqual(['shown']);
  });

  it('leaves the original array alone', () => {
    const photos = [photo({ photo_uri: 'a', sort_order: 1 }), photo({ photo_uri: 'b', sort_order: 0 })];
    photosOf(place({ place_photos: photos }));
    expect(photos.map((x) => x.photo_uri)).toEqual(['a', 'b']);
  });

  it('has no cover when every photo is hidden', () => {
    expect(coverOf(place({ place_photos: [photo({ is_cover: true, is_hidden: true })] }))).toBeUndefined();
  });
});

// Explore's hero and a profile with nothing of its own read one pick.
describe('heroPlace and cityCoverUri', () => {
  const pic = (uri: string) => [photo({ photo_uri: uri })];
  const plain = place({ slug: 'plain', place_photos: pic('plain.jpg') });
  const bare = place({ slug: 'bare', is_featured: true, vibe_tags: ['views'] });
  const featured = place({ slug: 'featured', is_featured: true, place_photos: pic('featured.jpg') });
  const view = place({ slug: 'view', is_featured: true, vibe_tags: ['food', 'views'], place_photos: pic('view.jpg') });
  const night = place({ slug: 'night', is_featured: true, vibe_tags: ['nightlife'], place_photos: pic('night.jpg') });
  const pinned = place({ slug: 'pinned', place_photos: pic('pinned.jpg') });

  it('takes the pinned place, then a featured view or night, then a featured one, then any with a photo', () => {
    const all = [plain, bare, featured, view, night, pinned];
    expect(heroPlace(all, 'pinned')).toBe(pinned);
    expect(heroPlace(all)).toBe(view);
    expect(heroPlace([plain, featured, night])).toBe(night);
    expect(heroPlace([plain, bare, featured])).toBe(featured);
    expect(heroPlace([bare, plain])).toBe(plain);
    expect(heroPlace([bare])).toBeUndefined();
  });

  it('passes over a pinned slug that matches nothing with a photo', () => {
    expect(heroPlace([plain, bare], 'bare')).toBe(plain);
    expect(heroPlace([plain], 'gone')).toBe(plain);
  });

  it('wears the desk’s photograph of the city before any place’s', () => {
    expect(cityCoverUri({ hero_photo_uri: 'city.jpg', hero_place_slug: 'pinned' }, [pinned])).toBe('city.jpg');
    expect(cityCoverUri({ hero_photo_uri: null, hero_place_slug: 'pinned' }, [plain, pinned])).toBe('pinned.jpg');
    expect(cityCoverUri({ hero_photo_uri: null, hero_place_slug: null }, [plain])).toBe('plain.jpg');
  });

  it('has nothing for a city with no photograph, or no city', () => {
    expect(cityCoverUri({ hero_photo_uri: null, hero_place_slug: null }, [bare])).toBeUndefined();
    expect(cityCoverUri(null, [])).toBeUndefined();
    expect(cityCoverUri(undefined, [plain])).toBe('plain.jpg');
  });
});

describe('coverUriOf', () => {
  const first = place({ slug: 'first', place_photos: [photo({ photo_uri: 'first.jpg' })] });
  const second = place({ slug: 'second', place_photos: [photo({ photo_uri: 'second.jpg' })] });

  it('wears the cover its owner chose over any place’s', () => {
    expect(coverUriOf(collection({ cover: { photo_uri: 'chosen.jpg' } }), [first])).toBe('chosen.jpg');
  });

  it('falls back to the first place’s cover, not any other', () => {
    expect(coverUriOf(collection(), [first, second])).toBe('first.jpg');
  });

  // The first place is what the owner put on top, so a first place with
  // nothing to show leaves the card bare rather than reaching further down.
  it('wears nothing when the first place has no photograph, or there is none', () => {
    expect(coverUriOf(collection(), [place(), second])).toBeUndefined();
    expect(coverUriOf(collection(), [])).toBeUndefined();
  });
});

// The desk fills the gap an owner left, and nothing an owner filled
// (owner, 13 Dec 2026).
describe('deskMayCover', () => {
  const rows = [{ sort_order: 0, places: { slug: 'first' } }];
  const cover = (slug: string) => ({ id: 'ph', photo_uri: 'chosen.jpg', place: { slug } });
  const open = { cover: null, collection_places: rows, is_public: true };

  it('is an editor’s, on a public list with no cover chosen', () => {
    expect(deskMayCover(open, true)).toBe(true);
    expect(deskMayCover(open, false)).toBe(false);
  });

  it('is nobody’s once a cover is chosen, and the desk’s again when that cover’s place has left', () => {
    expect(deskMayCover({ ...open, cover: cover('first') }, true)).toBe(false);
    expect(deskMayCover({ ...open, cover: cover('gone') }, true)).toBe(true);
  });

  it('stops at a list that is not public, or does not say', () => {
    expect(deskMayCover({ ...open, is_public: false }, true)).toBe(false);
    expect(deskMayCover({ cover: null, collection_places: rows }, true)).toBe(false);
  });
});

// A chosen cover is a photograph of one place, and nothing clears it when
// that place is taken out of the list (owner, 16 Nov 2026): 1 of the 34
// live lists with a chosen cover was wearing a place it no longer held.
describe('chosenCoverOf', () => {
  const rows = (...slugs: string[]) => slugs.map((slug, i) => ({ sort_order: i, places: { slug } }));
  const chosen = (slug?: string | null) => ({
    id: 'ph', photo_uri: 'chosen.jpg', ...(slug === undefined ? {} : { place: slug ? { slug } : null }),
  });

  it('is the chosen cover while its place is in the list, wherever in it', () => {
    const cover = chosen('second');
    expect(chosenCoverOf(collection({ cover, collection_places: rows('first', 'second') }))).toBe(cover);
  });

  it('is no cover once its place has left the list, or the list is empty', () => {
    expect(chosenCoverOf(collection({ cover: chosen('gone'), collection_places: rows('first', 'second') }))).toBeNull();
    expect(chosenCoverOf(collection({ cover: chosen('gone'), collection_places: [] }))).toBeNull();
  });

  // The list's own rows, not the places the catalog has resolved: a row
  // whose place the reader cannot see is still a row, and is not the one.
  it('reads the list’s rows, and passes over one whose place is withheld', () => {
    const withheld = [{ sort_order: 0, places: null }, ...rows('second')];
    expect(chosenCoverOf(collection({ cover: chosen('second'), collection_places: withheld }))).not.toBeNull();
    expect(chosenCoverOf(collection({ cover: chosen('gone'), collection_places: withheld }))).toBeNull();
  });

  // A row from a launch cache written before the cover said whose it is,
  // and a cover whose place the reader may not see: nothing says the
  // place is gone, so the cover stays.
  it('keeps a cover that does not say whose it is', () => {
    for (const cover of [chosen(), chosen(null)]) {
      expect(chosenCoverOf(collection({ cover, collection_places: rows('first') }))).toBe(cover);
    }
  });

  it('is nothing where nothing was chosen', () => {
    expect(chosenCoverOf(collection({ collection_places: rows('first') }))).toBeNull();
  });
});

describe('coverUriOf, of a cover whose place has left', () => {
  const first = place({ slug: 'first', place_photos: [photo({ photo_uri: 'first.jpg' })] });
  const list = (of: string) => collection({
    cover: { id: 'ph', photo_uri: 'chosen.jpg', place: { slug: of } },
    collection_places: [{ sort_order: 0, places: { slug: 'first' } }],
  });

  it('falls back to the first place, as a list with no cover does', () => {
    expect(coverUriOf(list('gone'), [first])).toBe('first.jpg');
    expect(coverUriOf(list('first'), [first])).toBe('chosen.jpg');
  });

  // Judged by the list's rows: a member the loaded catalog does not hold
  // yet leaves `members` short, and the chosen cover is still the list's.
  it('keeps the chosen cover while the members have not arrived', () => {
    expect(coverUriOf(list('first'), [])).toBe('chosen.jpg');
  });
});

describe('isFree', () => {
  it('is true only when the price is explicitly nothing', () => {
    expect(isFree(place({ price_vnd: 0 }))).toBe(true);
    expect(isFree(place({ price_display: '0₫' }))).toBe(true);
    expect(isFree(place({ price_display: '0đ' }))).toBe(true);
  });

  // The distinction the function exists for: nobody has said what this
  // costs, which is not the same as saying it costs nothing.
  it('is false when no price is known at all', () => {
    expect(isFree(place())).toBe(false);
  });

  it('is false for a real price', () => {
    expect(isFree(place({ price_vnd: 50000 }))).toBe(false);
  });
});

describe('priceLabel', () => {
  it('prefers the curated display string', () => {
    expect(priceLabel(place({ price_display: '~60k ₫', price_vnd: 999 }))).toBe('~60k ₫');
  });

  it('derives thousands from the number when there is no string', () => {
    expect(priceLabel(place({ price_vnd: 60000 }))).toBe('60k₫');
  });

  it('keeps a free place distinguishable from an unpriced one', () => {
    expect(priceLabel(place({ price_vnd: 0 }))).toBe('0k₫');
    expect(priceLabel(place())).toBeNull();
  });
});

describe('fmtScore', () => {
  it('always prints one decimal, so a whole score reads as a score', () => {
    expect(fmtScore(5)).toBe('5.0');
    expect(fmtScore(4)).toBe('4.0');
    expect(fmtScore(4.6)).toBe('4.6');
  });
  it('writes the Vietnamese decimal comma, and the point everywhere else', () => {
    expect(fmtScore(4.6, 'vi')).toBe('4,6');
    expect(fmtScore(5, 'vi')).toBe('5,0');
    for (const lang of ['en', 'ja', 'zh', 'zh-Hant'] as const) expect(fmtScore(4.6, lang)).toBe('4.6');
  });
});

describe('fmtCount', () => {
  it('leaves counts under a thousand alone', () => {
    expect(fmtCount(1)).toBe('1');
    expect(fmtCount(999)).toBe('999');
  });

  it('abbreviates thousands to one decimal', () => {
    expect(fmtCount(1000)).toBe('1k');
    expect(fmtCount(1800)).toBe('1.8k');
    expect(fmtCount(10100)).toBe('10.1k');
  });

  it('writes the Vietnamese decimal comma in a thousand, and leaves a small count alone', () => {
    expect(fmtCount(18162, 'vi')).toBe('18,2k');
    expect(fmtCount(1000, 'vi')).toBe('1k');
    expect(fmtCount(972, 'vi')).toBe('972');
    expect(fmtCount(18162, 'ja')).toBe('18.2k');
  });

  it('renders nothing at all for absent or zero counts', () => {
    expect(fmtCount(0)).toBe('');
    expect(fmtCount(null)).toBe('');
    expect(fmtCount(undefined)).toBe('');
  });
});

describe('slugify', () => {
  it('strips Vietnamese diacritics so accented and plain titles agree', () => {
    expect(slugify('Cà phê sáng')).toBe('ca-phe-sang');
    expect(slugify('Ca phe sang')).toBe('ca-phe-sang');
  });

  // đ is a distinct letter, not a d with a mark, so no normalisation form
  // takes it apart — neither NFD nor NFKD. The explicit replace stays.
  it('handles đ, which decomposition alone would leave behind', () => {
    expect(slugify('Đà Nẵng')).toBe('da-nang');
  });

  // ── the styled-name bug ──
  //
  // This shipped in production. The place importer shares this rule and
  // wrote a row whose key is literally `place`, because the café is named
  // in Mathematical Bold and NFD — canonical decomposition — does not
  // touch a codepoint that merely *looks* like a letter. Every character
  // was stripped and the fallback fired.
  //
  // A slug is the app's key: deep links, membership, the planner's
  // tie-break. Two unslugifiable names in a row is a collision.
  it('reads a name written in styled characters', () => {
    expect(slugify('\u{1D402}\u{1D42B}\u{1D42E}\u{1D426}\u{1D41B}\u{1D42C}')).toBe('crumbs');
  });

  it('keeps fullwidth digits a NFD pass would have thrown away', () => {
    expect(slugify('\uFF13\uFF23 Roastery')).toBe('3c-roastery');
  });

  it('keeps a ligature whole rather than losing half of it', () => {
    expect(slugify('\uFB01nest Caf\u00E9')).toBe('finest-cafe');
  });

  // The half that must not change. Vietnamese diacritics are canonical, so
  // both forms take them apart identically — the switch to NFKD buys the
  // styled layer and costs nothing here.
  it('leaves Vietnamese exactly where it was', () => {
    expect(slugify('Mai Hỷ tea & dining')).toBe('mai-hy-tea-dining');
    expect(slugify('Caffeinerush Châu Long')).toBe('caffeinerush-chau-long');
    expect(slugify('Đông Đô')).toBe('dong-do');
  });

  it('collapses punctuation and trims the edges', () => {
    expect(slugify('  Weekend — coffee!!  ')).toBe('weekend-coffee');
  });

  it('falls back rather than returning an empty key', () => {
    expect(slugify('週末のコーヒー')).toBe('list');
    expect(slugify('!!!')).toBe('list');
  });

  it('caps the stem so a long title cannot run away with the key', () => {
    expect(slugify('a'.repeat(80))).toHaveLength(40);
  });
});

describe('holds', () => {
  const c = collection({ collection_places: [{ sort_order: 0, places: { slug: 'x' } }] });

  it('finds a member', () => expect(holds(c, 'x')).toBe(true));
  it('does not invent one', () => expect(holds(c, 'y')).toBe(false));
  it('survives a row whose place went missing', () => {
    expect(holds(collection({ collection_places: [{ sort_order: 0, places: null }] }), 'x')).toBe(false);
  });
});

// After the last member, never at the count: the count collides with a
// surviving position once anything earlier has been removed.
describe('nextSortOrder', () => {
  it('is 0 for an empty list', () => expect(nextSortOrder(collection({ collection_places: [] }))).toBe(0));
  it('goes after the highest position, not at the member count', () => {
    const gappy = collection({ collection_places: [
      { sort_order: 0, places: { slug: 'a' } },
      { sort_order: 2, places: { slug: 'c' } },
    ] });
    expect(nextSortOrder(gappy)).toBe(3);
  });
  it('counts a row whose place went missing, which still holds its position', () => {
    expect(nextSortOrder(collection({ collection_places: [
      { sort_order: 4, places: null },
      { sort_order: 1, places: { slug: 'a' } },
    ] }))).toBe(5);
  });
});

describe('membersOf', () => {
  const hanoiPlace = place({ slug: 'h' });

  // RLS can hide the place behind a join row, so the row survives and its
  // `places` does not. Dropping it beats rendering a hole in the list.
  it('skips a join row whose place is not there', () => {
    const c = collection({ collection_places: [
      { sort_order: 1, places: null },
      { sort_order: 2, places: { slug: 'h' } },
    ] });
    expect(membersOf(c, [hanoiPlace])).toEqual([hanoiPlace]);
  });

  it('resolves slugs against the catalog, in sort order', () => {
    const c = collection({ collection_places: [
      { sort_order: 2, places: { slug: 'b' } },
      { sort_order: 1, places: { slug: 'a' } },
    ] });
    const catalog = [place({ slug: 'a' }), place({ slug: 'b' })];
    expect(membersOf(c, catalog).map((p) => p.slug)).toEqual(['a', 'b']);
  });

  it('drops members the catalog does not have', () => {
    const c = collection({ collection_places: [{ sort_order: 0, places: { slug: 'gone' } }] });
    expect(membersOf(c, [])).toEqual([]);
  });

  // The reason a personal list keeps working after a change of city: it
  // carries its own places and never consults the catalog.
  it('prefers embedded members over the catalog', () => {
    const c = collection({ members: [hanoiPlace], collection_places: [] });
    expect(membersOf(c, [])).toEqual([hanoiPlace]);
  });

  it('trusts an embedded empty list rather than falling through to slugs', () => {
    const c = collection({
      members: [],
      collection_places: [{ sort_order: 0, places: { slug: 'a' } }],
    });
    expect(membersOf(c, [place({ slug: 'a' })])).toEqual([]);
  });
});

describe('touchesCity', () => {
  const hanoi = place({ slug: 'h', city_id: 'hanoi' });
  const saigon = place({ slug: 's', city_id: 'hcmc' });

  it('shows a list in the city its places are in', () => {
    expect(touchesCity([hanoi], 'hanoi')).toBe(true);
  });

  it('hides one whose places are all somewhere else', () => {
    expect(touchesCity([saigon], 'hanoi')).toBe(false);
  });

  // The whole point. Before this, a list stamped Hanoi with a place in
  // Saigon was invisible in Saigon and one member short in Hanoi.
  it('shows a list in every city it reaches', () => {
    const mixed = [hanoi, saigon];
    expect(touchesCity(mixed, 'hanoi')).toBe(true);
    expect(touchesCity(mixed, 'hcmc')).toBe(true);
  });

  // One place is enough — no proportion, no majority. A member is a
  // reason to appear, and the alternative is a list disappearing from a
  // city it demonstrably has something in.
  it('needs one member, not a share of them', () => {
    expect(touchesCity([hanoi, hanoi, hanoi, saigon], 'hcmc')).toBe(true);
  });

  it('hides an empty list from every city', () => {
    expect(touchesCity([], 'hanoi')).toBe(false);
    expect(touchesCity([], null)).toBe(false);
  });

  // During city bootstrap. Answering "no" here would empty the shelf for
  // a frame; answering the older question keeps it exactly as it was.
  it('falls back to "has anything at all" before a city is chosen', () => {
    expect(touchesCity([saigon], undefined)).toBe(true);
  });

  // A row fetched by a build that did not ask for `city_id` matches
  // nothing rather than everything. Silent absence beats silent
  // wrongness, and PLACE_COLS asks for the column precisely so this case
  // stays theoretical.
  it('does not match a member with no city on it', () => {
    expect(touchesCity([place({ slug: 'x' })], 'hanoi')).toBe(false);
  });
});

// The city Search answers in when it is opened from a list (owner, 23 Oct
// 2026): most of its places, the city on screen in a tie it is part of,
// and the city on screen for a list with nothing in it.
describe('cityOfList', () => {
  const at = (...cities: (string | null)[]) => collection({
    members: cities.map((city_id, i) => place({ slug: `p${i}`, city_id } as Partial<Place>)),
  });
  it('is the city most of the list’s places are in', () => {
    expect(cityOfList(at('hue', 'hanoi', 'hue'), 'hanoi')).toBe('hue');
  });
  it('keeps the city on screen in a tie it is part of', () => {
    expect(cityOfList(at('hue', 'hanoi'), 'hanoi')).toBe('hanoi');
    expect(cityOfList(at('hanoi', 'hue'), 'hanoi')).toBe('hanoi');
  });
  it('takes the first to get there, in the list’s order, in a tie it is not part of', () => {
    expect(cityOfList(at('hue', 'dalat'), 'hanoi')).toBe('hue');
    expect(cityOfList(at('dalat', 'hue'), 'hanoi')).toBe('dalat');
  });
  it('takes the city on screen for a list with no places, or none it can place', () => {
    expect(cityOfList(collection({ members: [] }), 'hanoi')).toBe('hanoi');
    expect(cityOfList(collection(), 'hanoi')).toBe('hanoi');
    expect(cityOfList(at(null), 'hanoi')).toBe('hanoi');
    expect(cityOfList(at('hue'), null)).toBe('hue');
    expect(cityOfList(collection(), null)).toBeNull();
  });
});
