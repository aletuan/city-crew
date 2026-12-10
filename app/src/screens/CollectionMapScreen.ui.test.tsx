// @vitest-environment jsdom
//
// A collection's places on a map (owner, 8 Dec 2026): which places are
// pinned, what the crosshair does for a reader who is near, far or
// nowhere, and the cards at the foot in the list's order.
//
// The map, the card and the deck are stood in for by what they are handed
// — each is tested on its own — so what is under test is this screen's
// wiring of them.
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '../uitest/render';
import type { Nav, RootRoute } from '../nav';
import type { Collection, Place } from '../lib/data';

const state = vi.hoisted(() => ({
  col: null as unknown,
  places: [] as unknown[],
  lang: 'en' as 'en' | 'vi',
  fix: 'denied' as unknown,
  map: null as Record<string, unknown> | null,
  deck: null as Record<string, unknown> | null,
  cards: [] as Record<string, unknown>[],
  row: null as Record<string, unknown> | null,
  uid: null as string | null,
  saved: new Set<string>(),
  visits: [] as { place_slug: string }[],
  checkin: true,
  askToSignIn: null as unknown as ReturnType<typeof vi.fn>,
  sheet: { on: false, up: false, setUp: () => {}, height: 440, rise: 0 } as { on: boolean; up: boolean; setUp: (up: boolean) => void; height: number; rise: number },
  sheets: [] as Record<string, unknown>[],
}));

vi.mock('../lib/i18n', () => ({
  useI18n: () => ({ lang: state.lang, t: (en: string, vi_: string) => (state.lang === 'vi' ? vi_ : en) }),
}));
vi.mock('../lib/readableList', () => ({ useReadableList: () => ({ col: state.col, me: null, owned: false, loading: false }) }));
vi.mock('../lib/catalog', () => ({ usePlaces: () => ({ data: state.places }) }));
vi.mock('../lib/city', () => ({ useCity: () => ({ city: { center_lat: 21.03, center_lng: 105.85 }, cities: [{ id: 'hanoi', tz: 'Asia/Ho_Chi_Minh' }] }) }));
vi.mock('../lib/auth', () => ({ useSession: () => ({ session: state.uid ? { user: { id: state.uid } } : null }) }));
vi.mock('../lib/save', () => ({
  useSavedSlugs: (enabled: boolean) => (enabled ? state.saved : new Set<string>()),
  useSaveActions: () => ({ askToSignIn: state.askToSignIn }),
}));
vi.mock('../lib/checkins', () => ({ useMyCheckins: () => ({ data: state.visits }) }));
vi.mock('../lib/useFlag', () => ({ useFlag: () => state.checkin }));
vi.mock('../lib/theme', () => ({ useScheme: () => ({ scheme: 'light' }) }));
vi.mock('../components/MapQuickFilters', async () => {
  const R = await import('react');
  return {
    MapQuickFilters: (p: { status: string; savedOnly: boolean; visitedOnly: boolean; light: boolean; onStatus: () => void; onSaved: () => void; onVisited?: () => void }) => R.createElement('div', { 'data-testid': 'quick', 'data-light': String(p.light) },
      R.createElement('button', { type: 'button', 'data-testid': 'quick-status', 'data-on': p.status, onClick: p.onStatus }),
      R.createElement('button', { type: 'button', 'data-testid': 'quick-saved', 'data-on': String(p.savedOnly), onClick: p.onSaved }),
      p.onVisited ? R.createElement('button', { type: 'button', 'data-testid': 'quick-visited', 'data-on': String(p.visitedOnly), onClick: p.onVisited }) : null),
    MapSaid: (p: { children: React.ReactNode }) => R.createElement('div', { 'data-testid': 'said' }, p.children),
  };
});
vi.mock('../lib/place', () => ({
  membersOf: (c: { slugs: string[] }, places: { slug: string }[]) => c.slugs.map((sl) => places.find((p) => p.slug === sl)).filter(Boolean),
}));
vi.mock('../lib/readerFix', () => ({ readerFix: async () => state.fix }));
vi.mock('../components/ui', async () => {
  const R = await import('react');
  return {
    Screen: (p: { title: string; onBack: () => void; children: React.ReactNode }) => R.createElement('div', null,
      R.createElement('h1', { 'data-testid': 'title' }, p.title),
      R.createElement('button', { type: 'button', 'data-testid': 'back', onClick: p.onBack }, 'back'),
      p.children),
    EmptyState: (p: { title: string; body: string; testID: string }) => R.createElement('div', { 'data-testid': p.testID }, `${p.title}|${p.body}`),
    useTabBarClearance: () => 100,
    UnderlineChoice: (p: { items: { key: string; label: string; icon?: string }[]; chosen: string | null; onPick: (k: string | null) => void; all: string; testID: string }) => {
      state.row = p as unknown as Record<string, unknown>;
      return R.createElement('div', { 'data-testid': p.testID },
        [{ key: null as string | null, label: p.all }, ...p.items].map((i) => R.createElement('button', {
          key: String(i.key), type: 'button', 'data-testid': `kind-${i.key ?? 'all'}`, 'aria-pressed': p.chosen === i.key, onClick: () => p.onPick(i.key),
        }, i.label)));
    },
  };
});
vi.mock('../components/PlacesMap', async () => {
  const R = await import('react');
  return { default: (p: Record<string, unknown>) => { state.map = p; return R.createElement('div', { 'data-testid': 'places-map' }); } };
});
vi.mock('./mapSheet/MapSheet', async () => {
  const R = await import('react');
  return {
    useMapSheet: () => state.sheet,
    MapSheetCard: (p: { place: { slug: string }; active: boolean; next?: string | null; position?: string; inset?: boolean; onOpen: () => void; children: React.ReactNode }) => {
      state.sheets.push(p as unknown as Record<string, unknown>);
      return R.createElement('div', { 'data-testid': `sheet-${p.place.slug}`, 'data-active': String(p.active), 'data-next': p.next ?? '', 'data-position': p.position ?? '' },
        p.children, R.createElement('button', { type: 'button', 'data-testid': `sheet-open-${p.place.slug}`, onClick: p.onOpen }));
    },
  };
});
vi.mock('../components/MapStrip', async () => {
  const R = await import('react');
  return { default: (p: { children: React.ReactNode; onGone: () => void }) => R.createElement('div', { 'data-testid': 'strip' },
    R.createElement('button', { type: 'button', 'data-testid': 'strip-gone', onClick: p.onGone }, 'gone'), p.children) };
});
vi.mock('../components/MapDeck', async () => {
  const R = await import('react');
  return { default: (p: { places: Place[]; renderCard: (pl: Place, swipe: object) => React.ReactNode } & Record<string, unknown>) => {
    state.deck = p;
    return R.createElement('div', { 'data-testid': 'deck' }, p.places.map((pl) => R.createElement('div', { key: pl.slug }, p.renderCard(pl, { next: () => {} }))));
  } };
});
vi.mock('../components/MapPlaceCard', async () => {
  const R = await import('react');
  return { default: (p: { place: Place; distanceKm: number | null; onPress: () => void } & Record<string, unknown>) => {
    state.cards.push(p);
    return R.createElement('button', { type: 'button', 'data-testid': `card-${p.place.slug}`, onClick: p.onPress },
      p.distanceKm == null ? 'no distance' : `${p.distanceKm.toFixed(2)} km`);
  } };
});

import CollectionMapScreen from './CollectionMapScreen';

// The list the feature was drawn from, in its own order (live, 8 Dec 2026).
const cafe = (slug: string, lat: number | null, lng: number | null) => ({ slug, name_en: slug, lat, lng, categories: ['cafes'] }) as unknown as Place;
const STARBUCKS = cafe('starbucks', 21.0292532, 105.8502676);
const NYNA = cafe('nyna', 21.0229327, 105.855407);
const TERRA = cafe('terra', 21.0252843, 105.8551073);
const NOWHERE = cafe('nowhere', null, null);
const list = (...members: Place[]) => ({
  slug: 'ho-guom', title_en: 'Study around Hoan Kiem', title_vi: 'Học bài & làm việc quanh Hồ Gươm', title_ja: null,
  slugs: members.map((m) => m.slug),
}) as unknown as Collection;

const nav = () => ({ navigate: vi.fn(), goBack: vi.fn() });
const show = (navigation = nav()) => {
  render(<CollectionMapScreen navigation={navigation as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
  return navigation;
};
const mapProps = () => state.map as {
  places: Place[]; selectedSlug: string | null; onSelect: (s: string | null) => void; categories: string[];
  origin: unknown; fallback: unknown; cities: unknown[]; onPickCity: (id: string) => void; onLocate: (unasked?: boolean) => Promise<unknown>; locateOnOpen?: boolean; edgePadding: Record<string, number>;
};
const choose = (slug: string | null) => act(async () => { mapProps().onSelect(slug); });
const locate = async () => { let got: unknown; await act(async () => { got = await mapProps().onLocate(); }); return got; };
const toast = () => screen.queryByTestId('collection-map-toast')?.textContent ?? null;

beforeEach(() => {
  state.places = [STARBUCKS, NYNA, TERRA, NOWHERE];
  state.col = list(STARBUCKS, NYNA, NOWHERE, TERRA);
  state.lang = 'en';
  state.fix = 'denied';
  state.map = null; state.deck = null; state.cards = []; state.row = null;
  state.sheet = { on: false, up: false, setUp: () => {}, height: 440, rise: 0 }; state.sheets = [];
  state.uid = null; state.saved = new Set(); state.visits = []; state.checkin = true; state.askToSignIn = vi.fn();
});

describe('the map', () => {
  it('is the list’s own places that stand somewhere, in the list’s order, under the list’s name', () => {
    show();
    expect(screen.getByTestId('title').textContent).toBe('Study around Hoan Kiem');
    expect(mapProps().places.map((p) => p.slug)).toEqual(['starbucks', 'nyna', 'terra']);
    // Each pin what its place is; no other city to go to.
    expect(mapProps().categories).toEqual([]);
    expect(mapProps().cities).toEqual([]);
    // The map asks for somewhere to send a tap on another city; with none
    // drawn there is no such tap, and the answer does nothing.
    expect(() => mapProps().onPickCity('dalat')).not.toThrow();
    // It opens on the places, not on the reader: no position is handed over.
    expect(mapProps().origin).toBeNull();
    expect(mapProps().fallback).toMatchObject({ lat: STARBUCKS.lat, lng: STARBUCKS.lng });
    // The foot clears the card and the tab bar under it.
    expect(mapProps().edgePadding).toEqual({ top: 24, right: 64, bottom: 224, left: 40 });
  });

  it('says its name in the reader’s language, and goes back', () => {
    state.lang = 'vi';
    const navigation = show();
    expect(screen.getByTestId('title').textContent).toBe('Học bài & làm việc quanh Hồ Gươm');
    fireEvent.click(screen.getByTestId('back'));
    expect(navigation.goBack).toHaveBeenCalledOnce();
  });

  it('says there is nothing to put on a map where no place stands anywhere, and draws none', () => {
    state.col = list(NOWHERE);
    show();
    expect(screen.getByTestId('collection-map-empty').textContent).toBe('Nothing to put on a map yet|None of this collection’s places has a location.');
    expect(screen.queryByTestId('places-map')).toBeNull();
  });

  it('draws nothing, and does not fall over, for a list it cannot find', () => {
    state.col = null;
    show();
    expect(screen.getByTestId('title').textContent).toBe('');
    expect(screen.getByTestId('collection-map-empty')).toBeTruthy();
  });
});

describe('the cards at the foot', () => {
  // Owner, 8 Dec 2026: a map of pins with nothing chosen said nothing
  // about any of them.
  it('open on the list’s first place that stands somewhere, without being asked', async () => {
    state.col = list(NOWHERE, NYNA, STARBUCKS);
    show();
    await act(async () => {});
    expect(mapProps().selectedSlug).toBe('nyna');
    expect(state.deck!.selectedSlug).toBe('nyna');
    expect((state.deck!.places as Place[]).map((p) => p.slug)).toEqual(['nyna', 'starbucks']);
  });

  it('open once the places arrive, for a screen that was there first', async () => {
    state.places = [];
    const r = render(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await act(async () => {});
    expect(screen.getByTestId('collection-map-empty')).toBeTruthy();
    state.places = [STARBUCKS, NYNA, TERRA, NOWHERE];
    r.rerender(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await act(async () => {});
    expect(mapProps().selectedSlug).toBe('starbucks');
  });

  it('are not handed back to a reader who put them away, when the list changes under them', async () => {
    const r = render(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await act(async () => {});
    await choose(null);
    expect(mapProps().selectedSlug).toBeNull();
    // A new first place: the list was put in another order.
    state.col = list(TERRA, STARBUCKS, NYNA);
    r.rerender(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await act(async () => {});
    expect(mapProps().selectedSlug).toBeNull();
  });

  it('are the list’s places in the list’s order, opened at the pin that was tapped', async () => {
    show();
    await choose('terra');
    expect((state.deck!.places as Place[]).map((p) => p.slug)).toEqual(['starbucks', 'nyna', 'terra']);
    expect(state.deck!.selectedSlug).toBe('terra');
    expect(mapProps().selectedSlug).toBe('terra');
  });

  it('move the choice as they are swiped, and open the place when pressed', async () => {
    const navigation = show();
    await choose('starbucks');
    await act(async () => { (state.deck!.onSwipe as (s: string) => void)('nyna'); });
    expect(mapProps().selectedSlug).toBe('nyna');
    fireEvent.click(screen.getByTestId('card-nyna'));
    expect(navigation.navigate).toHaveBeenCalledExactlyOnceWith('PlaceDetail', { slug: 'nyna' });
  });

  it('are one card, with no row to swipe, for a list of one', async () => {
    state.col = list(TERRA);
    show();
    await choose('terra');
    expect(screen.queryByTestId('deck')).toBeNull();
    expect(screen.getByTestId('card-terra')).toBeTruthy();
  });

  it('go when the map is tapped away from every pin, or the strip lets go', async () => {
    show();
    await choose('terra');
    await choose(null);
    expect(screen.queryByTestId('deck')).toBeNull();
    expect(mapProps().selectedSlug).toBeNull();
    await choose('nyna');
    fireEvent.click(screen.getByTestId('strip-gone'));
    expect(mapProps().selectedSlug).toBeNull();
  });

  it('say no distance until the reader is found', async () => {
    show();
    await choose('terra');
    expect(screen.getByTestId('card-terra').textContent).toBe('no distance');
  });
});

describe('the crosshair', () => {
  // By the lake: 0.3 km from the nearest.
  const BY_THE_LAKE = { lat: 21.0268, lng: 105.8528 };

  it('near: hands the map the reader to fit in with the places, and the cards say how far', async () => {
    state.fix = BY_THE_LAKE;
    show();
    await choose('terra');
    expect(await locate()).toEqual({ ...BY_THE_LAKE, join: true });
    expect(mapProps().origin).toEqual(BY_THE_LAKE);
    expect(toast()).toBeNull();
    expect(screen.getByTestId('card-terra').textContent).toBe('0.29 km');
    expect(screen.getByTestId('card-starbucks').textContent).toBe('0.38 km');
  });

  it('far: leaves the map on the places, says how far away they are, and the cards say nothing', async () => {
    // Đà Lạt's market.
    state.fix = { lat: 11.9427, lng: 108.4369 };
    show();
    await choose('terra');
    expect(await locate()).toBeNull();
    expect(mapProps().origin).toBeNull();
    expect(toast()).toBe('These places are about 1046 km from you.');
    expect(screen.getByTestId('card-terra').textContent).toBe('no distance');
  });

  it('far by a little: says eleven, never the ten at which it would have shown the reader', async () => {
    state.lang = 'vi';
    state.fix = { lat: STARBUCKS.lat! + 10.2 / 111.19, lng: STARBUCKS.lng };
    show();
    expect(await locate()).toBeNull();
    expect(toast()).toBe('Các địa điểm này cách bạn khoảng 11 km.');
  });

  it('takes back the distances of a reader who was near and has gone far', async () => {
    state.fix = BY_THE_LAKE;
    show();
    await choose('terra');
    await locate();
    expect(screen.getByTestId('card-terra').textContent).toBe('0.29 km');
    state.fix = { lat: 11.9427, lng: 108.4369 };
    await locate();
    expect(mapProps().origin).toBeNull();
    expect(screen.getByTestId('card-terra').textContent).toBe('no distance');
  });

  it.each([['denied'], ['unread']])('no position (%s): says why, and moves nothing', async (why) => {
    state.fix = why;
    show();
    expect(await locate()).toBeNull();
    expect(toast()).toBe('Allow location access, or try again in a moment, to find yourself on the map.');
    expect(mapProps().origin).toBeNull();
  });

  // Owner, 8 Dec 2026: the map asks by itself once it is drawn.
  describe('asked by the map, not by a press', () => {
    const unasked = async () => { let got: unknown; await act(async () => { got = await mapProps().onLocate(true); }); return got; };

    it('has the map ask on opening', () => {
      show();
      expect(mapProps().locateOnOpen).toBe(true);
    });

    it('near: the same as a press — the reader to fit in, and the distances', async () => {
      state.fix = BY_THE_LAKE;
      show();
      expect(await unasked()).toEqual({ ...BY_THE_LAKE, join: true });
      expect(mapProps().origin).toEqual(BY_THE_LAKE);
      expect(screen.getByTestId('card-starbucks').textContent).toBe('0.38 km');
    });

    it('near at 4.8 km, which five kilometres was too close to (the owner\'s own try)', async () => {
      state.fix = { lat: STARBUCKS.lat! + 4.8 / 111.19, lng: STARBUCKS.lng };
      show();
      expect(await unasked()).not.toBeNull();
    });

    it('far: nothing moved and nothing said', async () => {
      state.fix = { lat: 11.9427, lng: 108.4369 };
      show();
      expect(await unasked()).toBeNull();
      expect(mapProps().origin).toBeNull();
      expect(toast()).toBeNull();
    });

    it.each([['denied'], ['unread']])('no position (%s): nothing said', async (why) => {
      state.fix = why;
      show();
      expect(await unasked()).toBeNull();
      expect(toast()).toBeNull();
    });
  });

  it('says it again when asked again', async () => {
    show();
    await locate();
    const first = toast();
    await locate();
    expect(toast()).toBe(first);
  });
});

// Owner, 8 Dec 2026: the list's kinds under its name, to narrow the map by.
describe('the kinds', () => {
  const kinded = (slug: string, lat: number, lng: number, categories: string[]) => ({ slug, name_en: slug, lat, lng, categories }) as unknown as Place;
  // "Góc học bài Sài Gòn" in small: every place a café, some for study, one for the night.
  const THIBA = kinded('thiba', 10.7921, 106.7013, ['cafes', 'focus']);
  const SUU = kinded('suu', 10.7901, 106.6969, ['cafes']);
  const WORKSHOP = kinded('workshop', 10.7735, 106.7056, ['cafes', 'focus']);
  const MAY = kinded('may', 10.8084, 106.7292, ['cafes', 'nightlife']);
  const mixed = () => { state.places = [THIBA, SUU, WORKSHOP, MAY]; state.col = list(THIBA, SUU, WORKSHOP, MAY); };
  const pick = (k: string) => act(async () => { fireEvent.click(screen.getByTestId(`kind-${k}`)); });
  const shownSlugs = () => mapProps().places.map((p) => p.slug);
  const pressed = (k: string) => screen.getByTestId(`kind-${k}`).getAttribute('aria-pressed');

  it('stands the row where Explore’s stands: 10 up under the name, 14 of ground before the map', () => {
    mixed();
    show();
    const row = screen.getByTestId('collection-map-kinds-row');
    expect(row.contains(screen.getByTestId('collection-map-kinds'))).toBe(true);
    expect(getComputedStyle(row).marginTop).toBe('-10px');
    expect(getComputedStyle(row).paddingBottom).toBe('14px');
  });

  it('has no row for a list of one kind', () => {
    show();
    expect(screen.queryByTestId('collection-map-kinds')).toBeNull();
  });

  it('offers All and the list’s own kinds, most places first, with nothing narrowed', () => {
    mixed();
    show();
    expect([...screen.getByTestId('collection-map-kinds').querySelectorAll('button')].map((b) => b.textContent))
      .toEqual(['All', 'Cafés', 'Focus', 'Nightlife']);
    expect((state.row as { items: { icon: string }[] }).items.map((i) => i.icon)).toEqual(['cafe-outline', 'book-outline', 'wine-outline']);
    expect(pressed('all')).toBe('true');
    expect(shownSlugs()).toEqual(['thiba', 'suu', 'workshop', 'may']);
    expect(mapProps().categories).toEqual([]);
  });

  it('narrows the pins and the cards to a kind, in the list’s order, in the kind’s colour — and All brings them back', async () => {
    mixed();
    show();
    await pick('focus');
    expect(pressed('focus')).toBe('true');
    expect(shownSlugs()).toEqual(['thiba', 'workshop']);
    expect(mapProps().categories).toEqual(['focus']);
    expect((state.deck as { places: Place[] }).places.map((p) => p.slug)).toEqual(['thiba', 'workshop']);
    expect(state.cards.at(-1)!.kind).toBe('focus');
    await pick('all');
    expect(shownSlugs()).toEqual(['thiba', 'suu', 'workshop', 'may']);
    expect(mapProps().categories).toEqual([]);
  });

  it('keeps the open place when the kind still holds it', async () => {
    mixed();
    show();
    expect(mapProps().selectedSlug).toBe('thiba');
    await pick('focus');
    expect(mapProps().selectedSlug).toBe('thiba');
  });

  it('opens the first of what is left when the open place is narrowed away — one card, with one place left', async () => {
    mixed();
    show();
    await choose('suu');
    await pick('nightlife');
    expect(mapProps().selectedSlug).toBe('may');
    expect(screen.queryByTestId('deck')).toBeNull();
    expect(screen.getByTestId('card-may')).toBeTruthy();
  });

  it('opens no card for a reader who had put it away', async () => {
    mixed();
    show();
    await choose(null);
    await pick('focus');
    expect(mapProps().selectedSlug).toBeNull();
    expect(shownSlugs()).toEqual(['thiba', 'workshop']);
  });

  it('is no kind chosen, not an empty map, once the list has lost the kind', async () => {
    mixed();
    const { rerender } = render(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await pick('nightlife');
    expect(shownSlugs()).toEqual(['may']);
    state.places = [THIBA, SUU, WORKSHOP]; state.col = list(THIBA, SUU, WORKSHOP);
    await act(async () => { rerender(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />); });
    expect(shownSlugs()).toEqual(['thiba', 'suu', 'workshop']);
    expect(pressed('all')).toBe('true');
  });
});

// Owner, 9 Dec 2026: Explore's pill of three questions, on a list's map.
describe('the quick filters', () => {
  const week = (value: string) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d) => `${d}: ${value}`);
  const at = (slug: string, lat: number, categories: string[], hours: string) => ({ slug, name_en: slug, lat, lng: 106.7, categories, city_id: 'hanoi', opening_hours: week(hours) }) as unknown as Place;
  const ALWAYS = at('always', 10.79, ['cafes', 'focus'], 'Open 24 hours');
  const NEVER = at('never', 10.78, ['cafes'], 'Closed');
  const ALSO = at('also', 10.77, ['cafes'], 'Open 24 hours');
  const three = () => { state.places = [ALWAYS, NEVER, ALSO]; state.col = list(ALWAYS, NEVER, ALSO); };
  const press = (cell: 'status' | 'saved' | 'visited') => act(async () => { fireEvent.click(screen.getByTestId(`quick-${cell}`)); });
  const on = (cell: 'status' | 'saved' | 'visited') => screen.getByTestId(`quick-${cell}`).getAttribute('data-on');
  const shownSlugs = () => mapProps().places.map((p) => p.slug);
  beforeEach(three);

  it('are Explore’s pill, with nothing on, and its toast is said on Explore’s line', async () => {
    show();
    expect([on('status'), on('saved'), on('visited')]).toEqual(['any', 'false', 'false']);
    expect(screen.getByTestId('quick').getAttribute('data-light')).toBe('true');
    expect(shownSlugs()).toEqual(['always', 'never', 'also']);
    expect(toast()).toBeNull();
    await press('status');
    expect(screen.getByTestId('said').contains(screen.getByTestId('collection-map-toast'))).toBe(true);
  });

  it('cycles opening hours — open, closed, off — narrowing pins and cards in the list’s order, and says each', async () => {
    show();
    await press('status');
    expect(on('status')).toBe('open');
    expect(shownSlugs()).toEqual(['always', 'also']);
    expect((state.deck as { places: Place[] }).places.map((p) => p.slug)).toEqual(['always', 'also']);
    expect(toast()).toBe('Showing only places open now.');
    await press('status');
    expect(on('status')).toBe('closed');
    expect(shownSlugs()).toEqual(['never']);
    expect(toast()).toBe('Showing only places closed now.');
    await press('status');
    expect(on('status')).toBe('any');
    expect(shownSlugs()).toEqual(['always', 'never', 'also']);
    expect(toast()).toBe('Opening-hours filter off.');
  });

  it('hands the open place over when a cell narrows it away', async () => {
    show();
    await choose('never');
    await press('status');
    expect(mapProps().selectedSlug).toBe('always');
  });

  it('shows a guest the door for saved and for visited, and finishes the press on their return', async () => {
    const { rerender } = render(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await press('saved');
    await press('visited');
    expect(state.askToSignIn.mock.calls.map((c) => c[0])).toEqual(['saved', 'saved']);
    expect([on('saved'), on('visited')]).toEqual(['false', 'false']);
    expect(toast()).toBeNull();
    state.uid = 'u1'; state.saved = new Set(['also']); state.visits = [{ place_slug: 'never' }];
    rerender(<CollectionMapScreen navigation={nav() as unknown as Nav} route={{ params: { slug: 'ho-guom' } } as RootRoute<'CollectionMap'>} />);
    await act(async () => { (state.askToSignIn.mock.calls[0][1] as () => void)(); });
    expect(on('saved')).toBe('true');
    expect(shownSlugs()).toEqual(['also']);
    await press('saved');
    await act(async () => { (state.askToSignIn.mock.calls[1][1] as () => void)(); });
    expect(on('visited')).toBe('true');
    expect(shownSlugs()).toEqual(['never']);
  });

  it('narrows to what a signed-in reader saved, and back, in words', async () => {
    state.uid = 'u1'; state.saved = new Set(['also']);
    show();
    await press('saved');
    expect(shownSlugs()).toEqual(['also']);
    expect(toast()).toBe('Showing only places you saved.');
    await press('saved');
    expect(shownSlugs()).toEqual(['always', 'never', 'also']);
    expect(toast()).toBe('Saved-places filter off.');
  });

  it('narrows to where a signed-in reader has checked in, and back, in words', async () => {
    state.uid = 'u1'; state.visits = [{ place_slug: 'never' }, { place_slug: 'elsewhere' }];
    show();
    await press('visited');
    expect(shownSlugs()).toEqual(['never']);
    expect(toast()).toBe('Showing only places you checked in at.');
    await press('visited');
    expect(toast()).toBe('Visited-places filter off.');
  });

  it('has no visited cell while check-in is switched off', () => {
    state.checkin = false;
    show();
    expect(screen.queryByTestId('quick-visited')).toBeNull();
  });

  it('adds up with each other and with the kind', async () => {
    state.uid = 'u1'; state.saved = new Set(['always', 'never']);
    show();
    await press('saved');
    await press('status');
    expect(shownSlugs()).toEqual(['always']);
    await act(async () => { fireEvent.click(screen.getByTestId('kind-focus')); });
    expect(shownSlugs()).toEqual(['always']);
    expect(mapProps().categories).toEqual(['focus']);
  });

  it('says there is nothing when a press leaves nothing: no pin, no card, the map still there', async () => {
    state.uid = 'u1';
    show();
    await press('saved');
    expect(shownSlugs()).toEqual([]);
    expect(toast()).toBe('No places match.');
    expect(mapProps().selectedSlug).toBeNull();
    expect(screen.queryByTestId('deck')).toBeNull();
    expect(screen.getByTestId('places-map')).toBeTruthy();
    expect(screen.queryByTestId('collection-map-empty')).toBeNull();
  });

  it('says there is nothing when it is a kind that leaves nothing — and nothing at all for a kind that leaves some', async () => {
    state.uid = 'u1'; state.saved = new Set(['never']);
    show();
    await press('saved');
    expect(toast()).toBe('Showing only places you saved.');
    await act(async () => { fireEvent.click(screen.getByTestId('kind-cafes')); });
    expect(toast()).toBe('Showing only places you saved.');
    await act(async () => { fireEvent.click(screen.getByTestId('kind-focus')); });
    expect(shownSlugs()).toEqual([]);
    expect(toast()).toBe('No places match.');
  });
});

// Owner, 9–10 Dec 2026: the card pulled up into a sheet, behind `map_sheet`.
describe('the sheet', () => {
  const A = { slug: 'a', name_en: 'a', lat: 10.79, lng: 106.7, categories: ['cafes'] } as unknown as Place;
  const B = { slug: 'b', name_en: 'b', lat: 10.78, lng: 106.7, categories: ['cafes'] } as unknown as Place;
  const C = { slug: 'c', name_en: 'c', lat: 10.77, lng: 106.7, categories: ['cafes'] } as unknown as Place;
  const three = () => { state.places = [A, B, C]; state.col = list(A, B, C); };
  const sheetData = (slug: string) => screen.getByTestId(`sheet-${slug}`).dataset;

  it('is not there while the switch is off: the card as it was, on its own ground', () => {
    three();
    show();
    expect(screen.queryByTestId('sheet-a')).toBeNull();
    expect(state.cards.at(-1)!.bare).toBe(false);
    expect(mapProps().edgePadding.bottom).toBe(224);
  });

  it('wraps each card, bare, and says which the deck rests on, what comes next, and where each stands in the list', () => {
    three();
    state.sheet = { ...state.sheet, on: true };
    show();
    expect(state.cards.every((c) => c.bare === true)).toBe(true);
    expect([sheetData('a').active, sheetData('b').active]).toEqual(['true', 'false']);
    expect([sheetData('a').next, sheetData('b').next, sheetData('c').next]).toEqual(['b', 'c', '']);
    expect([sheetData('a').position, sheetData('c').position]).toEqual(['1/3', '3/3']);
    expect(screen.getByTestId('sheet-a').contains(screen.getByTestId('card-a'))).toBe(true);
    expect(state.sheets.at(-1)!.inset).toBe(false);
  });

  it('opens the place from the sheet as from the card', () => {
    three();
    state.sheet = { ...state.sheet, on: true };
    const navigation = show();
    fireEvent.click(screen.getByTestId('sheet-open-a'));
    expect(navigation.navigate).toHaveBeenCalledExactlyOnceWith('PlaceDetail', { slug: 'a' });
  });

  it('has no place in a row for a list of one', () => {
    state.places = [STARBUCKS]; state.col = list(STARBUCKS);
    state.sheet = { ...state.sheet, on: true };
    show();
    expect(sheetData('starbucks').position).toBe('');
    expect(sheetData('starbucks').active).toBe('true');
    expect(state.sheets.at(-1)!.inset).toBeUndefined();
  });

  it('has the map clear what the sheet covers, while it is up', () => {
    three();
    state.sheet = { ...state.sheet, on: true, up: true, rise: 332 };
    show();
    expect(mapProps().edgePadding.bottom).toBe(224 + 332);
  });
});
