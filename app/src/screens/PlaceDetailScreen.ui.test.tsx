// @vitest-environment jsdom
//
// One place, read in full. What is pinned here is what a reader standing on
// the pavement relies on: the right name (split from its branch), the rating
// and how many people it rests on, what kind of place it is and what it
// costs, whether it is open *right now* on Hanoi's clock, and that each row
// of the info card goes where it says — Google Maps for the address, the
// dialler for the phone, the browser for the website. The bar at the top
// goes back; the pill under the photograph hands the place to the save sheet. Loading and not-found each get their own face.
//
// The catalog, the one-off fetch, the save flow, the taste log and the
// photo-credit flag are mocked at the screen's own imports. The pure
// helpers (hours parsing, name splitting, maps URLs, prices) stay real:
// they are what turns a row into the words on screen, and a mock of them
// would pin nothing. The clock is fixed because "Open now" is the
// behaviour under test.

import React from 'react';
import { Alert, Animated, Linking, Share, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, viewStyleOf, waitFor, within } from '../uitest/render';
import { dotsOf } from '../uitest/dots';

/** The clock's inset the suite gives every screen (`uitest/setup`). */
const INSET_TOP = 0;
import { pinImage } from '../components/mapPins';
import type { Place } from '../lib/data';
import type { Nav, RootRoute } from '../nav';
import { colors, font, onPhoto, photoSheet, space } from '../theme';
import { CATEGORIES } from '../lib/categories';
import { clockOf } from '../lib/format';

// jsdom lays nothing out, so the document is zero pixels wide — and the hero
// is sized off the window: a zero-wide carousel pages by dividing by zero,
// and a zero-tall hero is scrolled past before the page moves. A phone's
// width is set before react-native-web's `Dimensions` first reads it.
const WIDTH = vi.hoisted(() => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 400 });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 800 });
  return 400;
});

const state = vi.hoisted(() => ({
  // What `fetchGuestReviews` answers for the place.
  reviews: null as null | { count: number; visits: unknown[] },
  // Whether the check-in sheet offers Public (`checkin_public`).
  publicOn: false,
  catalog: { loading: false, data: [] as unknown[] },
  elsewhere: { loading: false, data: null as unknown },
  // The rest of a catalog place's photographs, as `usePlacePhotos` answers.
  photos: { loading: false, data: {} as Record<string, unknown[]> },
  saved: [] as string[],
  // Whether the tab bar has ducked (`tabBarDuck`).
  ducked: false,
  credit: false,
  city: null as null | Record<string, string>,
  lang: 'en' as 'en' | 'vi' | 'ja',
  guide: false,
  uid: null as string | null,
  price: false,
  checkin: false,
  checkins: [] as { id: string; place_slug: string; city_id: string | null; at: string }[],
}));
const spies = vi.hoisted(() => ({
  save: vi.fn(),
  // The tab bar's reading of the page's scroll.
  duck: vi.fn(),
  reviews: vi.fn(),
  askToSignIn: vi.fn(),
  addCheckin: vi.fn(async (_at?: unknown): Promise<string> => 'k-new'),
  saveCheckin: vi.fn(async (_id: string, _said: unknown) => {}),
  // The visits as the server has them, asked after a refusal.
  fetchMine: vi.fn(async (_uid: string): Promise<unknown[]> => []),
  review: vi.fn(async (_total: number): Promise<boolean> => false),
  say: vi.fn((_said: { text: string; action: string }) => {}),
  removeCheckin: vi.fn(async () => {}),
  reloadCheckins: vi.fn(),
  note: vi.fn(),
  photos: vi.fn(),
  bySlug: vi.fn(),
  setStatusBarStyle: vi.fn(),
}));

// The provider's own fallback order, so a Japanese reader can be stood in
// for: which language a field is shown in is part of what is under test.
type Str = string | null | undefined;
vi.mock('../lib/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/i18n')>()),
  useI18n: () => ({
    lang: state.lang,
    setLang: () => {},
    t: (en: Str, vi: Str, ja?: Str) => (state.lang === 'vi' ? vi ?? en ?? ''
      : state.lang === 'ja' ? ja ?? en ?? vi ?? ''
        : en ?? vi ?? ''),
  }),
}));
// The list carries the chosen city alone: the hours ribbon reads the
// place's zone off it, and a place from another city reads as Vietnam.
vi.mock('../lib/city', () => {
  const m = { useCity: () => ({ city: state.city, cities: state.city ? [state.city] : [] }) };
  const all = () => (m as { useCity: () => object }).useCity();
  return { ...m, useCurrentCity: all, useCityList: all };
});
vi.mock('../lib/catalog', () => ({ usePlaces: () => state.catalog }));
// The barrel pulls in Supabase; the pure helpers it re-exports from
// `lib/place` are kept real, and only the fetch hook is stood in for.
vi.mock('../lib/data', async () => ({
  ...(await vi.importActual<typeof import('../lib/place')>('../lib/place')),
  usePlaceBySlug: (slug: string | null) => { spies.bySlug(slug); return state.elsewhere; },
  usePlacePhotos: (slugs: string[] | null, stamp?: unknown) => { spies.photos(slugs, stamp); return state.photos; },
  // What `LocalGuidePanel` reaches for. Answering "not a guide" is what
  // keeps every test below about the screen it is testing: the panel draws
  // nothing, exactly as it does for almost everybody. `state.guide` is
  // what the two tests that *are* about it turn on.
  fetchPlaceId: async () => 'place-uuid',
  fetchMyPhotoCounts: async () => ({ mineHere: 0, mineToday: 0 }),
  addPlacePhoto: async () => 'photo-id',
  addCheckin: spies.addCheckin,
  saveCheckin: spies.saveCheckin,
  fetchMyCheckins: (uid: string) => spies.fetchMine(uid),
  removeCheckin: spies.removeCheckin,
  // "Đánh giá từ khách": nothing, unless a test hands it reviews —
  // `GuestReviews.ui.test` is where the section itself is tested.
  useFetch: (await vi.importActual<typeof import('../lib/data/fetch')>('../lib/data/fetch')).useFetch,
  fetchGuestReviews: async (slug: string) => { spies.reviews(slug); return state.reviews; },
  likeCheckin: async () => {},
  SIGNED_FOR_S: 3600,
  signCheckinPhotos: async (paths: readonly string[]) => Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`])),
}));
// Apple's review sheet: only when it is asked, and with what count.
vi.mock('../lib/askReview', () => ({ reviewAfterCheckin: spies.review }));
// The line from the foot of the screen: what is said, if anything.
vi.mock('../lib/notice', () => ({ useNotice: () => ({ note: null, say: spies.say, dismiss: () => {} }) }));
// The reader's check-ins, as the provider hands them to every screen.
vi.mock('../lib/checkins', () => ({
  useMyCheckins: () => ({ data: state.checkins, loading: false, loaded: true, error: null, loadedAt: 1, fromCache: false, reload: spies.reloadCheckins }),
}));
// The grant is read from a store now, not fetched — see `lib/guideGrant`.
vi.mock('../lib/useGuideGrant', () => ({ useIsGuide: () => state.guide, useIsEditor: () => false }));
vi.mock('../lib/auth', () => {
  const m = {
    useAuth: () => ({ session: state.uid ? { user: { id: state.uid } } : null }),
  };
  const all = () => (m as { useAuth: () => object }).useAuth();
  return { ...m, useSession: all, useProfile: all, useAuthActions: all, useAuthEvent: () => {} };
});
vi.mock('../lib/save', () => {
  const useSave = () => ({ save: spies.save, askToSignIn: spies.askToSignIn, isSaved: (slug: string) => state.saved.includes(slug) });
  return { useSave, useMyLists: () => (useSave() as { mine?: unknown }).mine, useSaveActions: () => useSave(),
    // The bookmark's fill, a hook of its own — see `useIsSaved`.
    useIsSaved: (slug: string) => useSave().isSaved(slug) };
});
vi.mock('../lib/tasteProfile', () => ({ useNoteEvent: () => spies.note }));
// The sign-up tour's anchor for "save": the ref the screen is handed, so
// a test can see which control it ends up on.
const tour = vi.hoisted(() => ({ save: { current: null as unknown } }));
vi.mock('../components/SignupTour', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useTourAnchor: () => tour.save,
}));
vi.mock('../components/tabBarDuck', () => ({ useDuckOnScroll: () => spies.duck, useTabBarDucked: () => state.ducked }));
// The dock's settle gate is the dock's own business (DockSlot's tests);
// here "may show" is "shows".
vi.mock('../components/DockSlot', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useDockOffer: (on: boolean) => on,
}));
// Two switches now, and they are not the same answer. `place_price` ships
// off, which is what the screen draws for everybody until a row in
// `app_flags` says otherwise — so that is what these tests see unless one
// of them turns it on.
vi.mock('../lib/useFlag', () => ({
  useFlag: (key: string) => (key === 'place_price' ? state.price
    : key === 'place_checkin' ? state.checkin
      : key === 'checkin_public' ? state.publicOn : state.credit),
}));
vi.mock('../lib/theme', () => ({
  useScheme: () => ({ scheme: 'light', setScheme: () => {}, ready: true }),
}));
// The status bar is owned through `useNavigation().isFocused` and painted
// through `setStatusBarStyle`; the shared stubs have neither.
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ isFocused: () => true, addListener: () => () => {} }),
  useIsFocused: () => true,
  useFocusEffect: () => {},
  // `lib/nav`'s ref, which the screen reaches through `toPerson`.
  createNavigationContainerRef: () => ({ isReady: () => false }),
}));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarStyle: spies.setStatusBarStyle }));
// A stub, which is also what keeps `expo-constants` — and through it the
// whole native module layer — out of jsdom. The real one answers to the
// binary's capabilities, which no test can stand in for.
// `vi.hoisted`, because the mock factory is lifted above everything else
// in this file and would otherwise close over an uninitialised binding.
const mapStub = vi.hoisted(() => ({ canDraw: true }));
vi.mock('../components/MiniMap', async () => {
  const R = await import('react');
  return {
    default: (p: any) => R.createElement('button', {
      type: 'button',
      'data-stub': 'MiniMap',
      'data-interactive': String(p.interactive),
      'data-pin': String(p.pin),
      onClick: () => p.onPick({ lat: p.lat, lng: p.lng }),
    }),
    // A getter, so a test can answer no. True by default, because the
    // screen asks before it draws and a stub that always said no would be
    // testing the empty card every time — but the no is now reachable,
    // and it has to be: it is the whole of the Expo Go and
    // built-without-the-key case, where the Directions button has no map
    // to stand on and must fall back into the address row.
    //
    // Whether a given binary can really draw a Google map stays the real
    // module's business; it answers by asking `expo-constants`.
    get canDrawMap() { return mapStub.canDraw; },
  };
});

import PlaceDetailScreen from './PlaceDetailScreen';
import { heroHeight } from './placeDetail/Hero';

const openURL = vi.spyOn(Linking, 'openURL').mockImplementation(async () => {});
const shareSpy = vi.spyOn(Share, 'share').mockImplementation(async () => ({ action: 'sharedAction', activityType: undefined }));
// react-native-web's `Alert` is a silent no-op; what the reader is told is
// read off the spy (see `uitest/setup`).
const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => {});
/** Lets a rejected `openURL` reach its `.catch`. */
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

// Wednesday 10:00 in Hanoi (UTC+7).
const WED_10AM = new Date('2026-09-09T03:00:00Z');
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const week = (hours: string) => DAYS.map((d) => `${d}: ${hours}`);

const photo = (uri: string, over: Record<string, unknown> = {}) => ({
  photo_uri: uri, is_cover: false, is_hidden: false, sort_order: 0, attribution_name: null, ...over,
});

const place = (over: Partial<Place> & Record<string, unknown> = {}): Place => ({
  slug: 'cong-caphe',
  city_id: 'hanoi',
  name_en: 'Cộng Cà Phê - Old Quarter',
  name_vi: 'Cộng Cà Phê - Phố Cổ',
  name_ja: null,
  category: 'food',
  categories: ['cafes'],
  vibe_tags: [],
  emoji: '☕',
  is_published: true,
  review_status: 'approved',
  place_photos: [],
  rating: 4.6,
  rating_count: 1234,
  price_display: null,
  price_vnd: 45000,
  desc_en: 'Military-green coconut coffee.',
  desc_vi: 'Cà phê cốt dừa.',
  desc_ja: null,
  address: '152 Trieu Viet Vuong, Hai Ba Trung, Hanoi, Vietnam',
  neighborhood_en: 'Hai Ba Trung',
  neighborhood_vi: 'Hai Bà Trưng',
  neighborhood_ja: null,
  lat: 21.01,
  lng: 105.85,
  google_place_id: 'gp1',
  opening_hours: week('7:00 AM – 11:00 PM'),
  phone: '024 3923 2233',
  website: 'https://www.congcaphe.com/',
  ...over,
} as unknown as Place);

const nav = () => ({ navigate: vi.fn(), goBack: vi.fn(), replace: vi.fn(), setParams: vi.fn(), setOptions: vi.fn() }) as unknown as Nav & {
  goBack: ReturnType<typeof vi.fn>;
  setOptions: ReturnType<typeof vi.fn>;
};
const route = (slug = 'cong-caphe') => ({ params: { slug } }) as RootRoute<'PlaceDetail'>;

const show = (p: Place | null = place(), n = nav(), slug?: string) => {
  state.catalog = { loading: false, data: p ? [p] : [] };
  render(<PlaceDetailScreen navigation={n} route={route(slug ?? p?.slug)} />);
  return n;
};

/**
 * Props of the first committed element matching `pick`. jsdom lays nothing
 * out, so a paging carousel never settles and a real scroll gesture does not
 * exist; the screen's own handlers for both are reached where it passes them.
 */
const propsWhere = (pick: (p: Record<string, unknown>) => boolean): Record<string, (...a: unknown[]) => void> => {
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
  const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
  const stack: Fiber[] = [host[key].stateNode.current];
  while (stack.length) {
    const f = stack.pop()!;
    const p = f.memoizedProps;
    if (p && typeof p === 'object' && pick(p)) return p as Record<string, (...a: unknown[]) => void>;
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  throw new Error('no matching element in the committed tree');
};
/** The carousel's photographs, in the order a swipe reaches them. */
/** A table hex as the browser reports it. */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
};
/** Where an element falls in reading order — the document's order. */
const docOrder = (id: string) => [...document.querySelectorAll('[data-testid]')].indexOf(screen.getByTestId(id));

const heroPhotos = () => [...document.querySelectorAll('img')].map((i) => i.getAttribute('src'));
/** Which page the hero's count says is on screen, read off its props. */
const heroPage = () => {
  const dots = propsWhere((p) => typeof p.count === 'number' && typeof p.page === 'number' && 'top' in p);
  return { page: dots.page as unknown as number, count: dots.count as unknown as number };
};
// react-native-web drops `accessibilityState`, so what VoiceOver would be
// told is read off the props the screen handed the control.
const a11yState = (label: string) =>
  propsWhere((p) => p.accessibilityLabel === label).accessibilityState as unknown as Record<string, boolean>;
const swipeTo = (page: number) => {
  const carousel = propsWhere((p) => p.horizontal === true && typeof p.onMomentumScrollEnd === 'function');
  act(() => { carousel.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: page * WIDTH } } }); });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(WED_10AM);
  state.catalog = { loading: false, data: [] };
  state.elsewhere = { loading: false, data: null };
  state.photos = { loading: false, data: {} };
  spies.photos.mockReset();
  state.saved = [];
  tour.save.current = null;
  state.ducked = false;
  spies.duck.mockClear();
  state.credit = false;
  state.price = false;
  state.checkin = false;
  state.publicOn = false;
  state.reviews = null;
  state.checkins = [];
  spies.addCheckin.mockReset().mockResolvedValue('k-new');
  spies.saveCheckin.mockReset().mockResolvedValue(undefined);
  spies.fetchMine.mockReset().mockResolvedValue([]);
  spies.review.mockReset().mockResolvedValue(false);
  spies.say.mockReset();
  spies.removeCheckin.mockReset().mockResolvedValue(undefined);
  spies.reloadCheckins.mockReset();
  state.city = null;
  state.lang = 'en';
  state.guide = false;
  state.uid = null;
  mapStub.canDraw = true;
  spies.save.mockClear();
  spies.note.mockClear();
  spies.bySlug.mockClear();
  spies.setStatusBarStyle.mockClear();
  openURL.mockReset();
  openURL.mockImplementation(async () => {});
  shareSpy.mockClear();
  alert.mockClear();
});
afterEach(() => { vi.useRealTimers(); });

describe('PlaceDetailScreen — loading and missing', () => {
  it('shows a spinner, not "not found", while the catalog is still loading', () => {
    state.catalog = { loading: true, data: [] };
    render(<PlaceDetailScreen navigation={nav()} route={route()} />);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('Place not found.')).toBeNull();
    // Nothing is fetched separately until the catalog has had its say.
    expect(spies.bySlug).toHaveBeenLastCalledWith(null);
  });

  it('fetches a place the catalog does not hold, spinning while it does', () => {
    state.elsewhere = { loading: true, data: null };
    show(null, nav(), 'unlisted');
    expect(spies.bySlug).toHaveBeenLastCalledWith('unlisted');
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('renders a place found outside the catalog (another city, a shared link)', () => {
    state.elsewhere = { loading: false, data: place({ slug: 'elsewhere', name_en: 'Far Away Café' }) };
    show(null, nav(), 'elsewhere');
    expect(screen.getByTestId('detail-name').textContent).toBe('Far Away Café');
  });

  it('says so when the place exists nowhere', () => {
    show(null, nav(), 'ghost');
    expect(screen.getByText('Place not found.')).toBeTruthy();
    expect(screen.queryByTestId('detail-name')).toBeNull();
    expect(spies.note).not.toHaveBeenCalled();
  });

  it('does not refetch a place the catalog already has', () => {
    show();
    expect(spies.bySlug).toHaveBeenLastCalledWith(null);
  });

  it('records one "open" in the taste log once the place is on screen', () => {
    show();
    expect(spies.note).toHaveBeenCalledWith('cong-caphe', 'open');
    expect(spies.note).toHaveBeenCalledTimes(1);
  });
});

describe('PlaceDetailScreen — title, rating, facts', () => {
  // The half `splitName` cuts off — a branch, a tagline — was a line
  // under the photograph until 28 Nov 2026 (owner): the address row says
  // where and the highlight paragraph says what. Each case below is one
  // the old rule printed; the last is the one that pins the address.
  it('prints the brand in the bar and the qualifier nowhere', () => {
    show();
    expect(screen.getByTestId('detail-name').textContent).toBe('Cộng Cà Phê');
    expect(screen.queryByText('Old Quarter')).toBeNull();
    expect(screen.queryByTestId('detail-subtitle')).toBeNull();
    cleanup();
    show(place({ name_en: 'Jumarc - Korean Modern Bar Kitchen', is_featured: true }));
    expect(screen.getByTestId('detail-name').textContent).toBe('Jumarc');
    expect(screen.queryByText('Korean Modern Bar Kitchen')).toBeNull();
  });

  // The district had a line of its own, for a place with no address,
  // until 15 Nov 2026: all 1,477 places had an address that day.
  it('prints no district line, with an address or without one', () => {
    show(place({ name_en: 'Plain' }));
    expect(screen.queryByText('Hai Ba Trung')).toBeNull();
    cleanup();
    show(place({ name_en: 'Plain', address: null }));
    expect(screen.queryByText('Hai Ba Trung')).toBeNull();
  });

  // An eyebrow over the name, and so on the photograph with it (29 Nov
  // 2026), in the photograph's ink: the accent does not read there.
  it('stands the pick mark over the name, on the photograph', () => {
    show(place({ name_en: 'Jumarc - Korean Modern Bar Kitchen', is_featured: true }));
    const pick = screen.getByTestId('detail-pick');
    expect(docOrder('detail-pick')).toBeLessThan(docOrder('detail-name'));
    expect(pick.parentElement).toBe(screen.getByTestId('detail-name').parentElement);
    expect(screen.getByTestId('detail-hero').contains(pick)).toBe(true);
    expect(viewStyleOf(pick)?.marginBottom).toBe(4);
    expect(pick.querySelector('[data-icon="ribbon-outline"]')!.getAttribute('data-color')).toBe(onPhoto.text);
    expect(getComputedStyle(screen.getByText('City Crew pick')).color).toBe(rgb(onPhoto.text));
  });

  // A branch named for its street is still said once, by the address.
  it('leaves a street in the name to the address row', () => {
    show(place({ name_en: 'Cộng Cà Phê - Trieu Viet Vuong' }));
    expect(screen.getByTestId('detail-name').textContent).toBe('Cộng Cà Phê');
    expect(screen.getAllByText(/Trieu Viet Vuong/)).toHaveLength(1);
    expect(screen.getByTestId('detail-address').textContent).toBe('152 Trieu Viet Vuong, Hai Ba Trung');
  });

  it('prints the rating and the review count, compacted, and whose they are', () => {
    show();
    expect(screen.getByText('4.6 · 1.2k on Google')).toBeTruthy();
  });

  it('shows the rating without a count when nobody is counted', () => {
    show(place({ rating_count: null }));
    expect(screen.getByText('4.6 on Google')).toBeTruthy();
    expect(screen.queryByText(/reviews/)).toBeNull();
  });

  it('has no rating line at all for an unrated place', () => {
    show(place({ rating: null }));
    expect(screen.queryByText(/reviews/)).toBeNull();
    expect(screen.queryByTestId('detail-rating')).toBeNull();
    expect(document.querySelector('[data-icon="star"]')).toBeNull();
  });

  // ── the name and the score are one block, on the photograph ──
  //
  // A line of type under the name on the page until 29 Nov 2026; for a
  // morning a pill on the photograph, as on the place's card, with the
  // name on the sheet under it. The owner put the two together at the
  // photograph's foot: the name, and under it the score with whose it
  // is. Clear of the sheet, clear of the count at the right, and no
  // press of its own: a touch there is the photograph's.
  it('stands the name and the score under it at the photograph’s foot, clear of the sheet and the zoom', () => {
    state.checkin = true;
    show();
    const words = screen.getByTestId('detail-words');
    const name = screen.getByTestId('detail-name');
    const rating = screen.getByTestId('detail-rating');
    expect(screen.getByTestId('detail-hero').contains(words)).toBe(true);
    expect([name.parentElement, rating.parentElement]).toEqual([words, words]);
    expect(docOrder('detail-name')).toBeLessThan(docOrder('detail-rating'));
    expect(screen.getByTestId('detail-meta').contains(rating)).toBe(false);
    const at = getComputedStyle(words);
    expect([at.position, at.left, at.bottom]).toEqual(['absolute', `${space.page}px`, `${photoSheet.rise + 12}px`]);
    // The zoom's disc, the margin and 12 between.
    expect(at.right).toBe(`${36 + space.page + 12}px`);
    expect(propsWhere((p) => p.testID === 'detail-words').pointerEvents).toBe('none');
    expect(getComputedStyle(rating).marginTop).toBe('4px');
  });

  // White type on any photograph: the dark under it is the strength a
  // person's cover has under its words, at strength where the words are.
  it('darkens the photograph’s foot under the words, to a person’s cover’s strength', () => {
    show();
    const scrim = propsWhere((p) => p.testID === 'detail-hero-scrim-foot');
    expect(scrim.colors).toEqual(['rgba(10,11,10,0)', 'rgba(10,11,10,0.54)', 'rgba(10,11,10,0.54)']);
    expect(scrim.locations).toEqual([0, 0.34, 1]);
    expect(scrim.pointerEvents).toBe('none');
    const at = getComputedStyle(screen.getByTestId('detail-hero-scrim-foot'));
    expect([at.position, at.bottom, at.height]).toEqual(['absolute', '0px', '168px']);
    expect(getComputedStyle(screen.getByTestId('detail-name')).color).toBe(rgb(onPhoto.text));
  });

  it('reads the mark, the score, a dot and whose count it is, on one line', () => {
    show();
    expect(screen.getByTestId('detail-rating').textContent).toBe('★4.6 · 1.2k on Google');
    expect(propsWhere((p) => p.numberOfLines === 1 && p.children === '4.6 · 1.2k on Google')).toBeTruthy();
    // Said once on the page: no second line of it under the reviews.
    expect(screen.getAllByText(/on Google/)).toHaveLength(1);
  });

  // One decimal always, and the reader's decimal mark (28 Nov 2026).
  it('prints a whole score as one, and writes it with the Vietnamese comma', () => {
    state.lang = 'vi';
    show(place({ rating: 5, rating_count: 18162 }));
    const rating = screen.getByTestId('detail-rating');
    expect(rating.textContent).toBe('★5,0 · 18,2k trên Google');
    expect(rating.getAttribute('aria-label')).toBe('5,0 — 18,2k trên Google');
  });

  it('speaks a score with no count as the score alone, in the same form', () => {
    show(place({ rating: 4, rating_count: null }));
    expect(screen.getByTestId('detail-rating').getAttribute('aria-label')).toBe('4.0');
  });

  // Four stops for one fact is what this avoids: the star glyph, the
  // number, a lone middle dot, then the count.
  it('speaks the rating as a single phrase', () => {
    show();
    expect(screen.getByTestId('detail-rating').getAttribute('aria-label'))
      .toBe('4.6 \u2014 1.2k on Google');
  });

  it('says only the score when nobody is counted', () => {
    show(place({ rating_count: null }));
    expect(screen.getByTestId('detail-rating').getAttribute('aria-label')).toBe('4.6');
  });

  // ── the kinds, as the card's pills ──
  //
  // The feed's card says "● Cafés | +1"; this page names every one
  // (owner, 15 Oct 2026). At the foot of the highlights' card
  // since 29 Nov 2026; nothing to tap: the words are there.
  it('names every kind, leading where the pin leads', () => {
    show(place({ categories: ['views', 'cafes'] }));
    const kinds = screen.getByTestId('detail-kinds');
    expect(kinds.textContent).toBe('CafésViews');
    // In the page's column, not on the photograph.
    expect(screen.getByTestId('detail-hero').contains(kinds)).toBe(false);
    // A dot in each kind's own colour — the pin's — and no glyph.
    const cafes = screen.getByTestId('detail-kinds-cafes');
    expect(getComputedStyle(cafes.firstElementChild as HTMLElement).backgroundColor).toBe(rgb(CATEGORIES.cafes.color));
    expect(kinds.querySelector('[data-icon]')).toBeNull();
    // No count: the page has the room the card did not.
    expect(within(kinds).queryByText(/^\+\d+$/)).toBeNull();
    // A label, not a control.
    expect(kinds.querySelector('[role="button"]')).toBeNull();
    // The cover's glyph cluster is gone, and its caption with it.
    expect(screen.queryByTestId('detail-kinds-names')).toBeNull();
  });

  it('names the kinds in Vietnamese', () => {
    state.lang = 'vi';
    show(place({ categories: ['cafes', 'eats'] }));
    expect(screen.getByTestId('detail-kinds').textContent).toBe('Cà phêĂn uống');
  });

  it('falls back to the legacy category for rows written before `categories`', () => {
    show(place({ categories: [], category: 'food' }));
    expect(screen.getByTestId('detail-kinds').textContent).toBe('Eats');
  });

  it('draws no row for a place nothing classifies', () => {
    show(place({ categories: [], vibe_tags: [], category: 'out' }));
    expect(screen.queryByTestId('detail-kinds')).toBeNull();
  });

  // ── check-in, a door drawn before the room behind it ──
  //
  // A placeholder: the pill is real, the tap says the feature is on its
  // way, and a switch in `app_flags` decides whether the pill is drawn at
  // all — so it can be taken down on every phone the moment it misleads.
  it('draws no check-in as it ships', () => {
    state.uid = 'u1';
    show();
    expect(screen.queryByTestId('detail-checkin')).toBeNull();
  });

  // Drawn for a guest too, and the tap is the sign-in door with its reason
  // named — the like's and the bookmark's pattern (owner, 15 Oct 2026).
  // Nothing is written, and nothing resumes on the far side.
  it('shows a guest the pill, and opens the sign-in door on the tap', () => {
    state.checkin = true;
    spies.askToSignIn.mockClear();
    spies.addCheckin.mockClear();
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    expect(spies.askToSignIn).toHaveBeenCalledWith('checkin');
    expect(spies.askToSignIn.mock.calls[0]).toHaveLength(1);
    expect(spies.addCheckin).not.toHaveBeenCalled();
  });

  // ── what there is to do, as one pill ──
  //
  // Check in, Directions and Save in one flat pill with hairlines
  // between (owner's reference, 29 Nov 2026): the sheet's first row. It
  // was a filled Check in with a disc for Directions that morning, and
  // the bookmark on the photograph. No part is filled: three parts in a
  // pill is also the shape of a switch, and a fill would say "on".
  const parts = () => [...screen.getByTestId('detail-actions').querySelectorAll<HTMLElement>('[role="button"]')];

  it('opens the sheet on one pill: Check in, Directions, Save, each with its glyph and its word', () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    const pill = screen.getByTestId('detail-actions');
    expect(parts().map((b) => b.getAttribute('data-testid'))).toEqual(['detail-checkin', 'detail-head-directions', 'detail-save']);
    expect(parts().map((b) => b.textContent)).toEqual(['Check inVisited', 'Directions', 'Save']);
    expect(parts().map((b) => b.querySelector('[data-icon]')!.getAttribute('data-icon')))
      .toEqual(['checkmark-circle-outline', 'navigate-outline', 'bookmark-outline']);
    // One pill: a row on the card's ground inside a hairline, round-ended.
    const at = getComputedStyle(pill);
    expect([at.flexDirection, at.alignItems]).toEqual(['row', 'center']);
    expect(at.backgroundColor).toBe(getComputedStyle(screen.getByTestId('detail-info-card')).backgroundColor);
    expect(at.borderTopLeftRadius).toBe('999px');
    // Three equal parts, the primary control's 52 tall, none filled.
    for (const part of parts()) {
      expect(getComputedStyle(part).flexGrow).toBe('1');
      const face = getComputedStyle(part.firstElementChild!);
      expect([face.height, face.backgroundColor, face.justifyContent]).toEqual(['52px', 'rgba(0, 0, 0, 0)', 'center']);
    }
    // A hairline between each two, shorter than the pill.
    const rules = [...pill.children].filter((c) => c.getAttribute('role') !== 'button');
    expect(rules).toHaveLength(2);
    expect(getComputedStyle(rules[0]).height).toBe('22px');
    expect([...pill.children].map((c) => (c.getAttribute('role') === 'button' ? 'part' : 'rule')))
      .toEqual(['part', 'rule', 'part', 'rule', 'part']);
    // First on the sheet: nothing of the page before it but the photograph.
    expect(screen.getByTestId('detail-head').contains(pill)).toBe(true);
    expect(docOrder('detail-actions')).toBeLessThan(docOrder('detail-kinds'));
  });

  // Check in leads: the accent in its glyph and its word, a weight up.
  // The other two are the page's ink.
  it('leads with Check in in the accent, and leaves the other two in ink', () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    const [checkin, route, save] = parts();
    // A verb, because a button is one; the hyphenated noun was the label
    // until the worn state needed a word that did not share it.
    expect([checkin.getAttribute('aria-label'), checkin.getAttribute('role')]).toEqual(['Check in', 'button']);
    // A ringed tick, hollow: not a pin, which the address row and the
    // map tab already wear on this screen.
    expect(checkin.querySelector('[data-icon]')!.getAttribute('data-color')).toBe(colors.accent);
    expect(checkin.querySelector('[data-icon="location"]')).toBeNull();
    expect(getComputedStyle(within(checkin).getByText('Check in')).color).toBe(rgb(String(colors.accent)));
    const weightOf = (word: string) =>
      (StyleSheet.flatten(propsWhere((p) => p.children === word && p.numberOfLines === 1).style as StyleProp<TextStyle>) ?? {}).fontWeight;
    expect(weightOf('Check in')).toBe(font.semibold);
    for (const part of [route, save]) expect(part.querySelector('[data-icon]')!.getAttribute('data-color')).toBe(String(colors.text));
    expect([weightOf('Directions'), weightOf('Save')]).toEqual([font.medium, font.medium]);
    expect(getComputedStyle(within(route).getByText('Directions')).color).toBe(rgb(String(colors.text)));
    // Named as the map's own button further down is: one act, one name.
    expect(route.getAttribute('aria-label')).toBe('Directions');
    expect(save.getAttribute('aria-label')).toBe('Save to a collection');
  });

  // A route, from wherever the reader is: what the map's own button opens.
  it('opens the route from the pill’s Directions, and is two parts for a place with nowhere to go', () => {
    state.checkin = true;
    show();
    fireEvent.click(screen.getByTestId('detail-head-directions'));
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(String(openURL.mock.calls[0][0])).toContain('/maps/dir/');
    cleanup();
    show(place({ lat: null, lng: null, google_place_id: null, address: null }));
    expect(parts().map((b) => b.getAttribute('data-testid'))).toEqual(['detail-checkin', 'detail-save']);
  });

  // Every place can be saved, so there is always a pill; Check in is its
  // first part only while the switch is on.
  it('is Directions and Save while check-in is switched off', () => {
    show();
    expect(parts().map((b) => b.getAttribute('data-testid'))).toEqual(['detail-head-directions', 'detail-save']);
    expect(screen.queryByTestId('detail-checkin')).toBeNull();
  });

  // The tour's second step points at Save. It pointed at the bookmark on
  // the photograph; it points at the page's pill now, not the bar's copy.
  it('is where the sign-up tour points for "save"', () => {
    show();
    const save = screen.getByTestId('detail-save');
    const anchored = tour.save.current as Element;
    expect(anchored).toBeTruthy();
    expect(save === anchored || save.contains(anchored) || anchored.contains(save)).toBe(true);
    expect(screen.getByTestId('detail-head-directions').contains(anchored)).toBe(false);
  });

  it('hands the place to the save sheet from the pill, and says a saved place is saved', () => {
    const p = place();
    show(p);
    const save = screen.getByTestId('detail-save');
    expect(a11yState('Save to a collection')).toEqual({ selected: false });
    fireEvent.click(save);
    expect(spies.save).toHaveBeenCalledWith(p);
    cleanup();
    state.saved = ['cong-caphe'];
    show(p);
    // The bookmark filled and the word, in the accent; and still a press,
    // to change which collections.
    const saved = screen.getByTestId('detail-saved');
    expect(screen.queryByTestId('detail-save')).toBeNull();
    expect(saved.getAttribute('aria-label')).toBe('Saved — change collections');
    expect(a11yState('Saved — change collections')).toEqual({ selected: true });
    expect(saved.textContent).toBe('Saved');
    expect(saved.querySelector('[data-icon="bookmark"]')!.getAttribute('data-color')).toBe(String(colors.accent));
    expect(getComputedStyle(within(saved).getByText('Saved')).color).toBe(rgb(String(colors.accent)));
    expect(getComputedStyle(saved.firstElementChild!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    fireEvent.click(saved);
    expect(spies.save).toHaveBeenCalledTimes(2);
  });

  // A place with no score still has a visit to record: the line stands
  // for the pill alone.
  it('keeps the check-in line when the place has no score', () => {
    state.checkin = true;
    state.uid = 'u1';
    show(place({ rating: null, rating_count: null }));
    expect(screen.queryByTestId('detail-rating')).toBeNull();
    expect(screen.getByTestId('detail-meta').contains(screen.getByTestId('detail-checkin'))).toBe(true);
  });

  it('draws the pill alone with no score, no check-in and no price', () => {
    show(place({ rating: null, rating_count: null }));
    const meta = screen.getByTestId('detail-meta');
    expect(meta.children).toHaveLength(1);
    expect(meta.firstElementChild!.firstElementChild).toBe(screen.getByTestId('detail-actions'));
  });

  // ── the visit itself: one row, now, at this place ──
  const visit = (id: string, minutesAgo: number) =>
    ({ id, place_slug: 'cong-caphe', city_id: 'hanoi', at: new Date(WED_10AM.getTime() - minutesAgo * 60000).toISOString() });

  it('writes a visit on the tap, asks the list to refresh, and tells the taste profile nothing', async () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    const noted = spies.note.mock.calls.length;
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledWith({ ownerId: 'u1', placeSlug: 'cong-caphe', cityId: 'hanoi' }));
    await waitFor(() => expect(spies.reloadCheckins).toHaveBeenCalledTimes(1));
    expect(spies.note).toHaveBeenCalledTimes(noted);
    expect(alert).not.toHaveBeenCalled();
  });

  // The visit's city is the place's; a row with none takes the city the
  // reader is browsing, and no city at all is still a visit.
  it('files a visit to a place with no city under the city in hand, or under none', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.city = { id: 'melbourne', tz: 'Australia/Melbourne' };
    show(place({ city_id: null }));
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledWith({ ownerId: 'u1', placeSlug: 'cong-caphe', cityId: 'melbourne' }));
    cleanup();
    spies.addCheckin.mockClear();
    state.city = null;
    show(place({ city_id: null }));
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledWith({ ownerId: 'u1', placeSlug: 'cong-caphe', cityId: null }));
  });

  // A visit is to a day (owner, 27 Nov 2026): the pill is worn the day
  // of the visit and plain the next, and plain, the tap checks in.
  it('is plain again the day after a visit, and the tap checks in rather than opening the history', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 25 * 60)];
    show();
    expect(screen.queryByTestId('detail-checked-in')).toBeNull();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledWith({ ownerId: 'u1', placeSlug: 'cong-caphe', cityId: 'hanoi' }));
    expect(screen.queryByTestId('checkin-visit')).toBeNull();
  });

  // ── the sheet that follows the tap (24 Nov 2026) ──

  it('raises the sheet over the visit just written, named for the place, and asks for no review while it is up', async () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    expect(screen.queryByTestId('checkin-sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    const sheet = await screen.findByTestId('checkin-sheet');
    expect(within(sheet).getByTestId('checkin-sheet-name').textContent).toBe('Cộng Cà Phê - Old Quarter');
    expect(within(sheet).getByTestId('checkin-sheet-done')).toBeTruthy();
    // Who sees it: Friends, for a reader who has never answered.
    expect(within(sheet).getByTestId('checkin-sheet-seen-friends').getAttribute('aria-checked')).toBe('true');
    expect(spies.review).not.toHaveBeenCalled();
  });

  it('writes the note to the visit the tap made, asks the list again, and only then asks for the review, with the count the visit made', async () => {
    state.checkin = true;
    state.uid = 'u1';
    // A visit somewhere else: this one is the reader's second.
    state.checkins = [{ ...visit('k0', 60 * 48), place_slug: 'elsewhere' }];
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await screen.findByTestId('checkin-sheet');
    expect(spies.reloadCheckins).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByTestId('checkin-sheet-note'), { target: { value: 'Crisp sourdough.' } });
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.saveCheckin).toHaveBeenCalledWith('k-new', { note: 'Crisp sourdough.', audience: 'friends' }));
    await waitFor(() => expect(spies.review).toHaveBeenCalledWith(2));
    expect(spies.reloadCheckins).toHaveBeenCalledTimes(2);
    document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
    await waitFor(() => expect(screen.queryByTestId('checkin-sheet')).toBeNull());
  });

  it('opens on the answer the reader gave last, and writes the answer with the visit even when no word is', async () => {
    state.checkin = true;
    state.uid = 'u1';
    // Their last answer, at another place: Only me.
    state.checkins = [{ ...visit('k0', 60 * 48), place_slug: 'elsewhere', audience: 'private' } as (typeof state.checkins)[number]];
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    const sheet = await screen.findByTestId('checkin-sheet');
    expect(within(sheet).getByTestId('checkin-sheet-seen-private').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.saveCheckin).toHaveBeenCalledWith('k-new', { note: null, audience: 'private' }));
    await waitFor(() => expect(spies.review).toHaveBeenCalledWith(2));
  });

  it('opens a new visit on Public when Public is offered, over the reader’s last answer, and writes it', async () => {
    state.checkin = true;
    state.publicOn = true;
    state.uid = 'u1';
    state.checkins = [{ ...visit('k0', 60 * 48), place_slug: 'elsewhere', audience: 'private' } as (typeof state.checkins)[number]];
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    const sheet = await screen.findByTestId('checkin-sheet');
    expect(within(sheet).getByTestId('checkin-sheet-seen-public').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.saveCheckin).toHaveBeenCalledWith('k-new', { note: null, audience: 'public' }));
  });

  it('asks for the review all the same when the sheet goes with no word written', async () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await screen.findByTestId('checkin-sheet');
    expect(spies.review).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.review).toHaveBeenCalledWith(1));
    expect(spies.reloadCheckins).toHaveBeenCalledTimes(2);
  });

  // The sheet is this scroll view's descendant in React's tree, and a
  // scroll view left at its default takes a tap made over the keyboard
  // and drops it: Done needed two presses on a phone.
  it('lets a press made while the keyboard is up reach the button it was made on', () => {
    show();
    expect(propsWhere((p) => p.testID === 'detail-place-cong-caphe' && 'contentContainerStyle' in p).keyboardShouldPersistTaps).toBe('handled');
  });

  // ── the line that says where the visit went (24 Nov 2026) ──

  const checkInAndClose = async () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await screen.findByTestId('checkin-sheet');
  };

  it('says a visit shared with friends is on the reader’s page, once the sheet has gone', async () => {
    await checkInAndClose();
    expect(spies.say).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.say).toHaveBeenCalledWith({ text: 'Added to your page', action: 'View' }));
    expect(spies.say).toHaveBeenCalledTimes(1);
  });

  it('says nothing for a visit kept to oneself', async () => {
    await checkInAndClose();
    fireEvent.click(screen.getByTestId('checkin-sheet-seen-private'));
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.review).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(spies.say).not.toHaveBeenCalled();
  });

  it('says nothing when Apple’s review sheet is on its way: one thing at a time', async () => {
    spies.review.mockResolvedValue(true);
    await checkInAndClose();
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(spies.review).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(spies.say).not.toHaveBeenCalled();
  });

  it('raises no sheet over a visit that was refused', async () => {
    state.checkin = true;
    state.uid = 'u1';
    spies.addCheckin.mockRejectedValueOnce(new Error('offline'));
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not check in', 'offline'));
    expect(screen.queryByTestId('checkin-sheet')).toBeNull();
    expect(spies.review).not.toHaveBeenCalled();
  });

  it('wears the visit once it is written: green, ticked, and named as a state', () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 60)];
    show();
    expect(screen.queryByTestId('detail-checkin')).toBeNull();
    const pill = screen.getByTestId('detail-checked-in');
    // The same ring, filled: one glyph in its second state.
    expect(pill.querySelector('[data-icon="checkmark-circle"]')!.getAttribute('data-color')).toBe(String(colors.okInk));
    // A word that shares nothing with the rest label — "Checked in"
    // beside "Check-in" read as the same verb at a glance.
    const word = within(pill).getByText('Visited');
    // The other word is in the pill too, as a ghost that sizes it (see
    // below) — hidden from the reader and from VoiceOver.
    expect(within(pill).getByText(/check in/i).getAttribute('aria-hidden')).toBe('true');
    // Green in the word and the glyph (above), and no fill: a part of
    // three with a fill would read as a switch set to it. It was a green
    // fill while this was a button of its own.
    const inner = getComputedStyle(pill.firstElementChild!);
    expect(inner.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(inner.borderTopWidth).toBe('0px');
    expect(getComputedStyle(word).color).toBe('rgb(143, 191, 138)'); // okInk, dark
    expect(a11yState('Visited — options').selected).toBe(true);
  });

  // One width in both states: the pill holds both words, the other one
  // at zero height, so it is as wide as the longer word whichever is
  // showing and does not breathe on the tap.
  it('keeps the word it is not showing as a zero-height ghost, so the pill holds one width', () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    const rest = screen.getByTestId('detail-checkin');
    const ghost = within(rest).getByTestId('detail-checkin-ghost');
    expect(ghost.textContent).toBe('Visited');
    expect(ghost.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(ghost).height).toBe('0px');
    expect(getComputedStyle(ghost).opacity).toBe('0');
    expect(within(rest).getByText('Check in').getAttribute('aria-hidden')).not.toBe('true');

    cleanup();
    state.checkins = [visit('k1', 60)];
    show();
    const worn = screen.getByTestId('detail-checked-in');
    expect(within(worn).getByTestId('detail-checkin-ghost').textContent).toBe('Check in');
    expect(within(worn).getByText('Visited').getAttribute('aria-hidden')).not.toBe('true');
  });

  it('says the worn state in Vietnamese without the word the rest label uses', () => {
    state.checkin = true;
    state.uid = 'u1';
    state.lang = 'vi';
    state.checkins = [visit('k1', 60)];
    show();
    const pill = screen.getByTestId('detail-checked-in');
    expect(within(pill).getByText('Đã qua').getAttribute('aria-hidden')).not.toBe('true');
    // "Check-in" is in the pill only as the ghost that sizes it.
    expect(within(pill).getByText(/check/i).getAttribute('aria-hidden')).toBe('true');
    expect(pill.getAttribute('aria-label')).toBe('Đã qua — tuỳ chọn');
  });

  it('opens the options on a worn pill: again, once ten minutes have passed, and undo', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 60), visit('k0', 60 * 24 * 3)];
    const navSpy = show() as unknown as { navigate: ReturnType<typeof vi.fn> };
    fireEvent.click(screen.getByTestId('detail-checked-in'));
    expect(await screen.findByText('Checked in here')).toBeTruthy();
    // The count is the Profile's pill, at the right of the title row —
    // one shape for "how many" across the app — not a line of words
    // under it. Flush with the trash column below: the history card's
    // 16 of padding, so the three right-edge things share one axis.
    expect(screen.queryByText('2 visits')).toBeNull();
    const head = screen.getByTestId('checkin-head');
    const badge = within(head).getByTestId('count-badge');
    expect(badge.textContent).toBe('2');
    expect(getComputedStyle(head).justifyContent).toBe('space-between');
    expect(getComputedStyle(badge).marginRight).toBe('16px');
    // The whole history here, newest first, each with its own undo —
    // not "last time" and one undo for the newest.
    const rows = screen.getAllByTestId('checkin-visit');
    expect(rows).toHaveLength(2);
    // The clocks as the screen's own formatter says them on this run's
    // clock, so the daylight-saving run reads the same test.
    const clock = (minutesAgo: number) => { const d = new Date(WED_10AM.getTime() - minutesAgo * 60000); return clockOf(d.getHours() * 60 + d.getMinutes()); };
    expect(rows[0].textContent).toContain(clock(60));
    expect(rows[1].textContent).toContain(clock(60 * 24 * 3));
    expect(clock(60)).not.toBe(clock(60 * 24 * 3));
    expect(screen.queryByText(/Last time/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Remove last check-in/ })).toBeNull();
    // "Again" is the sheet's one commit, so it wears the system's primary
    // button — the wide gradient CTA every sheet commits with — not a
    // menu row. The review row below it is a placeholder that says so
    // and refuses the tap: a row that looks live and does nothing
    // teaches the reader not to trust rows.
    const again = screen.getByTestId('detail-checkin-again');
    expect(again.getAttribute('role')).toBe('button');
    expect(within(again).getByText('Check in again')).toBeTruthy();
    const review = screen.getByRole('button', { name: 'Write a review' });
    expect(review.getAttribute('aria-disabled')).toBe('true');
    expect(within(review).getByText(/Coming soon/)).toBeTruthy();
    fireEvent.click(review);
    expect(navSpy.navigate).not.toHaveBeenCalled();
    // And the sheet is still here: a refused tap does not close it.
    document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
    expect(screen.getByText('Checked in here')).toBeTruthy();
    fireEvent.click(again);
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledTimes(1));
    expect(spies.removeCheckin).not.toHaveBeenCalled();
  });

  // Nothing had closed this sheet by tapping outside it; every test that
  // opened it left through a row.
  it('closes the options on a tap outside them, and checks nothing in or out', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 60)];
    show();
    fireEvent.click(screen.getByTestId('detail-checked-in'));
    expect(await screen.findByText('Checked in here')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Close'));
    document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
    await waitFor(() => expect(screen.queryByText('Checked in here')).toBeNull());
    expect(spies.addCheckin).not.toHaveBeenCalled();
    expect(spies.removeCheckin).not.toHaveBeenCalled();
  });

  it('takes back the visit chosen, not the newest, and keeps the sheet open for the rest', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 60), visit('k0', 60 * 24 * 3)];
    show();
    fireEvent.click(screen.getByTestId('detail-checked-in'));
    await screen.findByText('Checked in here');
    const rows = screen.getAllByTestId('checkin-visit');
    fireEvent.click(within(rows[1]).getByRole('button', { name: /Remove this visit/ }));
    await waitFor(() => expect(spies.removeCheckin).toHaveBeenCalledWith('k0'));
    expect(spies.removeCheckin).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(spies.reloadCheckins).toHaveBeenCalledTimes(1));
    // Still open: the web Modal would drop its children at the end of a
    // fade-out, so end any fade there is and look again.
    document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
    expect(screen.getByText('Checked in here')).toBeTruthy();
  });

  it('closes the sheet with the last visit taken back, since there is nothing left to show', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 60)];
    show();
    fireEvent.click(screen.getByTestId('detail-checked-in'));
    await screen.findByText('Checked in here');
    fireEvent.click(screen.getByRole('button', { name: /Remove this visit/ }));
    await waitFor(() => expect(spies.removeCheckin).toHaveBeenCalledWith('k1'));
    // The web Modal keeps its children until its fade-out ends; end it.
    document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
    await waitFor(() => expect(screen.queryByText('Checked in here')).toBeNull());
  });

  it('offers only the undo inside the ten-minute window — a second tap is not a second visit', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k1', 2), visit('k0', 60 * 24)];
    show();
    fireEvent.click(screen.getByTestId('detail-checked-in'));
    await screen.findByText('Checked in here');
    expect(screen.queryByTestId('detail-checkin-again')).toBeNull();
    // The review placeholder stays; it is not what the window is about.
    expect(screen.getByRole('button', { name: 'Write a review' })).toBeTruthy();
    const rows = screen.getAllByTestId('checkin-visit');
    fireEvent.click(within(rows[0]).getByRole('button', { name: /Remove this visit/ }));
    // The newest one, and only it: the visit a day ago stays.
    await waitFor(() => expect(spies.removeCheckin).toHaveBeenCalledWith('k1'));
    await waitFor(() => expect(spies.reloadCheckins).toHaveBeenCalledTimes(1));
  });

  it('offers no "again" once this place has three visits in the day', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [visit('k3', 60), visit('k2', 60 * 5), visit('k1', 60 * 9), visit('k0', 60 * 48)];
    show();
    fireEvent.click(screen.getByTestId('detail-checked-in'));
    await screen.findByText('Checked in here');
    expect(screen.queryByTestId('detail-checkin-again')).toBeNull();
    expect(within(screen.getByTestId('checkin-head')).getByTestId('count-badge').textContent).toBe('4');
    expect(screen.getAllByRole('button', { name: /Remove this visit/ })).toHaveLength(4);
  });

  // A refusal reads the visits afresh to say which rule it was: from one
  // phone only the day's fifty is reachable, and the other two mean a
  // second phone's visit the list on screen does not have.
  const refusedWith = async (fresh: unknown[] | Error) => {
    state.checkin = true;
    state.uid = 'u1';
    state.lang = 'vi';
    spies.addCheckin.mockRejectedValueOnce(new Error('daily_limit'));
    if (fresh instanceof Error) spies.fetchMine.mockRejectedValueOnce(fresh);
    else spies.fetchMine.mockResolvedValueOnce(fresh);
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    return alert.mock.calls[alert.mock.calls.length - 1];
  };
  const here = (id: string, minutesAgo: number) => ({ ...visit(id, minutesAgo), place_slug: 'cong-caphe' });

  it('says the day’s fifty, in the reader’s words, when nothing here explains the refusal', async () => {
    const [title, said] = await refusedWith([{ ...visit('k1', 30), place_slug: 'elsewhere' }]);
    expect(title).toBe('Không check-in được');
    expect(said).toMatch(/50 lần trong một ngày qua/);
    expect(spies.fetchMine).toHaveBeenCalledWith('u1');
    // Asked again, so another phone's visits show.
    expect(spies.reloadCheckins).toHaveBeenCalledTimes(1);
  });

  it('says three here when another phone made them', async () => {
    const [, said] = await refusedWith([here('k3', 60), here('k2', 60 * 5), here('k1', 60 * 9)]);
    expect(said).toMatch(/ở đây 3 lần/);
  });

  it('says a moment ago when another phone checked in here inside ten minutes', async () => {
    const [, said] = await refusedWith([here('k1', 2)]);
    expect(said).toBe('Bạn vừa check-in ở đây. Thử lại sau ít phút nhé.');
  });

  it('falls back on the list it has when the fresh one cannot be read', async () => {
    const [, said] = await refusedWith(new Error('offline'));
    expect(said).toMatch(/50 lần/);
  });

  it('shows any other refusal as it came, without asking the visits again', async () => {
    state.checkin = true;
    state.uid = 'u1';
    spies.addCheckin.mockRejectedValueOnce(new Error('offline'));
    show();
    fireEvent.click(screen.getByTestId('detail-checkin'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not check in', 'offline'));
    expect(spies.fetchMine).not.toHaveBeenCalled();
    expect(spies.reloadCheckins).not.toHaveBeenCalled();
  });

  // ── the price, which ships hidden ──
  //
  // It is the chip that pushes a three-category place onto a second line,
  // and this screen is the only surface in the app that has ever drawn a
  // price — so it is a switch rather than a deletion, and the switch is
  // off. The tests that used to read the price now turn it on, because
  // what they pin is the rendering, which has to keep working for the
  // release that brings it back.
  it('draws no price at all as it ships', () => {
    show();
    expect(screen.queryByText(/person|Free/)).toBeNull();
    expect(document.querySelector('[data-icon="pricetag-outline"]')).toBeNull();
  });

  it('draws a paid price per person once the switch is on', () => {
    state.price = true;
    show();
    expect(screen.getByText('~45k ₫ / person')).toBeTruthy();
    expect(document.querySelector('[data-icon="pricetag-outline"]')).toBeTruthy();
  });

  it('shows FREE as its own pill, without a price tag glyph', () => {
    state.price = true;
    show(place({ price_vnd: 0 }));
    expect(screen.getByText('Free')).toBeTruthy();
    expect(document.querySelector('[data-icon="pricetag-outline"]')).toBeNull();
  });

  it('shows no price at all when none is known, switch or no switch', () => {
    state.price = true;
    show(place({ price_vnd: null, price_display: null }));
    expect(screen.queryByText(/person|Free/)).toBeNull();
  });


  it('prints the description', () => {
    show();
    expect(screen.getByText('Military-green coconut coffee.')).toBeTruthy();
  });

  it('omits the description paragraph for a place without one', () => {
    show(place({ desc_en: null, desc_vi: null }));
    expect(screen.queryByText('Military-green coconut coffee.')).toBeNull();
  });

  it('shows a description written only in Japanese to a Japanese reader', () => {
    state.lang = 'ja';
    show(place({ desc_en: null, desc_vi: null, desc_ja: 'ココナッツコーヒー。' }));
    expect(screen.getByText('ココナッツコーヒー。')).toBeTruthy();
  });

  // Since 13 Oct 2026 the Japanese arrives in the row's `i18n` object and
  // the column is no longer selected. The object wins when both are
  // present, and a Japanese blurb from the object is the reader's own
  // language — no "English original" note under it.
  it('reads the Japanese name and blurb from the i18n object, ahead of any column', () => {
    state.lang = 'ja';
    show(place({
      name_ja: 'column name', desc_ja: 'column desc',
      i18n: { ja: { name: 'オブジェクトの店', desc: '湖畔のカフェです。', machine: true } },
    }));
    expect(screen.getByText('オブジェクトの店')).toBeTruthy();
    expect(screen.getByTestId('detail-desc').textContent).toContain('湖畔のカフェです。');
    expect(screen.queryByText('column desc')).toBeNull();
    expect(screen.queryByTestId('blurb-fallback')).toBeNull();
  });
});

describe('PlaceDetailScreen — hero', () => {
  it('shows the emoji instead of a carousel when there are no photos', () => {
    show();
    expect(screen.getByText('☕')).toBeTruthy();
    expect(heroPhotos()).toEqual([]);
    expect(screen.queryByText(/\d \/ \d/)).toBeNull();
  });

  it('falls back to a pin for a place with no emoji either', () => {
    show(place({ emoji: null }));
    expect(screen.getByText('📍')).toBeTruthy();
  });

  it('opens on the cover photo, skipping hidden ones, and counts only visible ones', () => {
    show(place({
      place_photos: [
        photo('b.jpg', { sort_order: 1 }),
        photo('hidden.jpg', { is_hidden: true }),
        photo('cover.jpg', { is_cover: true, sort_order: 5 }),
      ],
    }));
    expect(heroPhotos()[0]).toBe('cover.jpg');
    expect(heroPhotos()).toEqual(['cover.jpg', 'b.jpg']);
    expect(heroPage()).toEqual({ page: 0, count: 2 });
  });

  // Dots, where "1 / 3" was (owner, 5 Dec 2026 — `PageCount` has the
  // three turns of it): one row of them, no number on the photograph and
  // no glyph beside them. VoiceOver keeps its own position: every
  // photograph is still "Photo n of m".
  it('says where the reader is as dots, once, with no number on the photograph', () => {
    show(place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 }), photo('c.jpg', { sort_order: 2 })] }));
    expect(dotsOf(screen.getByTestId('detail-photos-count'))).toBe('1 / 3');
    expect(screen.queryByText(/^\d+ ?\/ ?\d+$/)).toBeNull();
    expect(document.querySelector('[data-icon="images-outline"]')).toBeNull();
    expect(heroPage()).toEqual({ page: 0, count: 3 });
  });

  it('names each photo, and where it sits in the set, for VoiceOver', () => {
    show(place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 }), photo('c.jpg', { sort_order: 2 })] }));
    // On the press around each picture, since the picture is one.
    const labels = ['a.jpg', 'b.jpg', 'c.jpg'].map((uri) =>
      document.querySelector(`img[src="${uri}"]`)!.closest('[aria-label]')!.getAttribute('aria-label'));
    expect(labels).toEqual([
      'Photo 1 of 3 of Cộng Cà Phê - Old Quarter',
      'Photo 2 of 3 of Cộng Cà Phê - Old Quarter',
      'Photo 3 of 3 of Cộng Cà Phê - Old Quarter',
    ]);
  });

  // ── the photographs open to the whole screen ──
  //
  // From the picture and from the count, which leads with the mark for
  // it: a press on a photograph is found by nobody who was not told
  // (owner, 29 Nov 2026).
  it('opens the photograph on screen to the whole screen from the picture, and shuts', () => {
    show(place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 }), photo('c.jpg', { sort_order: 2 })] }));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    swipeTo(1);
    fireEvent.click(document.querySelector('img[src="b.jpg"]')!.closest('[aria-label]')!);
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('2/3');
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    // The strip is where it was left.
    expect(heroPage().page).toBe(1);
  });

  // The zoom is on the photograph it opens, at its foot's right where
  // the count was (owner, 5 Dec 2026): the bar's right corner went to the
  // list's next place. It was the bar's from 29 Nov, and for a morning
  // before that the count's own mark, "⤢ 1 / 2".
  it('opens them from the zoom on the photograph’s foot too, at the photograph on screen', () => {
    show(place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 })] }));
    const zoom = screen.getByRole('button', { name: 'See the photos full screen' });
    expect(zoom).toBe(screen.getByTestId('detail-zoom'));
    expect(screen.getByTestId('detail-bar').contains(zoom)).toBe(false);
    expect(screen.getByTestId('detail-hero').contains(zoom)).toBe(true);
    expect(zoom.querySelector('[data-icon="expand-outline"]')!.getAttribute('data-color')).toBe(onPhoto.text);
    // The bar's disc, on the foot's marks: the page's margin in, 12 over the sheet.
    const seat = propsWhere((p) => p.testID === 'detail-zoom');
    expect(StyleSheet.flatten(seat.style as never)).toMatchObject({ position: 'absolute', right: space.page, bottom: photoSheet.rise + 12 });
    expect(StyleSheet.flatten(seat.contentStyle as never)).toMatchObject({ width: 36, height: 36, borderRadius: 18 });
    swipeTo(1);
    fireEvent.click(zoom);
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('2/2');
  });

  // Dots and nothing to press: each photograph is its own press, and
  // the zoom is the control. Level with the bar's two discs, whose row
  // is 44 tall, 6 under the clock: (44 − 20) / 2 under that.
  it('leaves the dots a mark: level with the bar, no press, unread by VoiceOver', () => {
    show(place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 })] }));
    const count = screen.getByTestId('detail-photos-count');
    expect(dotsOf(count)).toBe('1 / 2');
    expect(count.style.top).toBe(`${INSET_TOP + 6 + 12}px`);
    expect(count.querySelector('[data-icon]')).toBeNull();
    expect(count.getAttribute('role')).toBeNull();
    expect(count.getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(count).pointerEvents).toBe('none');
  });

  // One photograph has nowhere to swipe to, so no count, and is still a
  // picture to open. None, and there is nothing to zoom.
  it('keeps the zoom for a single photograph, and draws none for a place with no photograph', () => {
    show(place({ place_photos: [photo('a.jpg')] }));
    expect(screen.queryByTestId('detail-photos-count')).toBeNull();
    fireEvent.click(screen.getByTestId('detail-zoom'));
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
    cleanup();
    show(place({ place_photos: [] }));
    expect(screen.queryByTestId('detail-zoom')).toBeNull();
  });

  // The credit goes wherever the picture does.
  it('credits the photographer on the whole screen as well, photograph by photograph', () => {
    state.credit = true;
    show(place({ place_photos: [photo('a.jpg', { attribution_name: 'Linh' }), photo('b.jpg', { sort_order: 1 })] }));
    fireEvent.click(document.querySelector('img[src="a.jpg"]')!.closest('[aria-label]')!);
    expect(screen.getByTestId('photo-viewer-credit').textContent).toBe('Linh');
    const pager = propsWhere((p) => p.testID === 'photo-viewer-pager');
    act(() => { (pager.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { x: WIDTH } } }); });
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('2/2');
    expect(screen.queryByTestId('photo-viewer-credit')).toBeNull();
  });

  it('moves the count as the carousel is swiped', () => {
    show(place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 }), photo('c.jpg', { sort_order: 2 })] }));
    swipeTo(2);
    expect(heroPage().page).toBe(2);
    expect(dotsOf(screen.getByTestId('detail-photos-count'))).toBe('3 / 3');
  });

  // The keeper's way of choosing a cover: swipe to the picture here, set
  // it in the gallery, come back. The catalog reload puts it first; the
  // carousel has to follow it there rather than stay on the page it was
  // on, which now holds a different photograph under the same counter.
  it('goes back to the first page, on the new cover, when the cover changes', () => {
    const three = (cover: string) => place({
      place_photos: ['a.jpg', 'b.jpg', 'c.jpg'].map((u, i) => photo(u, { sort_order: i, is_cover: u === cover })),
    });
    state.catalog = { loading: false, data: [three('a.jpg')] };
    const n = nav();
    const r = render(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    swipeTo(2);
    expect(heroPage().page).toBe(2);
    const pageBefore = document.querySelector('img[src="c.jpg"]');

    state.catalog = { loading: false, data: [three('c.jpg')] };
    r.rerender(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    expect(heroPage().page).toBe(0);
    expect(heroPhotos()[0]).toBe('c.jpg');
    // And the strip itself started again: the scroll view was remounted
    // (`scrollKey`), so the page for c.jpg is a new node and the strip's
    // offset is back at the first page rather than three pages in, where
    // it would have shown b.jpg under a counter saying 1 / 3. Keyed by
    // uri, a kept scroll view would have reused the node.
    expect(document.querySelector('img[src="c.jpg"]')).not.toBe(pageBefore);
  });

  // The owner's crash (23 Oct 2026): on page 3, into the gallery, two
  // photographs deleted, back — a page that was no longer there. The
  // strip starts over, as for a new cover, and the screen stands.
  it('goes back to the first page when photographs are deleted under it', () => {
    const p = (n: number) => place({
      place_photos: ['a.jpg', 'b.jpg', 'c.jpg'].slice(0, n).map((u, i) => photo(u, { sort_order: i, is_cover: i === 0 })),
    });
    state.catalog = { loading: false, data: [p(3)] };
    const n = nav();
    const r = render(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    swipeTo(2);
    state.catalog = { loading: false, data: [p(2)] };
    r.rerender(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    expect(heroPage().page).toBe(0);
    expect(dotsOf(screen.getByTestId('detail-photos-count'))).toBe('1 / 2');
  });

  // The catalog carries the cover alone (owner, 29 Oct 2026); the page
  // asks for the rest and draws them when they come.
  it('opens on the catalog’s cover, and adds the rest of the set when it comes', () => {
    const cover = photo('a.jpg', { id: 'a', is_cover: true });
    const p = place({ place_photos: [cover] });
    state.catalog = { loading: false, data: [p] };
    const n = nav();
    const r = render(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    expect(heroPhotos()).toEqual(['a.jpg']);
    // Asked by name, with the catalog's own row as the stamp.
    expect(spies.photos).toHaveBeenLastCalledWith(['cong-caphe'], p);

    state.photos = { loading: false, data: { 'cong-caphe': [photo('b.jpg', { id: 'b', sort_order: 1 }), cover, photo('c.jpg', { id: 'c', sort_order: 2 })] } };
    r.rerender(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    expect(heroPhotos()).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(dotsOf(screen.getByTestId('detail-photos-count'))).toBe('1 / 3');
  });

  // Back from the gallery with a new cover: the catalog has it, the set
  // fetched before has not caught up. The page shows the new cover alone
  // rather than putting the old one back in front.
  it('keeps the new cover alone while the set still leads with the old one', () => {
    state.photos = { loading: false, data: { 'cong-caphe': [photo('a.jpg', { id: 'a', is_cover: true }), photo('b.jpg', { id: 'b', sort_order: 1 })] } };
    show(place({ place_photos: [photo('b.jpg', { id: 'b', is_cover: true, sort_order: 1 })] }));
    expect(heroPhotos()).toEqual(['b.jpg']);
  });

  it('asks nothing more for a place from elsewhere, which brought its own set', () => {
    state.catalog = { loading: false, data: [] };
    state.elsewhere = { loading: false, data: place({ place_photos: [photo('a.jpg'), photo('b.jpg', { sort_order: 1 })] }) };
    render(<PlaceDetailScreen navigation={nav()} route={route('cong-caphe')} />);
    expect(spies.photos).toHaveBeenLastCalledWith(null, undefined);
    expect(heroPhotos()).toEqual(['a.jpg', 'b.jpg']);
  });

  // Only a new cover moves the reader. A reload that changes nothing
  // else about the photographs must not throw away where they had got to.
  it('keeps the page across a reload that leaves the cover where it was', () => {
    const p = place({ place_photos: [photo('a.jpg', { is_cover: true }), photo('b.jpg', { sort_order: 1 })] });
    state.catalog = { loading: false, data: [p] };
    const n = nav();
    const r = render(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    swipeTo(1);
    state.catalog = { loading: false, data: [{ ...p, rating: 4.9 } as Place] };
    r.rerender(<PlaceDetailScreen navigation={n} route={route('cong-caphe')} />);
    expect(heroPage().page).toBe(1);
  });

  it('credits the photographer of the photo on screen when attribution is on', () => {
    state.credit = true;
    show(place({
      place_photos: [
        photo('a.jpg', { attribution_name: 'Linh' }),
        photo('b.jpg', { sort_order: 1, attribution_name: 'Minh' }),
      ],
    }));
    const credit = screen.getByText('Linh');
    // Above the zoom and flush to its right edge: 30 (the zoom's
    // bottom, 12 over the sheet's 18) + 36 (its disc) + 6.
    expect(getComputedStyle(credit).bottom).toBe('72px');
    expect(getComputedStyle(credit).right).toBe(`${space.page}px`);
    expect(getComputedStyle(credit).textAlign).toBe('right');
    swipeTo(1);
    expect(screen.getByText('Minh')).toBeTruthy();
    expect(screen.queryByText('Linh')).toBeNull();
  });

  it('prints no credit while the attribution flag is off', () => {
    show(place({ place_photos: [photo('a.jpg', { attribution_name: 'Linh' })] }));
    expect(screen.queryByText('Linh')).toBeNull();
  });
});

// The photograph to the screen's edges and under the clock, as a person's
// cover is, with `person/Bar`'s bar over it (owner, 29 Nov 2026): the way
// back and the bookmark each in a disc of glass, and the place's name in
// the bar only once the photograph has gone under it. Until then it was
// the owner's mock-up of 12 Nov: a bar on the paper with back, the name
// centred and the bookmark, over the photograph as a 5:8 card.
describe('PlaceDetailScreen — the bar', () => {
  const flat = (v: unknown) => StyleSheet.flatten(v as StyleProp<ViewStyle>) ?? {};
  /** The page carried up by `y`, as the scroll view reports it. */
  const scrollTo = (y: number) => {
    const page = propsWhere((p) => typeof p.onScroll === 'function' && p.scrollEventThrottle === 16 && p.horizontal !== true);
    act(() => { (page.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y } } }); });
  };
  const inkOf = (icon: string) => document.querySelector(`[data-icon="${icon}"]`)!.getAttribute('data-color');

  it('holds the way back over the photograph, alone for a place from no list, and says no name while the photograph does', () => {
    show(place({ place_photos: [photo('a.jpg', { is_cover: true })] }));
    const bar = screen.getByTestId('detail-bar');
    const back = screen.getByTestId('detail-back');
    const name = screen.getByTestId('detail-name');
    expect(bar.contains(back)).toBe(true);
    expect(getComputedStyle(bar).position).toBe('absolute');
    // The way back, and nothing else for a place opened from no list:
    // the zoom is on the photograph's foot since 5 Dec 2026, and Save a
    // part of the pill since 29 Nov.
    expect(within(bar).getAllByRole('button')).toEqual([back]);
    expect(bar.querySelector('[data-icon="bookmark-outline"]')).toBeNull();
    expect(screen.queryByTestId('detail-tools-glass')).toBeNull();
    // The name is on the photograph; the bar says nothing while the
    // photograph is under it.
    expect(bar.contains(name)).toBe(false);
    expect(screen.getByTestId('detail-hero').contains(name)).toBe(true);
    expect(screen.queryByTestId('detail-bar-title')).toBeNull();
    const img = document.querySelector('img[src="a.jpg"]')!;
    expect(bar.contains(img)).toBe(false);
  });

  it('draws the way back in a disc of glass, in the photograph’s ink', () => {
    show();
    const disc = getComputedStyle(screen.getByTestId('detail-back-glass'));
    expect([disc.width, disc.height, disc.borderTopLeftRadius]).toEqual(['36px', '36px', '18px']);
    expect(disc.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    const back = screen.getByTestId('detail-back').querySelector('[data-icon="chevron-back"]')!;
    expect([back.getAttribute('data-size'), back.getAttribute('data-color')]).toEqual(['22', onPhoto.text]);
  });

  it('writes the brand on the photograph, on two lines at most, as the page’s heading', () => {
    show(place({ name_en: 'Cộng Cà Phê - Old Quarter' }));
    const name = screen.getByTestId('detail-name');
    expect(name.textContent).toBe('Cộng Cà Phê');
    const props = propsWhere((p) => p.testID === 'detail-name');
    const text = flat(props.style) as TextStyle;
    expect(text.textAlign).toBeUndefined();
    // A person's name on their cover, to the point.
    expect([text.fontSize, text.lineHeight]).toEqual([22, 28]);
    expect(props.numberOfLines).toBe(2);
    expect(props.accessibilityRole).toBe('header');
  });

  // 400 x 800 here: the bar's foot meets the photograph's at 400 - 50.
  it('names the place in the bar once the photograph has gone under it, in the page’s ink', () => {
    show(place({ name_en: 'Cộng Cà Phê - Old Quarter' }));
    scrollTo(349);
    expect(inkOf('chevron-back')).toBe(onPhoto.text);
    scrollTo(350);
    expect(screen.getByTestId('detail-bar-title').textContent).toBe('Cộng Cà Phê');
    expect(propsWhere((p) => p.testID === 'detail-bar-title').accessibilityRole).toBe('header');
    expect(inkOf('chevron-back')).toBe(String(colors.text));
    scrollTo(0);
    expect(screen.queryByTestId('detail-bar-title')).toBeNull();
    expect(inkOf('chevron-back')).toBe(onPhoto.text);
  });

  // The zoom scrolls away with the photograph it stands on; nothing in
  // the bar comes and goes for it any more.
  it('keeps the zoom on the photograph, in the page and not the bar, wherever the page is', () => {
    show(place({ place_photos: [photo('a.jpg')] }));
    for (const y of [0, 349, 350, 0]) {
      scrollTo(y);
      expect(screen.getByTestId('detail-hero').contains(screen.getByTestId('detail-zoom'))).toBe(true);
    }
  });

  // A square on a phone; `heroHeight` holds it to 58% of a window
  // squarer than one.
  it('draws the photographs as a square to the screen’s edges, ending on the sheet', () => {
    show(place({ place_photos: [photo('a.jpg', { is_cover: true }), photo('b.jpg', { sort_order: 1 })] }));
    const strip = propsWhere((p) => typeof p.countTop === 'number' && typeof p.renderPage === 'function');
    expect([strip.width, strip.height]).toEqual([WIDTH, WIDTH]);
    expect(strip.countTop).toBe(INSET_TOP + 6 + 12);
    const hero = getComputedStyle(screen.getByTestId('detail-hero'));
    expect([hero.height, hero.marginLeft]).toEqual([`${WIDTH}px`, '0px']);
    const sheet = getComputedStyle(screen.getByTestId('detail-sheet'));
    expect([sheet.position, sheet.bottom, sheet.height]).toEqual(['absolute', '0px', `${photoSheet.rise}px`]);
    expect([sheet.borderTopLeftRadius, sheet.borderTopRightRadius, sheet.borderBottomLeftRadius])
      .toEqual([`${photoSheet.round}px`, `${photoSheet.round}px`, '']);
    expect(sheet.backgroundColor).toBe(rgb(String(colors.bg)));
    expect(heroHeight(400, 800)).toBe(400);
    expect(heroHeight(1024, 768)).toBe(445);
  });

  // The same dark, sheet and scrim with no photograph: the clock and the
  // discs are light over it either way.
  it('keeps the hero’s ground and sheet for a place with no photograph', () => {
    show(place({ place_photos: [] }));
    expect(screen.getByTestId('detail-no-photo')).toBeTruthy();
    expect(screen.getByTestId('detail-sheet')).toBeTruthy();
    expect(screen.getByTestId('detail-hero-scrim-top')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'See the photos full screen' })).toBeNull();
    expect(screen.queryByTestId('detail-zoom-glass')).toBeNull();
  });

  // The mock-up has no share, and the owner asked for the mock-up.
  it('offers no share', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(document.querySelector('[data-icon="share-outline"]')).toBeNull();
    expect(shareSpy).not.toHaveBeenCalled();
  });

  // UX-07: an English literal, read as "Back" in the middle of a
  // Vietnamese screen.
  it('names Back in the reader\'s language', () => {
    state.lang = 'vi';
    show();
    expect(screen.getByTestId('detail-back')).toBe(screen.getByRole('button', { name: 'Quay lại' }));
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('goes back', () => {
    const n = show();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(n.goBack).toHaveBeenCalledTimes(1);
  });

});

// ── the outside links ──
//
// Three rows that all had the same fault: they showed a machine's version
// of an address. The website row trimmed the scheme and the `www.` and left
// everything else, so 70 of the catalog's 413 websites ran off the end of
// the row mid-tracking-parameter; and the two accounts a venue actually
// posts from were not drawn at all, though 166 of them have been sitting in
// `threads_handle` since September.

// ── a long address ──
//
// Of the 648 published places, 254 fit on one line beside the Directions
// button and 606 fit in two. Forty-two do not, and those forty-two are the
// whole of this: a card that grows to five lines for one address in
// fifteen costs the other fourteen the opening hours.
//
// `onTextLayout` never fires in jsdom, which lays nothing out, so the
// screen's own handler is called with the line count a phone would have
// reported. What that pins is the arithmetic around the measurement, not
// the measurement.

describe('PlaceDetailScreen — an address too long for the card', () => {
  const addressProps = () => propsWhere((p) => p.testID === 'detail-address') as
    unknown as { numberOfLines?: number; onTextLayout: (e: unknown) => void };
  const measure = (lines: number) => act(() => {
    addressProps().onTextLayout({ nativeEvent: { lines: Array.from({ length: lines }) } });
  });

  // The first paint runs unclamped on purpose. `onTextLayout` reports the
  // lines it actually drew, so a Text already limited to two could only
  // ever report two and could never say whether there was a third.
  it('measures before it clamps', () => {
    show();
    expect(addressProps().numberOfLines).toBeUndefined();
  });

  it('holds a long address to two lines once it knows', () => {
    show();
    measure(4);
    expect(addressProps().numberOfLines).toBe(2);
  });

  it('leaves a short one alone', () => {
    show();
    measure(1);
    expect(addressProps().numberOfLines).toBe(2);
    expect(screen.queryByTestId('detail-address-toggle')!.getAttribute('role')).toBeNull();
  });

  // Read off the props, like `hoursState` does: react-native-web drops
  // `accessibilityState` on a plain View rather than turning it into
  // `aria-expanded`, so an assertion on the DOM would pass vacuously.
  const expanded = () => (propsWhere((p) => p.testID === 'detail-address-toggle')
    .accessibilityState as unknown as { expanded?: boolean } | undefined)?.expanded;

  it('opens on a tap and closes on the next', () => {
    show();
    measure(4);
    expect(expanded()).toBe(false);

    fireEvent.click(screen.getByTestId('detail-address-toggle'));
    expect(addressProps().numberOfLines).toBeUndefined();
    expect(expanded()).toBe(true);

    fireEvent.click(screen.getByTestId('detail-address-toggle'));
    expect(addressProps().numberOfLines).toBe(2);
    expect(expanded()).toBe(false);
  });

  // A control that does nothing is worse than no control: VoiceOver would
  // announce a button on three cards in five and open nothing.
  it('is not a control at all when there is nothing to open', () => {
    show();
    measure(2);
    expect(screen.getByTestId('detail-address-toggle').getAttribute('role')).toBeNull();
    expect(expanded()).toBeUndefined();
  });

  // The button is the row's other half, and a row that grows must not take
  // it along: a target that moves under the thumb between the look and the
  // tap is the oldest bug in a list.
  it('leaves the Directions button exactly where it was', () => {
    show();
    measure(4);
    const before = getComputedStyle(screen.getByTestId('detail-directions').parentElement!);
    const box = { top: before.marginTop, shrink: before.flexShrink };

    fireEvent.click(screen.getByTestId('detail-address-toggle'));
    const after = getComputedStyle(screen.getByTestId('detail-directions').parentElement!);
    expect({ top: after.marginTop, shrink: after.flexShrink }).toEqual(box);
  });
});

describe('PlaceDetailScreen — website, Instagram and Threads', () => {
  it('shows a website as its domain, not as its URL', () => {
    show(place({
      website: 'https://anticofornaio.com/?utm_source=google&utm_medium=organic&utm_campaign=mapera',
    }));
    expect(screen.getByTestId('detail-website').textContent).toBe('anticofornaio.com');
  });

  // The label is short; the destination is not. A stripped URL may 404,
  // and what the venue handed out is what the tap has to carry.
  it('still opens the whole URL it was given', () => {
    show(place({ website: 'https://anticofornaio.com/menu?utm_source=google' }));
    fireEvent.click(screen.getByRole('button', { name: /Website/ }));
    expect(openURL).toHaveBeenCalledWith('https://anticofornaio.com/menu?utm_source=google');
  });

  it('draws a handle with its @ back on, and opens the account', () => {
    show(place({ instagram_handle: 'cab.cafesg', threads_handle: 'sweet.as.hanoi' }));
    expect(screen.getByTestId('detail-instagram').textContent).toBe('@cab.cafesg');
    expect(screen.getByTestId('detail-threads').textContent).toBe('@sweet.as.hanoi');

    fireEvent.click(screen.getByRole('button', { name: /Instagram/ }));
    expect(openURL).toHaveBeenCalledWith('https://www.instagram.com/cab.cafesg');
    fireEvent.click(screen.getByRole('button', { name: /Threads/ }));
    expect(openURL).toHaveBeenCalledWith('https://www.threads.com/@sweet.as.hanoi');
  });

  // Handles are stored bare, but a row typed in by hand with its @ still
  // prints one: the card goes through `lib/handle.atHandle`, which strips
  // the stored @ before putting its own back. The second `atHandle` that
  // used to live in `lib/links` did not, and drew "@@".
  it('draws one @ for a handle that was stored with its own', () => {
    show(place({ instagram_handle: '@cab.cafesg', threads_handle: '@@sweet.as.hanoi' }));
    expect(screen.getByTestId('detail-instagram').textContent).toBe('@cab.cafesg');
    expect(screen.getByTestId('detail-threads').textContent).toBe('@sweet.as.hanoi');
  });

  // Ionicons' own monochrome marks, not the brands' full-colour ones. Two
  // saturated logos in a grey gutter pull the eye off the words, and that
  // column is the point of the card.
  it('uses the icon font\'s own logos rather than the brands\' artwork', () => {
    show(place({ instagram_handle: 'cab.cafesg', threads_handle: 'cab.cafesg' }));
    expect(document.querySelector('[data-icon="logo-instagram"]')).toBeTruthy();
    expect(document.querySelector('[data-icon="logo-threads"]')).toBeTruthy();
  });

  it('draws no handle row for a place that has none', () => {
    show();
    expect(screen.queryByTestId('detail-instagram')).toBeNull();
    expect(screen.queryByTestId('detail-threads')).toBeNull();
  });

  // Forty-seven of the catalog's websites are Instagram profile URLs. With
  // the handle drawn above, the website row would be the same account said
  // twice — once as a name and once as a URL.
  it('drops a website that only repeats the handle above it', () => {
    show(place({
      website: 'https://www.instagram.com/cab.cafesg?igsh=MXJod3k3',
      instagram_handle: 'cab.cafesg',
    }));
    expect(screen.getByTestId('detail-instagram')).toBeTruthy();
    expect(screen.queryByTestId('detail-website')).toBeNull();
  });

  // But only when there is a handle to repeat: on a place nobody has looked
  // up, that URL is the one way to reach the venue.
  it('keeps a profile URL when no handle has been recorded', () => {
    show(place({ website: 'https://www.instagram.com/someone' }));
    expect(screen.getByTestId('detail-website').textContent).toBe('instagram.com');
  });

  // A Facebook page has no column and no row, so the website row carries it.
  it('keeps a Facebook page in the website row', () => {
    show(place({
      website: 'https://www.facebook.com/people/magichastand/61567169829674/?mibextid=wwXIfr',
      instagram_handle: 'magicha.zenbar',
    }));
    expect(screen.getByTestId('detail-website').textContent).toBe('facebook.com');
  });

  // The card opens on whichever row a place actually has, and the hairline
  // rule follows it: the first row draws none above itself.
  it('lets a handle open the card when there is nothing above it', () => {
    show(place({
      address: null, opening_hours: [], phone: null, website: null,
      instagram_handle: 'cab.cafesg',
    }));
    expect(screen.getByTestId('detail-instagram')).toBeTruthy();
  });
});

describe('PlaceDetailScreen — the map', () => {
  const map = () => document.querySelector('[data-stub="MiniMap"]') as HTMLElement | null;

  it('draws the place on a map', () => {
    show();
    expect(map()).toBeTruthy();
  });

  // The same picture the place wears on Explore's map. Google's default
  // teardrop said only "a place", on a screen already about one place,
  // while the chips two rows above it said Focus and Cafés.
  it('draws the pin in the place\u2019s own category, like the places map', () => {
    show(place({ categories: ['cafes'] }));
    expect(map()!.getAttribute('data-pin'))
      .toBe(String(pinImage({ categories: ['cafes'] }, null, false)));
  });

  // Different category, different picture — which is the whole claim, and
  // an assertion against `pinImage` alone would pass on a constant.
  it('gives a different category a different pin', () => {
    show(place({ categories: ['nightlife'] }));
    const nightlife = map()!.getAttribute('data-pin');
    cleanup();
    show(place({ categories: ['cafes'] }));
    expect(map()!.getAttribute('data-pin')).not.toBe(nightlife);
  });

  // Plain, not the coral `chosen` art: that variant exists to win a fight
  // with 250 other pins and there is no fight on a page about one place.
  // Plain is also the variant that keeps the category's own colour as the
  // fill, which is the thing being said.
  it('uses the plain pin, not the chosen one', () => {
    show(place({ categories: ['cafes'] }));
    expect(map()!.getAttribute('data-pin'))
      .not.toBe(String(pinImage({ categories: ['cafes'] }, null, true)));
  });

  // ── where the Directions button stands ──
  //
  // On the picture, so the address gets the whole width back. The button
  // measures 104.7pt of the 318.7pt the address could otherwise have — a
  // third of the row. Beside it 332–415 of 671 addresses fit on one line;
  // without it 582–613, and the 6–16 that needed a third line stop being
  // clamped. Measured off a real render at 3x.
  it('puts the Directions button on the map, not in the address row', () => {
    show();
    const go = screen.getByTestId('detail-directions');
    expect(go.parentElement).toBe(map()!.parentElement);
    expect(screen.getByTestId('detail-address-toggle').contains(go)).toBe(false);
  });

  // The labelled pill was 104.7pt wide and laid that much of a 320pt map
  // under itself, over a picture whose whole job is street names. The
  // name survives for VoiceOver; what goes is the ink on the tiles.
  it('carries no word on the map, only the arrow and its name', () => {
    show();
    const go = screen.getByTestId('detail-directions');
    expect(go.textContent).toBe('');
    expect(go.getAttribute('aria-label')).toBe('Directions');
    expect(go.querySelector('[data-icon="navigate"]')).toBeTruthy();
  });

  it('holds the button clear of Google\u2019s attribution in the far corner', () => {
    show();
    const box = getComputedStyle(screen.getByTestId('detail-directions'));
    expect(box.position).toBe('absolute');
    // Bottom right, and that corner is a constraint rather than a taste:
    // Google's terms require their attribution stay visible, and the logo
    // sits bottom left — 60 x 29pt, on a map 150pt tall.
    expect(box.right).toBe('10px');
    expect(box.bottom).toBe('10px');
    expect(box.left).toBe('');
  });

  // The regression this must never have. A binary with no Google Maps SDK
  // — Expo Go on iOS, or a build made without the key — draws no map, and
  // the one action this card exists for cannot vanish with it.
  it('falls back into the address row when the binary cannot draw a map', () => {
    mapStub.canDraw = false;
    show();
    expect(map()).toBeNull();
    const go = screen.getByTestId('detail-directions');
    expect(getComputedStyle(go).position).not.toBe('absolute');
    fireEvent.click(go);
    expect(openURL).toHaveBeenCalled();
  });

  // And in that fallback the row finally has a gap. It never had one: the
  // address is `flex: 1` and the button `flexShrink: 0`, so with nothing
  // between them the words ran to the pill's edge — measured at 5.0pt on a
  // real render, and five was only where that line happened to break.
  it('keeps the fallback button off the address text', () => {
    mapStub.canDraw = false;
    show();
    expect(getComputedStyle(screen.getByTestId('detail-directions')).marginLeft).toBe('12px');
  });

  // It used to be a card of its own below the facts, which asked the
  // reader to bind "where" to two separate objects — the words in one box,
  // the picture in another. Inside the card it is the address's own
  // illustration, and the proof of that is what it sits between.
  // The third thing in the address's column, under the label and the
  // street. Full-bleed was tried — it is what the reference does — and it
  // broke that column: the picture reached left past every other thing in
  // the card and the grid stopped being a grid.
  it('starts where the words start, not at the card\u2019s edge', () => {
    show();
    expect(getComputedStyle(map()!.parentElement!).marginLeft).toBe('33px');
  });

  it('sits inside the info card, under the address and above the hours', () => {
    show();
    const all = [...document.querySelectorAll('*')];
    const at = (el: Element | null) => all.indexOf(el as Element);
    expect(at(screen.getByTestId('detail-address'))).toBeLessThan(at(map()));
    expect(at(map())).toBeLessThan(at(screen.getByText('Hours')));
  });

  // A live map inside a vertical scroll is a hole the page cannot be
  // scrolled through: the native view takes the drag and the thumb stops
  // working over a third of the screen.
  it('freezes it, so the page can still be scrolled over it', () => {
    show();
    expect(map()?.dataset.interactive).toBe('false');
  });

  // The only thing this view can usefully do. Routing, street view and
  // the rest are Maps' job, and the tap is the whole handoff.
  it('hands off to Maps when tapped', () => {
    show();
    fireEvent.click(map()!);
    expect(openURL).toHaveBeenCalledWith(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Cộng Cà Phê - Old Quarter')}&query_place_id=gp1`,
    );
  });

  it('draws none at all for a place with no coordinates', () => {
    show(place({ lat: null, lng: null }));
    expect(map()).toBeNull();
  });
});

describe('PlaceDetailScreen — info card', () => {
  // The glyph in the gutter is what lets the eye find the phone number
  // without reading the labels. Said in the tree as well as drawn, since
  // an icon nobody can name is decoration.
  it('names each fact with a glyph of its own', () => {
    show();
    const icons = [...document.querySelectorAll('[data-icon]')].map((n) => (n as HTMLElement).dataset.icon);
    expect(icons).toEqual(expect.arrayContaining([
      'location-outline', 'time-outline', 'call-outline', 'globe-outline',
    ]));
  });

  // The row is no longer the button; the button is. Tapping an address has
  // always opened Maps and nothing on the row said so — an address looks
  // like a fact, not a control — so the handoff has a named target now and
  // the row itself is text again. And the button opens a *route* (12 Oct
  // 2026): it said Directions and opened the pin, which is what the map's
  // own tap does. No origin in the link: Google reads that as the phone.
  it('shortens the address and opens directions to the exact place from here', () => {
    show();
    const addr = screen.getByTestId('detail-address');
    // Country and the city this app is already about are dropped.
    expect(addr.textContent).toBe('152 Trieu Viet Vuong, Hai Ba Trung');
    fireEvent.click(screen.getByTestId('detail-directions'));
    expect(openURL).toHaveBeenCalledWith(
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('Cộng Cà Phê - Old Quarter')}&destination_place_id=gp1&travelmode=driving`,
    );
    expect(openURL.mock.calls[0][0]).not.toContain('origin=');
  });

  // The fallback, with no map to ride: a 36pt square with the arrow on
  // the accent's tint, beside the address rather than at the row's end,
  // and no word — the name is VoiceOver's.
  it('falls back to a square with the arrow beside the address when there is no map', () => {
    mapStub.canDraw = false;
    show();
    const go = screen.getByTestId('detail-directions');
    expect(go.textContent).toBe('');
    expect(go.getAttribute('aria-label')).toBe('Directions');
    expect(go.querySelector('[data-icon="navigate"]')).toBeTruthy();
    // The id is on the slot (its margin is what the gap test reads); the
    // square is the slot's one child.
    const box = getComputedStyle(go.firstElementChild as Element);
    expect(box.width).toBe('36px');
    expect(box.height).toBe('36px');
    expect(box.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(box.borderTopWidth === '' || box.borderTopWidth === '0px').toBe(true);
    // Beside the value: the words give up the row's width for it.
    const words = screen.getByText('Address').parentElement!;
    expect(getComputedStyle(words).flexGrow).toBe('0');
    fireEvent.click(go);
    expect(openURL).toHaveBeenCalledWith(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('Cộng Cà Phê - Old Quarter')}&destination_place_id=gp1&travelmode=driving`);
  });

  it('names that button for VoiceOver', () => {
    show();
    const go = screen.getByTestId('detail-directions');
    expect([go.getAttribute('role'), go.getAttribute('aria-label')]).toEqual(['button', 'Directions']);
  });

  it('routes to the coordinate when the place has no Google id', () => {
    show(place({ google_place_id: null }));
    fireEvent.click(screen.getByTestId('detail-directions'));
    expect(openURL).toHaveBeenCalledWith(
      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('21.01,105.85')}&travelmode=driving`,
    );
  });

  it('leaves the address as plain text when the place cannot be put on a map', () => {
    show(place({ lat: null, lng: null }));
    expect(screen.getByTestId('detail-address')).toBeTruthy();
    expect(screen.queryByTestId('detail-directions')).toBeNull();
  });

  it('also drops the current city\'s own name from the address', () => {
    state.city = { name_vi: 'Hồ Chí Minh', name_en: 'Ho Chi Minh City', short_vi: 'HCM', short_en: 'Saigon' };
    show(place({ address: '12 Le Loi, District 1, Ho Chi Minh City, Vietnam' }));
    expect(screen.getByTestId('detail-address').textContent).toBe('12 Le Loi, District 1');
  });

  it('dials the number with its spaces taken out', () => {
    show();
    expect(screen.getByText('024 3923 2233')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Phone/ }));
    expect(openURL).toHaveBeenCalledWith('tel:02439232233');
  });

  it('shows the website bare and opens the full URL', () => {
    show();
    expect(screen.getByText('congcaphe.com')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Website/ }));
    expect(openURL).toHaveBeenCalledWith('https://www.congcaphe.com/');
  });

  it('opens a website stored without a scheme as https', () => {
    show(place({ website: 'congcaphe.com' }));
    expect(screen.getByText('congcaphe.com')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Website/ }));
    expect(openURL).toHaveBeenCalledWith('https://congcaphe.com');
  });

  // Named by their accessible name now rather than by their label, because
  // Address is the one row whose control is a button beside the words
  // rather than the words themselves.
  it.each([
    ['Directions', 'Could not open Maps'],
    ['Phone', 'Could not place the call'],
    ['Website', 'Could not open the website'],
  ])('says so when the %s row cannot be opened', async (row, words) => {
    openURL.mockImplementation(async () => { throw new Error('no handler'); });
    show();
    // The card's own row: the pill at the head of the page has a
    // Directions too, tested with the pill.
    fireEvent.click(within(screen.getByTestId('detail-info-card')).getByRole('button', { name: new RegExp(row) }));
    await settle();
    expect(alert).toHaveBeenCalledWith(words);
  });

  it('draws no card at all for a place with nothing to put in it', () => {
    show(place({ address: null, opening_hours: [], phone: null, website: null }));
    expect(screen.queryByText('Address')).toBeNull();
    expect(screen.queryByText('Hours')).toBeNull();
    expect(screen.queryByText('Phone')).toBeNull();
    expect(screen.queryByText('Website')).toBeNull();
  });

  it('still shows a lone website row', () => {
    show(place({ address: null, opening_hours: [], phone: null }));
    expect(screen.getByRole('button', { name: /Website/ })).toBeTruthy();
    expect(screen.queryByText('Phone')).toBeNull();
  });
});

describe('PlaceDetailScreen — opening hours (Wednesday 10:00, Hanoi)', () => {
  const hoursButton = () => screen.getByRole('button', { name: /^Hours/ });
  // Not the kinds: the cluster on the cover carries an `expanded` state too.
  const hoursState = () =>
    propsWhere((p) => !!p.accessibilityState && 'expanded' in (p.accessibilityState as object)
      && p.testID !== 'detail-kinds')
      .accessibilityState as unknown as Record<string, boolean>;

  it('says it is open and until when', () => {
    show();
    expect(screen.getByText('Open now · until 23:00')).toBeTruthy();
  });

  it('says a round-the-clock place is open 24 hours', () => {
    show(place({ opening_hours: week('Open 24 hours') }));
    expect(screen.getByText('Open now · 24 hours')).toBeTruthy();
  });

  it('says when a closed place opens later today', () => {
    show(place({ opening_hours: week('5:00 PM – 11:00 PM') }));
    expect(screen.getByText('Closed · opens 17:00')).toBeTruthy();
  });

  // The closed line used to be `textTertiary` — the colour of the label
  // above it — so the one fact a reader opens this screen at ten at night
  // to find read as furniture, and measured 3.41:1 on the dark card, under
  // the 4.5 small text needs. It takes the sash's own brick now: the red a
  // reader already met on the diagonal across the closed card they tapped.
  //
  // Not the accent, which is this app's voice for "this is the thing" and
  // is on every link in this very card. The assertion is that the two are
  // different, because a near-miss of the accent would be worse than the
  // grey was.
  it('gives the closed line its own red, and not the accent', () => {
    show(place({ opening_hours: week('5:00 PM – 11:00 PM') }));
    const shut = getComputedStyle(screen.getByText('Closed · opens 17:00'));
    const rgb = (hex: string) => {
      const n = parseInt(String(hex).slice(1), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    expect(shut.color).toBe(rgb(colors.shutInk as string));
    expect(shut.color).not.toBe(rgb(colors.accent as string));
    expect(shut.color).not.toBe(rgb(colors.textTertiary as string));
  });

  it('leaves an open place its green', () => {
    show();
    const open = getComputedStyle(screen.getByText(/^Open now/));
    expect(open.color).not.toBe(getComputedStyle(screen.getByText('Hours')).color);
  });

  it('says closed today when it does not open again today', () => {
    show(place({ opening_hours: week('Closed') }));
    expect(screen.getByText('Closed today')).toBeTruthy();
  });

  // Shut, and — since `openState` looks a day ahead — told when it opens:
  // tomorrow's seven o'clock is the hour that matters at half past eleven.
  it('reads the place\'s clock, not the device\'s: 23:30 in Hanoi is closed, until 07:00', () => {
    vi.setSystemTime(new Date('2026-09-09T16:30:00Z'));
    show();
    expect(screen.getByText('Closed · opens 07:00')).toBeTruthy();
    expect(screen.queryByText('Closed today')).toBeNull();
  });

  // And the city's clock, not Vietnam's. The instant that found the bug:
  // 06:56Z is 16:56 in Melbourne, where a café open 3 PM to 10 PM has
  // five hours left — and 13:56 in Hanoi, where the app used to read it
  // and say "opens 15:00".
  it('reads a Melbourne place on Melbourne’s clock', () => {
    vi.setSystemTime(new Date('2026-09-22T06:56:00Z'));
    state.city = { id: 'melbourne', tz: 'Australia/Melbourne' };
    show(place({ city_id: 'melbourne', opening_hours: ['Monday: Closed', ...week('3:00 – 10:00 PM').slice(1)] }));
    expect(screen.getByText('Open now · until 22:00')).toBeTruthy();
  });

  it('keeps the Hours row but no open-now line for hours it cannot read', () => {
    show(place({ opening_hours: week('by appointment') }));
    expect(screen.getByText('Hours')).toBeTruthy();
    expect(screen.queryByText(/Open now|Closed/)).toBeNull();
  });

  it('folds the weekly table behind the row and unfolds it on tap', () => {
    show(place({ opening_hours: [...week('7:00 AM – 11:00 PM').slice(0, 6), 'Sunday: Closed'] }));
    expect(hoursState()).toEqual({ expanded: false });
    expect(document.querySelector('[data-icon="chevron-down"]')).toBeTruthy();
    expect(screen.queryByText('Mon–Sat')).toBeNull();
    fireEvent.click(hoursButton());
    expect(hoursState()).toEqual({ expanded: true });
    expect(document.querySelector('[data-icon="chevron-up"]')).toBeTruthy();
    expect(screen.getByText('Mon–Sat')).toBeTruthy();
    expect(screen.getByText('Sun')).toBeTruthy();
    expect(screen.getByText('Closed')).toBeTruthy();
    fireEvent.click(hoursButton());
    expect(screen.queryByText('Mon–Sat')).toBeNull();
  });
});

// ── the pill again, under the name ──
//
// Once the page's pill has scrolled under the bar, the same three are
// under the place's name in the bar (owner, 29 Nov 2026) — where a dock
// in the tab bar's slot stood for a morning. A second pill, coming in as
// the first meets the bar's foot; its Check in is the page's own, lent.
// What is pinned here: when it is there, that it moves with the finger,
// and whose presses its parts are.
describe('PlaceDetailScreen — the pill under the name', () => {
  const page = () => propsWhere((p) => typeof p.onScroll === 'function' && p.scrollEventThrottle === 16 && p.horizontal !== true);
  const scrollTo = (y: number) => act(() => {
    (page().onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y } } });
  });
  /** The head in the body and the pill in the head, as a phone reports them. */
  const lay = (headY: number, pillY: number) => act(() => {
    (propsWhere((p) => p.testID === 'detail-head').onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: headY, height: 60 } } });
    (propsWhere((p) => typeof p.onLayout === 'function' && p.testID === undefined && 'style' in p && p.children !== undefined
      && (p.children as { type?: { name?: string } }).type?.name === 'PlaceActions').onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: pillY, height: 52 } } });
  });
  const stuckParts = () => [...screen.getByTestId('detail-stuck-actions').querySelectorAll('[role="button"]')];

  // 400 of photograph, the head 4 into the body: the pill's top meets
  // the bar's foot (50, under a clock of 0 here) at 354. The bar's own
  // comes in over the 12 before that.
  it('is under the name from 12 before the page’s pill meets the bar’s foot, and not before', () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    scrollTo(2000);
    // Unmeasured, the pill is nowhere: no second one on a guess.
    expect(screen.queryByTestId('detail-stuck')).toBeNull();
    scrollTo(0);
    lay(4, 0);
    scrollTo(341);
    expect(screen.queryByTestId('detail-stuck')).toBeNull();
    scrollTo(342);
    const stuck = screen.getByTestId('detail-stuck');
    // In the bar, under its row: on the bar's ground, inside its hairline.
    const bar = screen.getByTestId('detail-bar');
    expect(bar.contains(stuck)).toBe(true);
    expect(bar.lastElementChild).toBe(stuck);
    expect(stuckParts().map((b) => b.textContent)).toEqual(['Check in', 'Directions', 'Save']);
    scrollTo(341);
    expect(screen.queryByTestId('detail-stuck')).toBeNull();
  });

  it('counts the price’s row over the pill, and a pill measured after the page has moved', () => {
    state.checkin = true;
    show();
    scrollTo(380);
    // Measured late, 36 down the head: 400 + 4 + 36 - 50 = 390, less 12.
    lay(4, 36);
    expect(screen.getByTestId('detail-stuck')).toBeTruthy();
    scrollTo(377);
    expect(screen.queryByTestId('detail-stuck')).toBeNull();
  });

  // In step with the finger, not on a timer: opacity and 8 of drop, both
  // read off the page's own offset over those 12 points.
  it('comes in with the scroll: from nothing and 8 above its seat, over the 12 points', () => {
    show();
    lay(4, 0);
    scrollTo(348);
    const style = StyleSheet.flatten(propsWhere((p) => p.testID === 'detail-stuck').style as StyleProp<ViewStyle>) as unknown as {
      opacity: { __getValue: () => number }; transform: { translateY: { __getValue: () => number } }[];
    };
    expect(style.opacity.__getValue()).toBeCloseTo(0.5);
    expect(style.transform[0].translateY.__getValue()).toBeCloseTo(-4);
    scrollTo(354);
    expect(style.opacity.__getValue()).toBe(1);
    expect(style.transform[0].translateY.__getValue()).toBe(0);
    scrollTo(900);
    expect(style.opacity.__getValue()).toBe(1);
  });

  // The secondary control's 44 in the bar, where the page's is 52.
  it('is the page’s pill a size down, with ids of its own', () => {
    state.checkin = true;
    state.uid = 'u1';
    show();
    lay(4, 0);
    scrollTo(400);
    expect(stuckParts().map((b) => b.getAttribute('data-testid')))
      .toEqual(['detail-stuck-checkin', 'detail-stuck-directions', 'detail-stuck-save']);
    for (const part of stuckParts()) expect(getComputedStyle(part.firstElementChild!).height).toBe('44px');
    const pill = screen.getByTestId('detail-stuck-actions');
    const rule = [...pill.children].find((c) => c.getAttribute('role') !== 'button')!;
    expect(getComputedStyle(rule).height).toBe('18px');
    expect(getComputedStyle(screen.getByTestId('detail-stuck')).paddingLeft).toBe(`${space.page}px`);
    // The page's own is still the page's.
    expect(screen.getByTestId('detail-actions')).toBeTruthy();
  });

  it('checks in from the bar as the page’s button does, routes and saves', async () => {
    state.checkin = true;
    state.uid = 'u1';
    const p = place();
    show(p);
    lay(4, 0);
    scrollTo(400);
    fireEvent.click(screen.getByTestId('detail-stuck-checkin'));
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledWith({ ownerId: 'u1', placeSlug: 'cong-caphe', cityId: 'hanoi' }));
    expect(spies.save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('detail-stuck-directions'));
    expect(String(openURL.mock.calls[0][0])).toContain('/maps/dir/');
    fireEvent.click(screen.getByTestId('detail-stuck-save'));
    expect(spies.save).toHaveBeenCalledWith(p);
  });

  // A switch thrown while the page is open takes the button and its loan
  // together: a "Check in" in the bar would press a button that is gone.
  it('gives the press back when the page’s button leaves', () => {
    state.checkin = true;
    state.uid = 'u1';
    const p = place();
    const n = nav();
    state.catalog = { loading: false, data: [p] };
    const { rerender } = render(<PlaceDetailScreen navigation={n} route={route(p.slug)} />);
    lay(4, 0);
    scrollTo(400);
    expect(stuckParts()).toHaveLength(3);
    state.checkin = false;
    rerender(<PlaceDetailScreen navigation={n} route={route(p.slug)} />);
    expect(stuckParts().map((b) => b.getAttribute('data-testid'))).toEqual(['detail-stuck-directions', 'detail-stuck-save']);
  });

  it('says a visit made today in the bar, in green, and opens the page’s options from it', async () => {
    state.checkin = true;
    state.uid = 'u1';
    state.checkins = [{ id: 'k1', place_slug: 'cong-caphe', city_id: 'hanoi', at: new Date(WED_10AM).toISOString() }];
    show();
    lay(4, 0);
    scrollTo(400);
    const worn = screen.getByTestId('detail-stuck-checked-in');
    expect(worn.textContent).toBe('Visited');
    expect(worn.getAttribute('aria-label')).toBe('Visited — options');
    expect(worn.querySelector('[data-icon="checkmark-circle"]')!.getAttribute('data-color')).toBe(String(colors.okInk));
    expect(getComputedStyle(within(worn).getByText('Visited')).color).toBe(rgb(String(colors.okInk)));
    fireEvent.click(worn);
    expect(await screen.findByTestId('checkin-head')).toBeTruthy();
    expect(spies.addCheckin).not.toHaveBeenCalled();
  });

  // The loan is of the press as it is when it is made, and is told
  // again when a visit lands: a bar holding the first render's press
  // would send a reader who has since signed in back to the door, and
  // one never told would go on saying "Check in" over a visit.
  it('follows the page’s button as the reader signs in and as a visit lands', async () => {
    state.checkin = true;
    const p = place();
    const n = nav();
    state.catalog = { loading: false, data: [p] };
    const again = () => rerender(<PlaceDetailScreen navigation={n} route={route(p.slug)} />);
    const { rerender } = render(<PlaceDetailScreen navigation={n} route={route(p.slug)} />);
    lay(4, 0);
    scrollTo(400);
    state.uid = 'u1';
    again();
    spies.askToSignIn.mockClear();
    fireEvent.click(screen.getByTestId('detail-stuck-checkin'));
    await waitFor(() => expect(spies.addCheckin).toHaveBeenCalledTimes(1));
    expect(spies.askToSignIn).not.toHaveBeenCalled();
    state.checkins = [{ id: 'k1', place_slug: 'cong-caphe', city_id: 'hanoi', at: new Date(WED_10AM.getTime() - 5 * 60000).toISOString() }];
    again();
    await waitFor(() => expect(screen.getByTestId('detail-stuck-checked-in')).toBeTruthy());
  });

  it('says a saved place is saved in the bar too', () => {
    state.saved = ['cong-caphe'];
    show();
    lay(4, 0);
    scrollTo(400);
    const saved = screen.getByTestId('detail-stuck-saved');
    expect(saved.textContent).toBe('Saved');
    expect(saved.querySelector('[data-icon="bookmark"]')!.getAttribute('data-color')).toBe(String(colors.accent));
  });

  // The tab bar is left where it is: the page no longer reads its scroll
  // to it, as it did for the dock.
  it('leaves the tab bar alone', () => {
    show();
    scrollTo(400);
    expect(spies.duck).not.toHaveBeenCalled();
  });
});

// ── the list it was opened from ──
//
// A place opened from a collection carries the collection: its name and
// its places as the reader had them (`nav`'s `trail`). Over the place's
// photographs, when they have the whole screen, those places are a strip
// of chips — a picture and a name each, the owner having asked that a
// reader "know something of the places they are about to go to" (29 Nov
// 2026). Only there: it was under the page's actions for an hour, then
// at the page's foot for another.
describe('PlaceDetailScreen — the list it was opened from', () => {
  const trail = {
    title: 'Saigon Pizza Night',
    places: [
      { slug: 'pazzi', name: 'Pazzi Pizza', cover: 'pazzi.jpg', emoji: null },
      { slug: 'cong-caphe', name: 'Cộng Cà Phê', cover: 'cong.jpg', emoji: null },
      { slug: 'xoa', name: 'Xoà Pizza & Social', cover: null, emoji: '🍕' },
      { slug: 'bare', name: 'Bare', cover: null, emoji: null },
    ],
  };
  const shots = [photo('a.jpg', { is_cover: true }), photo('b.jpg', { sort_order: 1 })];
  type From = { slug?: string; over?: Partial<typeof trail>; p?: Place; also?: Place[] };
  /** The screen on `slug`, and a way to put it on another as the route's
   *  own `setParams` would: the same screen, re-rendered. */
  const from = ({ slug = 'cong-caphe', over = {}, p = place({ slug, place_photos: shots }), also = [] }: From = {}) => {
    const n = nav();
    state.catalog = { loading: false, data: [p, ...also] };
    const at = (to: string) => ({ params: { slug: to, trail: { ...trail, ...over } } }) as unknown as RootRoute<'PlaceDetail'>;
    const { rerender } = render(<PlaceDetailScreen navigation={n} route={at(slug)} />);
    const spies_ = n as unknown as Record<'replace' | 'navigate' | 'setParams', ReturnType<typeof vi.fn>>;
    return { ...spies_, onto: (to: string) => rerender(<PlaceDetailScreen navigation={n} route={at(to)} />) };
  };
  const zoom = () => fireEvent.click(screen.getByTestId('detail-zoom'));
  const chips = () => [...screen.getByTestId('detail-trail-strip').querySelectorAll<HTMLElement>('[role="button"]')];

  it('is nowhere on the page: the strip is the photographs’ own', () => {
    from();
    expect(screen.queryByTestId('detail-trail')).toBeNull();
    // The page's own way along the list is in the bar (`PlaceNext`), not
    // a row on the page.
    expect(screen.getByTestId('detail-place-cong-caphe').contains(screen.getByTestId('detail-next'))).toBe(false);
    expect(screen.getByTestId('detail-info-card').nextElementSibling).toBeNull();
  });

  it('lists the list’s places at the foot of the photographs, by name and picture, and nothing over them', () => {
    from();
    zoom();
    const strip = screen.getByTestId('detail-trail');
    expect(screen.getByTestId('photo-viewer-foot').contains(strip)).toBe(true);
    // No line over the chips since 5 Dec 2026: not the list's name, its
    // mark, or "2 / 4". The light chip says where.
    expect(strip.textContent).not.toContain('Saigon Pizza Night');
    expect(strip.textContent).not.toMatch(/\d ?\/ ?\d/);
    expect(strip.querySelector('[data-icon="copy-outline"]')).toBeNull();
    expect(strip.children).toHaveLength(1);
    expect(propsWhere((p) => p.testID === 'detail-trail-cong-caphe').accessibilityState).toEqual({ selected: true });
    expect(chips().map((c) => c.textContent)).toEqual(['Pazzi Pizza', 'Cộng Cà Phê', '🍕Xoà Pizza & Social', '📍Bare']);
    expect(chips().map((c) => c.getAttribute('aria-label'))).toEqual(['Pazzi Pizza', 'Cộng Cà Phê', 'Xoà Pizza & Social', 'Bare']);
    // A cover where there is one; the place's emoji, or a pin, where not.
    expect(chips()[0].querySelector('img')!.getAttribute('src')).toBe('pazzi.jpg');
    expect(chips()[2].querySelector('img')).toBeNull();
  });

  // Whose photographs: the reader may be four places from where they began.
  it('names the place over its photographs', () => {
    from();
    zoom();
    expect(screen.getByTestId('photo-viewer-title').textContent).toBe('Cộng Cà Phê');
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/2');
  });

  // The secondary control's 44, round-ended, glass over the photograph;
  // the one in hand in the photograph's ink, and not a press.
  it('draws the place in hand as the light chip, which does not press', () => {
    const n = from();
    zoom();
    const [other, here] = chips();
    const face = (c: Element) => getComputedStyle(c.firstElementChild!);
    expect([face(other).height, face(other).borderTopLeftRadius]).toEqual(['44px', '999px']);
    expect(face(here).backgroundColor).toBe(rgb(onPhoto.text));
    expect(face(other).backgroundColor).toBe('rgba(255, 255, 255, 0.16)');
    expect(getComputedStyle(within(other).getByText('Pazzi Pizza')).color).toBe(rgb(onPhoto.text));
    expect(getComputedStyle(within(here).getByText('Cộng Cà Phê')).color).toBe('rgb(20, 20, 18)');
    expect(propsWhere((p) => p.testID === 'detail-trail-cong-caphe').accessibilityState).toEqual({ selected: true });
    expect(propsWhere((p) => p.testID === 'detail-trail-pazzi').accessibilityState).toEqual({ selected: false });
    fireEvent.click(here);
    expect(n.replace).not.toHaveBeenCalled();
  });

  // On the screen it already is: the place's slug is set on the route,
  // nothing is pushed or replaced, and so the photographs never come
  // down. The first cut replaced the screen, and the old place's page
  // showed for half a second between two places (owner's recording).
  it('goes to a chip’s place on the same screen, and neither pushes nor replaces', () => {
    const n = from();
    zoom();
    fireEvent.click(screen.getByTestId('detail-trail-xoa'));
    expect(n.setParams).toHaveBeenCalledWith({ slug: 'xoa' });
    expect(n.replace).not.toHaveBeenCalled();
    expect(n.navigate).not.toHaveBeenCalled();
    // Still up, over the place it was opened on, until the route says.
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
  });

  const xoa = () => place({
    slug: 'xoa', name_en: 'Xoà Pizza & Social', name_vi: 'Xoà Pizza & Social',
    place_photos: [photo('x1.jpg', { is_cover: true }), photo('x2.jpg', { sort_order: 1 }), photo('x3.jpg', { sort_order: 2 })],
  });

  // The other end of it: the route has the new slug, and the same
  // photographs' view is that place's, from its first.
  it('shows the new place’s photographs from its first, without the view having come down', () => {
    const n = from({ also: [xoa()] });
    // Opened on this place's second photograph.
    swipeTo(1);
    zoom();
    const pagerAt = () => (propsWhere((p) => p.testID === 'photo-viewer-pager').contentOffset as unknown as { x: number }).x;
    expect([screen.getByTestId('photo-viewer-count').textContent, pagerAt()]).toEqual(['2/2', WIDTH]);
    const modal = () => propsWhere((p) => 'onRequestClose' in p && 'visible' in p);
    const before = modal();
    fireEvent.click(screen.getByTestId('detail-trail-xoa'));
    n.onto('xoa');
    expect(modal().visible).toBe(true);
    expect(before.visible).toBe(true);
    expect(screen.getByTestId('photo-viewer-title').textContent).toBe('Xoà Pizza & Social');
    // Its first, in the count and under the finger: the pager begins
    // again rather than standing where the last place's was left.
    expect([screen.getByTestId('photo-viewer-count').textContent, pagerAt()]).toEqual(['1/3', 0]);
    expect(screen.getByTestId('photo-viewer-page-x1.jpg')).toBeTruthy();
    expect(screen.queryByTestId('photo-viewer-page-a.jpg')).toBeNull();
    // The strip has moved on with it.
    expect(propsWhere((p) => p.testID === 'detail-trail-xoa').accessibilityState).toEqual({ selected: true });
  });

  // Closing lands on the place being looked at — not the one the reader
  // began from — with its page at the top and nothing of the last
  // place's left on it.
  it('closes onto the page of the place it has come to, from its top', () => {
    const n = from({ also: [xoa()] });
    const pageOf = (slug: string) => screen.getByTestId(`detail-place-${slug}`);
    // jsdom has no `scroll`; the scroll view calls the node's when it has one.
    const scrolled = vi.fn();
    (pageOf('cong-caphe') as unknown as { scroll: typeof scrolled }).scroll = scrolled;
    const body = screen.getByTestId('detail-head').parentElement;
    zoom();
    fireEvent.click(screen.getByTestId('detail-trail-xoa'));
    scrolled.mockClear();
    n.onto('xoa');
    expect(scrolled).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(pageOf('xoa')).toBeTruthy();
    expect(screen.getByTestId('detail-name').textContent).toBe('Xoà Pizza & Social');
    // A new body, not the last place's with new words in it.
    expect(screen.getByTestId('detail-head').parentElement).not.toBe(body);
  });

  // Nothing to show over nothing: the page, and its touches its own.
  it('is its page, not an empty screen, when the place come to has no photograph', () => {
    const n = from({ also: [place({ slug: 'bare', name_en: 'Bare', place_photos: [] })] });
    zoom();
    fireEvent.click(screen.getByTestId('detail-trail-bare'));
    n.onto('bare');
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(propsWhere((p) => 'onRequestClose' in p && 'visible' in p).visible).toBe(false);
    expect(screen.getByTestId('detail-no-photo')).toBeTruthy();
  });

  /** Lay the strip's chips out as a phone would, 150 apart from 18. */
  const layChips = () => act(() => {
    trail.places.forEach((stop, i) => {
      (propsWhere((p) => p.testID === `detail-trail-${stop.slug}` && 'onLayout' in p).onLayout as unknown as (e: unknown) => void)(
        { nativeEvent: { layout: { x: 18 + i * 150, width: 142 } } },
      );
    });
  });
  const stripScroll = () => {
    const scrollTo = vi.fn();
    (screen.getByTestId('detail-trail-strip') as unknown as { scrollTo: typeof scrollTo }).scrollTo = scrollTo;
    return scrollTo;
  };

  // The strip opens on the place in hand, a piece of the one before it
  // showing: 40 of it, inside the page's margin. Once, and not animated:
  // the view has only just come.
  it('opens the strip on the place in hand, with the one before it showing', () => {
    from();
    zoom();
    const scrollTo = stripScroll();
    layChips();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ x: 168 - space.page - 40, animated: false });
    // A second layout — a name gone bold — does not throw it back.
    layChips();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('opens at its start for the list’s first place, which has nothing before it', () => {
    from({ slug: 'pazzi' });
    zoom();
    const scrollTo = stripScroll();
    layChips();
    expect(scrollTo).toHaveBeenCalledWith({ x: 0, animated: false });
  });

  // ── moving along ──
  //
  // The owner's second recording (29 Nov 2026): no page between two
  // places any more, but a black screen for a beat, and the strip torn
  // down and drawn again from its start before it jumped. So the view
  // and its strip stay; the photographs come in over a fifth of a second
  // and the strip slides to the new place's chip.
  it('slides the strip along to the new place, the same strip and not a new one', () => {
    const n = from({ also: [xoa()] });
    zoom();
    const strip = screen.getByTestId('detail-trail-strip');
    const foot = screen.getByTestId('photo-viewer-foot');
    const scrollTo = stripScroll();
    layChips();
    scrollTo.mockClear();
    fireEvent.click(screen.getByTestId('detail-trail-xoa'));
    n.onto('xoa');
    expect(screen.getByTestId('detail-trail-strip')).toBe(strip);
    expect(screen.getByTestId('photo-viewer-foot')).toBe(foot);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ x: 318 - space.page - 40, animated: true });
  });

  it('brings the new place’s photographs in from nothing, and leaves the bar where it is', () => {
    const timing = vi.spyOn(Animated, 'timing');
    const n = from({ also: [xoa()] });
    zoom();
    // Opening is the modal's own fade: nothing of this one's.
    expect(timing.mock.calls.filter(([, c]) => (c as { duration?: number }).duration === 220)).toHaveLength(0);
    const bar = screen.getByTestId('photo-viewer-close');
    const opacity = () => (StyleSheet.flatten(propsWhere((p) => p.testID === 'photo-viewer-set').style as StyleProp<ViewStyle>) as unknown as
      { opacity: { __getValue: () => number } }).opacity;
    expect(opacity().__getValue()).toBe(1);
    const set = vi.spyOn(opacity() as unknown as { setValue: (v: number) => void }, 'setValue');
    fireEvent.click(screen.getByTestId('detail-trail-xoa'));
    n.onto('xoa');
    expect(set).toHaveBeenCalledWith(0);
    expect(timing).toHaveBeenCalledWith(opacity(), expect.objectContaining({ toValue: 1, duration: 220, useNativeDriver: true }));
    expect(screen.getByTestId('photo-viewer-close')).toBe(bar);
    timing.mockRestore();
  });

  // The credit is owed while the picture shows: on the picture's own
  // foot, 6 over the strip's place — and there still when a tap puts
  // the strip away, since the picture's frame does not move.
  it('stands the photographer’s credit at the picture’s foot, over the strip’s place, strip or no strip', () => {
    state.credit = true;
    from({ p: place({ place_photos: [photo('a.jpg', { is_cover: true, attribution_name: 'Linh' })] }) });
    zoom();
    act(() => {
      (propsWhere((p) => p.testID === 'photo-viewer-foot').onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height: 92 } } });
    });
    const credit = () => getComputedStyle(screen.getByTestId('photo-viewer-credit')).bottom;
    // 92 of strip, the frame's 12 over it, and 6.
    expect(credit()).toBe('110px');
    fireEvent.click(screen.getByTestId('photo-viewer-page-a.jpg'));
    expect(screen.queryByTestId('photo-viewer-foot')).toBeNull();
    expect(credit()).toBe('110px');
  });

  // ── the picture in a frame ──
  //
  // Between the bar and the strip, not under them (owner, 29 Nov 2026):
  // a tall photograph ran up under the place's name and the clock.
  const frameOf = (uri: string) => {
    const at = StyleSheet.flatten(propsWhere((p) => (p.source as { uri?: string } | undefined)?.uri === uri && p.contentFit === 'contain').style as StyleProp<ViewStyle>) ?? {};
    return [at.position, at.top, at.bottom, at.left, at.right];
  };
  const measure = (id: string, height: number) => act(() => {
    (propsWhere((p) => p.testID === id).onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height } } });
  });

  it('draws the photograph between the bar and the strip, as each is measured', () => {
    from();
    zoom();
    // Before either is measured: the bar's parts added up (8 + 38 under
    // a clock of 0 here), and no foot yet. 12 clear of each, always: at
    // none the picture's edge stood against the count's line and the
    // list's name (owner's screenshot).
    expect(frameOf('a.jpg')).toEqual(['absolute', 46 + 12, 12, 0, 0]);
    measure('photo-viewer-bar', 111);
    measure('photo-viewer-foot', 126);
    expect(frameOf('a.jpg')).toEqual(['absolute', 123, 138, 0, 0]);
    expect(frameOf('b.jpg')).toEqual(['absolute', 123, 138, 0, 0]);
  });

  // The owner did not want the picture changing size under a finger.
  it('keeps the frame where it is when a tap puts the bar and the strip away', () => {
    from();
    zoom();
    measure('photo-viewer-bar', 111);
    measure('photo-viewer-foot', 126);
    fireEvent.click(screen.getByTestId('photo-viewer-page-a.jpg'));
    expect(screen.queryByTestId('photo-viewer-bar')).toBeNull();
    expect(frameOf('a.jpg')).toEqual(['absolute', 123, 138, 0, 0]);
  });

  // No strip, opened from anywhere else: the bar's room at the top, and
  // the screen's own safe foot.
  it('leaves only the bar’s room for a place with no list', () => {
    show(place({ place_photos: shots }));
    zoom();
    measure('photo-viewer-bar', 111);
    expect(frameOf('a.jpg')).toEqual(['absolute', 123, 12, 0, 0]);
  });

  // "1/1" for a beat, then "1/6": one photograph, said of a place with
  // six. The count waits for the set; the line it stands on does not go.
  it('does not count the photographs until the rest have arrived', () => {
    state.photos = { loading: true, data: {} };
    const n = from();
    zoom();
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe(' ');
    expect(screen.getByTestId('photo-viewer-title').textContent).toBe('Cộng Cà Phê');
    state.photos = { loading: false, data: { 'cong-caphe': [...shots, photo('c.jpg', { sort_order: 2 })] } };
    n.onto('cong-caphe');
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/3');
  });

  // Asked again with the set already in hand — the catalog reloads after
  // the gallery changes a photograph — the count stays on screen.
  it('keeps counting a set it already has while it is asked for again', () => {
    state.photos = { loading: true, data: { 'cong-caphe': [...shots, photo('c.jpg', { sort_order: 2 })] } };
    from();
    zoom();
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/3');
  });

  // A set that could not be asked for is the cover alone, and says so.
  it('counts what it has when the rest could not be had', () => {
    state.photos = { loading: false, data: {} };
    from();
    zoom();
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/2');
  });

  it('keeps the strip on the list’s last place', () => {
    from({ slug: 'bare' });
    zoom();
    expect(propsWhere((p) => p.testID === 'detail-trail-bare').accessibilityState).toEqual({ selected: true });
    expect(chips()).toHaveLength(4);
  });

  // ── walking the list from the bar (owner, 5 Dec 2026) ──
  //
  // A recording that morning: four places of a list read in 17.8s, each
  // by going back to the grid and finding the next tile, with the strip
  // behind the zoom unused. The bar's right corner goes one along.
  const next = () => screen.getByTestId('detail-next');

  it('offers the list’s next place from the bar’s right corner, the way back’s twin, and says which', () => {
    from();
    const bar = screen.getByTestId('detail-bar');
    expect(within(bar).getAllByRole('button')).toEqual([screen.getByTestId('detail-back'), next()]);
    expect(next().getAttribute('aria-label')).toBe('Next place: Xoà Pizza & Social');
    expect(next().querySelector('[data-icon="chevron-forward"]')!.getAttribute('data-color')).toBe(onPhoto.text);
    const disc = getComputedStyle(screen.getByTestId('detail-next-glass'));
    expect([disc.width, disc.height, disc.borderTopLeftRadius]).toEqual(['36px', '36px', '18px']);
    expect(disc.backgroundColor).toBe(getComputedStyle(screen.getByTestId('detail-back-glass')).backgroundColor);
  });

  it('goes to it on this screen, with the photographs shut', () => {
    const n = from({ also: [xoa()] });
    fireEvent.click(next());
    expect(n.setParams).toHaveBeenCalledWith({ slug: 'xoa' });
    expect(n.navigate).not.toHaveBeenCalled();
    expect(n.replace).not.toHaveBeenCalled();
    n.onto('xoa');
    // Unlike a chip over the photographs, which keeps them up.
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(next().getAttribute('aria-label')).toBe('Next place: Bare');
  });

  it('has none on the list’s last place, nor for a place from no list', () => {
    from({ slug: 'bare' });
    expect(screen.queryByTestId('detail-next')).toBeNull();
    cleanup();
    show(place({ place_photos: shots }));
    expect(screen.queryByTestId('detail-next')).toBeNull();
  });

  // The zoom went with the photograph; this stays, in the page's ink,
  // for the reader at the foot of a place's page.
  it('keeps it once the photograph has gone under the bar', () => {
    from();
    const page = propsWhere((p) => typeof p.onScroll === 'function' && p.scrollEventThrottle === 16 && p.horizontal !== true);
    act(() => { (page.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y: 350 } } }); });
    expect(next().querySelector('[data-icon="chevron-forward"]')!.getAttribute('data-color')).toBe(String(colors.text));
  });

  // "Back, or to the place before" (owner): the places this reader came
  // through, one press each, and then the list.
  it('takes the way back through the places walked, then out to the list', () => {
    const n = from({ also: [xoa(), place({ slug: 'bare', place_photos: shots })] }) as ReturnType<typeof from> & { goBack: ReturnType<typeof vi.fn> };
    const back = () => fireEvent.click(screen.getByTestId('detail-back'));
    fireEvent.click(next());
    n.onto('xoa');
    fireEvent.click(next());
    n.onto('bare');
    n.setParams.mockClear();
    back();
    expect(n.setParams).toHaveBeenLastCalledWith({ slug: 'xoa' });
    expect(n.goBack).not.toHaveBeenCalled();
    n.onto('xoa');
    back();
    expect(n.setParams).toHaveBeenLastCalledWith({ slug: 'cong-caphe' });
    expect(n.goBack).not.toHaveBeenCalled();
    n.onto('cong-caphe');
    back();
    expect(n.goBack).toHaveBeenCalledTimes(1);
    expect(n.setParams).toHaveBeenCalledTimes(2);
  });

  it('goes straight back to the list from a place opened from it, wherever in the list that is', () => {
    const n = from({ slug: 'bare' }) as ReturnType<typeof from> & { goBack: ReturnType<typeof vi.fn> };
    fireEvent.click(screen.getByTestId('detail-back'));
    expect(n.goBack).toHaveBeenCalledTimes(1);
    expect(n.setParams).not.toHaveBeenCalled();
  });

  // A jump over the photographs is a place come through too: back goes
  // to where the reader was, not to the trail's place before.
  it('goes back to the place a chip was pressed from', () => {
    const n = from({ slug: 'pazzi', also: [place({ slug: 'bare', place_photos: shots })] }) as ReturnType<typeof from> & { goBack: ReturnType<typeof vi.fn> };
    zoom();
    fireEvent.click(screen.getByTestId('detail-trail-bare'));
    n.onto('bare');
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    fireEvent.click(screen.getByTestId('detail-back'));
    expect(n.setParams).toHaveBeenLastCalledWith({ slug: 'pazzi' });
    expect(n.goBack).not.toHaveBeenCalled();
  });

  // Explore, a search, a link, a check-in: no list, no strip.
  it('draws none over the photographs of a place opened from anywhere else, a list of one, or a list it is not in', () => {
    show(place({ place_photos: shots }));
    zoom();
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
    expect(screen.queryByTestId('photo-viewer-foot')).toBeNull();
    cleanup();
    from({ over: { places: [trail.places[1]] } });
    zoom();
    expect(screen.queryByTestId('photo-viewer-foot')).toBeNull();
    cleanup();
    from({ over: { places: [trail.places[0], trail.places[2]] } });
    zoom();
    expect(screen.queryByTestId('photo-viewer-foot')).toBeNull();
  });
});

// ── no Check in over the photographs ──
//
// There was one for an afternoon, opposite the × (owner, 29 Nov 2026):
// looking through photographs is before going, Check in is at the place,
// from the page. The bar is the ×, the name and the count.
describe('PlaceDetailScreen — the photographs’ bar', () => {
  it('holds the × and the place’s name, and no Check in, switch or no switch', () => {
    state.checkin = true;
    state.uid = 'u1';
    show(place({ place_photos: [photo('a.jpg', { is_cover: true })] }));
    fireEvent.click(screen.getByTestId('detail-zoom'));
    const bar = screen.getByTestId('photo-viewer-bar');
    expect(within(bar).getAllByRole('button')).toEqual([screen.getByTestId('photo-viewer-close')]);
    expect(screen.queryByTestId('viewer-checkin')).toBeNull();
    expect(bar.textContent).not.toContain('Check in');
    expect(screen.getByTestId('photo-viewer-title').textContent).toBe('Cộng Cà Phê');
    // The page's own is where it was.
    expect(screen.getByTestId('detail-checkin')).toBeTruthy();
  });
});

// The clock is over the photograph until the photograph has gone under
// the bar, so it is light until then whatever the scheme, and the
// scheme's after (the tests run in light: dark ink). From 12 Nov to 29
// Nov 2026 it sat on the bar's paper and the screen left it alone.
describe('PlaceDetailScreen — status bar', () => {
  it('holds the clock light over the photograph, and hands it to the scheme under the bar', () => {
    show();
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('light', true);
    const page = propsWhere((p) => typeof p.onScroll === 'function' && p.scrollEventThrottle === 16 && p.horizontal !== true);
    act(() => { (page.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y: 400 } } }); });
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('dark', true);
    act(() => { (page.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { y: 0 } } }); });
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('light', true);
  });
});

// The one control this screen offers the person who put the place here.
// Its rules live in `LocalGuidePanel` and are tested there; what this
// pins is that the screen mounts it at all — the JSX could be deleted and
// every component test would still pass.
describe('the local guide’s panel', () => {
  it('is not on the screen for an ordinary reader', () => {
    show(place({ submitted_by: 'u1' }));
    expect(screen.queryByTestId('guide-panel')).toBeNull();
  });

  it('is there for a granted guide looking at a place they imported', () => {
    state.uid = 'u1';
    state.guide = true;
    show(place({ submitted_by: 'u1' }));
    expect(screen.getByTestId('guide-panel')).toBeTruthy();
  });

  // The grant is not a key to the catalog.
  it('is absent on somebody else’s place, grant or no grant', () => {
    state.uid = 'u1';
    state.guide = true;
    show(place({ submitted_by: 'u2' }));
    expect(screen.queryByTestId('guide-panel')).toBeNull();
  });

  // The panel's button asks; the screen answers with the route. Pinned
  // here because the panel cannot navigate on its own, and a door that
  // opens onto nothing is the fault this catches.
  it('opens the gallery for this place', () => {
    state.uid = 'u1';
    state.guide = true;
    const n = show(place({ submitted_by: 'u1' }));
    fireEvent.click(screen.getByTestId('guide-open-gallery'));
    expect(n.navigate).toHaveBeenCalledWith('Gallery', { slug: 'cong-caphe' });
  });
});

// The info card's left column, which two bugs had quietly pulled apart.
//
// Neither was visible in the markup. The gutter constant said "Glyph 19,
// air 14" and the style that read it was `GUTTER - 14` — the glyph alone,
// so the air never existed and each label sat against its icon at whatever
// that glyph's own side bearing happened to be (4.0pt after the pin, 2.7
// after the clock, 2.4 after the handset, measured on the phone). And the
// hairline between rows carried `marginLeft` on the box that *held* the
// row, so every row after the first was pushed 33pt right — icon, label
// and value together — while the first row sat at the card's padding.
//
// Both are geometry, which `react-native-web` does put on the host element,
// so both can be asserted rather than looked at.
describe('the info card’s gutter', () => {
  const styleOf = (el: Element | null) => getComputedStyle(el as Element);
  /**
   * The `infoStack` a value sits in — the element whose own first child
   * holds the glyph.
   *
   * Climbed rather than counted, because the address's value is one level
   * deeper than the others: it is wrapped in the control that expands it,
   * and the next row to gain one would have broken a fixed count
   * silently.
   */
  const rowOf = (el: Element): HTMLElement => {
    let n = el.parentElement;
    while (n && !n.querySelector(':scope > div > [data-icon]')) n = n.parentElement;
    return n as HTMLElement;
  };

  it('gives the glyph the whole gutter, so the words start where the lines do', () => {
    show(place({ address: '27 Huỳnh Thúc Kháng' }));
    const value = screen.getByTestId('detail-address');
    expect(styleOf(rowOf(value).firstElementChild).width).toBe('33px');
  });

  // ── where the glyph sits down the row ──
  //
  // Level with the label, which makes the row a two-column grid and says
  // so: glyph beside the name of the thing, the thing itself beneath.
  //
  // Position and room are two numbers, and the version that shipped
  // conflated them: it gave the glyph a box of 15 — the label's line — and
  // a 19pt glyph laid out inside a 15pt height is cut off at the bottom,
  // which is what reached the phone. The box is 26 now, big enough for any
  // 19pt line, and the position is carried by the margin.
  //
  // Both halves are asserted together on purpose. Either one alone is
  // satisfied by the bug: a 15pt box is in the right place and clips, a
  // 26pt box with no lift is whole and sits too low.
  it('gives the glyph room, and puts its middle on the label\u2019s', () => {
    show(place({ address: '27 Huỳnh Thúc Kháng' }));
    const slot = styleOf(rowOf(screen.getByTestId('detail-address')).firstElementChild);
    const h = parseFloat(slot.height);
    const top = parseFloat(slot.marginTop);
    // Room: taller than the 19pt glyph it holds, by enough for its line.
    expect(h).toBeGreaterThan(19);
    // Place: the box's middle is the label's middle, 15 / 2.
    expect(top + h / 2).toBeCloseTo(7.5, 5);
    expect(slot.justifyContent).toBe('center');
  });

  // The address the app actually holds, rather than the short one above.
  // Ninety-eight places in a hundred take a second line, and measuring the
  // box from the whole row would make the glyph's position a property of
  // how long an address happens to be.
  it('leaves the glyph where it is when the address wraps', () => {
    show(place({ address: '27/16 Ngõ 18 Huỳnh Thúc Kháng, Giảng Võ, Ba Đình, Hà Nội' }));
    const slot = styleOf(rowOf(screen.getByTestId('detail-address')).firstElementChild);
    expect(parseFloat(slot.marginTop) + parseFloat(slot.height) / 2).toBeCloseTo(7.5, 5);
  });

  // The box above is only honest while the lines it names are the lines
  // the text actually draws. Left to the platform, a 12pt label is 14.3pt
  // on iOS and something else on the next OS, and the glyph drifts off
  // centre with nothing in the diff to show why.
  //
  // Read off the injected rule rather than `getComputedStyle`, which
  // answers `normal` for `line-height` in this jsdom however plainly
  // react-native-web declares it. The class is on the element and the
  // rule is in the document; the cascade between them is the part that
  // is missing, so the test steps over it.
  const lineHeightOf = (el: Element | null) => {
    const classes = new Set((el as Element).className.split(/\s+/));
    const rules = [...document.styleSheets].flatMap((sheet) => {
      try { return [...sheet.cssRules]; } catch { return []; }
    });
    for (const rule of rules) {
      const css = (rule as CSSStyleRule).selectorText ?? '';
      const px = classes.has(css.slice(1)) && /line-height:\s*([^;}]+)/.exec(rule.cssText);
      if (px) return px[1].trim();
    }
    return null;
  };

  it('states the line heights the glyph’s box is measured from', () => {
    show(place({ address: '27 Huỳnh Thúc Kháng' }));
    const value = screen.getByTestId('detail-address');
    // The label is the first thing in the words column; the value is now
    // one deeper than that, inside the control that expands it.
    const label = rowOf(value).querySelector(':scope > div:nth-child(2) > *');
    expect(lineHeightOf(label)).toBe('15px');
    expect(styleOf(label).marginBottom).toBe('5px');
    expect(lineHeightOf(value)).toBe('24px');
    // The label's 15 is the number the glyph's position is measured from:
    // its box is centred on half of it.
    const slot = styleOf(rowOf(value).firstElementChild);
    expect(parseFloat(slot.marginTop) + parseFloat(slot.height) / 2).toBeCloseTo(7.5, 5);
  });

  // Both ends of the row are level. This replaces a test that asserted the
  // opposite on the argument that a control lives with the thing it acts
  // on — which reads well and is not what the reference does: its trailing
  // glyph sits within 2pt of its leading one on every row measured.
  it('keeps both ends of the hours row level', () => {
    show(place({ address: '27 Huỳnh Thúc Kháng' }));
    const row = screen.getByRole('button', { name: /^Hours/ });
    for (const end of [row.firstElementChild, row.lastElementChild]) {
      const css = styleOf(end);
      expect(parseFloat(css.height)).toBeGreaterThan(19);
      expect(parseFloat(css.marginTop) + parseFloat(css.height) / 2).toBeCloseTo(7.5, 5);
      expect(css.justifyContent).toBe('center');
    }
  });

  // A line has nothing inside it to drag along. Written as a border on the
  // wrapper, this inset moved the row; written as its own element, it
  // moves only itself.
  //
  // Found by height as well as inset, because the gutter's inset is not
  // the hairline's alone any more: the map is indented to the same column
  // and it very much does have something inside it.
  it('draws each hairline as its own element, not as a border on a row', () => {
    show(place({ address: '27 Huỳnh Thúc Kháng', phone: '+84 799 986 201' }));
    const hairlines = [...document.querySelectorAll('div')].filter((el) => {
      const css = styleOf(el);
      return css.marginLeft === '33px' && parseFloat(css.height) <= 1;
    });
    expect(hairlines.length).toBeGreaterThan(0);
    for (const el of hairlines) {
      expect(el.children.length, 'a hairline that holds a row indents it').toBe(0);
    }
  });
});

// ── the identity block ──
//
// Name, rating and category answer one question between them — what is
// this place — and they should be read without being interrupted. The
// offer to add a photo is a different kind of thing: it is addressed to
// one reader by name and asks them for something. It sat between the
// rating and the pills, which is the middle of a sentence.
describe('PlaceDetailScreen — what is this place, said without interruption', () => {
  const order = (id: string) => {
    const nodes = [...document.querySelectorAll('[data-testid]')];
    return nodes.findIndex((n) => n.getAttribute('data-testid') === id);
  };

  // Name, pills and highlights are one argument about the place, made to
  // everybody; the panel is a request made to one reader by name. The
  // argument finishes before the favour is asked, and the facts begin
  // after. The panel used to sit between the pills and the reason to go,
  // which cut the argument in half.
  it('asks for a photo only after the case for the place has been made', () => {
    // The panel only draws for the reader it is addressed to, which is
    // exactly the reader this ordering matters for.
    state.uid = 'u1';
    state.guide = true;
    show(place({ rating: 4.1, rating_count: 604, categories: ['cafes', 'eats'], submitted_by: 'u1' }));
    // The name and the score are on the photograph; the paragraph, then
    // the kinds at its card's foot.
    expect(order('detail-name')).toBeLessThan(order('detail-rating'));
    expect(order('detail-rating')).toBeLessThan(order('detail-why'));
    expect(order('detail-why')).toBeLessThan(order('detail-kinds'));
    expect(order('detail-kinds')).toBeLessThan(order('guide-panel'));
    expect(order('guide-panel')).toBeLessThan(order('detail-address'));
  });

  // A quotation mark, not a speech bubble: a bubble is what somebody else
  // said, and this is the desk's own sentence about the place.
  it('marks the desk\u2019s words with a quote rather than a speech bubble', () => {
    show();
    const why = screen.getByTestId('detail-why');
    expect(why.textContent).toContain('\u201C');
    expect(why.querySelector('[data-icon="chatbox-ellipses"]')).toBeNull();
  });

  // Named, the description is a paragraph a reader stops for rather
  // than skims. "Highlights", not the question "Why go?": most of these
  // lines are Google's neutral summary, which answers nobody's question.
  // No chevron: there is nowhere further to go, and an arrow that leads
  // nowhere is a promise the screen cannot keep.
  it('says what the description is for, and does not pretend it leads somewhere', () => {
    show(place({ desc_en: 'Brunch and counter food under the arches.' }));
    expect(screen.getByTestId('detail-why')).toBeTruthy();
    expect(screen.getByText('Highlights')).toBeTruthy();
    expect(screen.queryByText('Why go?')).toBeNull();
    expect(screen.getByText('Brunch and counter food under the arches.')).toBeTruthy();
    expect(screen.queryByTestId('detail-why-chevron')).toBeNull();
  });

  // 見どころ is the word Japanese travel pages use for exactly this.
  it.each([
    ['vi', 'Điểm nổi bật'],
    ['ja', '見どころ'],
  ] as const)('names the highlights in %s', (lang, label) => {
    state.lang = lang;
    show(place({ desc_en: 'Brunch and counter food under the arches.' }));
    expect(screen.getByText(label)).toBeTruthy();
  });

  it('draws no heading where the desk has written nothing', () => {
    show(place({ desc_en: null, desc_vi: null, desc_ja: null }));
    expect(screen.queryByTestId('detail-why')).toBeNull();
  });

  // The heading on a line of its own and the paragraph under it at the
  // screen's full width (12 Oct 2026): the paragraph used to be the one
  // thing 40pt in from the left edge everything else shares.
  it('puts the heading on its own line and the paragraph under it, not beside the mark', () => {
    show(place({ desc_en: 'Brunch and counter food under the arches.' }));
    const why = screen.getByTestId('detail-why');
    const head = screen.getByText('Highlights').parentElement!;
    const desc = screen.getByTestId('detail-desc');
    expect(head.contains(desc)).toBe(false);
    // Ragged right since 29 Nov 2026: justified, with no hyphenation,
    // the column stretched the gaps between words.
    expect(getComputedStyle(desc).textAlign).not.toBe('justify');
    expect(head.textContent).toContain('\u201C');
    // A bare mark, no disc and no box: the first thing on the row is the
    // glyph itself, on the word's baseline, 6pt from it.
    const mark = head.firstElementChild as HTMLElement;
    expect(mark.textContent).toBe('\u201C');
    expect(getComputedStyle(mark).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(head).alignItems).toBe('baseline');
    expect(getComputedStyle(head).gap).toBe('6px');
    // Head first, paragraph after, as direct children of the block.
    const kids = [...why.children];
    expect(kids.indexOf(head)).toBeLessThan(kids.indexOf(desc.parentElement!));
    expect(getComputedStyle(why).flexDirection).not.toBe('row');
  });

  // "City Crew pick": `is_featured` chose Explore's hero and was said
  // nowhere else. Over the name from 14 Oct 2026 (over the score while
  // the name was the bar's), as an eyebrow and not a filled pill: "chosen"
  // is a claim about the place, not about the paragraph, and it must
  // survive a featured place with no paragraph.
  it('marks a featured place as City Crew’s pick over the name, and others not', () => {
    show(place({ desc_en: 'Brunch and counter food under the arches.', is_featured: true }));
    const pick = screen.getByTestId('detail-pick');
    expect(pick.textContent).toBe('City Crew pick');
    expect(order('detail-pick')).toBeLessThan(order('detail-name'));
    expect(screen.getByTestId('detail-why').contains(pick)).toBe(false);
    expect(pick.querySelector('[data-icon="ribbon-outline"]')).toBeTruthy();
    expect(getComputedStyle(pick).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    cleanup();
    show(place({ desc_en: 'Brunch and counter food under the arches.', is_featured: false }));
    expect(screen.queryByTestId('detail-pick')).toBeNull();
    cleanup();
    // The case the heading row lost: featured, and nothing written yet.
    show(place({ desc_en: null, desc_vi: null, desc_ja: null, is_featured: true }));
    expect(screen.getByTestId('detail-pick').textContent).toBe('City Crew pick');
    expect(screen.queryByTestId('detail-why')).toBeNull();
  });

  // One card for the paragraph, on the surface the address card wears:
  // two grounds on the screen, the page and the cards. Bare on the sheet
  // for two hours of 29 Nov 2026; the owner put the card back. No card
  // where there is no paragraph.
  it('puts the highlights in a card on the info card’s surface, and no card without them', () => {
    show(place({ desc_en: 'Brunch and counter food under the arches.' }));
    const card = screen.getByTestId('detail-why-card');
    expect(card.contains(screen.getByTestId('detail-why'))).toBe(true);
    const fill = getComputedStyle(card).backgroundColor;
    expect(fill).not.toBe('rgba(0, 0, 0, 0)');
    expect(fill).toBe(getComputedStyle(screen.getByTestId('detail-info-card')).backgroundColor);
    cleanup();
    show(place({ desc_en: null, desc_vi: null, desc_ja: null }));
    expect(screen.queryByTestId('detail-why-card')).toBeNull();
  });

  // The kinds are the card's foot (owner, 29 Nov 2026): under the
  // paragraph and its credit, each a dot in the kind's colour and its
  // name, with no pill — a pill in a card is a box in a box. For the 440
  // of 1,606 places with no paragraph they stand alone under the buttons,
  // the same dot and word, and no card is drawn to hold them.
  it('files the kinds at the foot of the highlights’ card as a dot and a word, and alone where there is no card', () => {
    state.checkin = true;
    show(place({ desc_en: 'Brunch and counter food under the arches.', categories: ['cafes', 'eats', 'views'] }));
    const card = screen.getByTestId('detail-why-card');
    const kinds = screen.getByTestId('detail-kinds');
    expect(card.lastElementChild).toBe(kinds);
    expect(kinds.previousElementSibling).toBe(screen.getByTestId('detail-why'));
    expect(getComputedStyle(card).gap).toBe('12px');
    for (const k of ['cafes', 'eats', 'views']) {
      const kind = screen.getByTestId(`detail-kinds-${k}`);
      const at = getComputedStyle(kind);
      expect([at.backgroundColor, at.paddingLeft, at.borderTopWidth]).toEqual(['rgba(0, 0, 0, 0)', '0px', '0px']);
      expect(getComputedStyle(kind.firstElementChild as HTMLElement).backgroundColor).toBe(rgb(CATEGORIES[k].color));
    }
    expect(kinds.textContent).toBe('CafésEatsViews');
    expect(getComputedStyle(kinds).flexWrap).toBe('wrap');
    cleanup();
    show(place({ desc_en: null, desc_vi: null, desc_ja: null, categories: ['cafes'] }));
    const alone = screen.getByTestId('detail-kinds');
    expect(alone.previousElementSibling).toBe(screen.getByTestId('detail-head'));
    expect(getComputedStyle(alone).marginTop).toBe('16px');
    expect(getComputedStyle(screen.getByTestId('detail-kinds-cafes')).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it.each([
    ['vi', 'City Crew chọn'],
    ['ja', 'City Crew のおすすめ'],
  ] as const)('names the pick in %s', (lang, label) => {
    state.lang = lang;
    show(place({ desc_en: 'Brunch and counter food under the arches.', is_featured: true }));
    expect(screen.getByText(label)).toBeTruthy();
  });

  // The vibes are the planner's, not this screen's (owner, 15 Oct 2026):
  // a judgement on 123 of 976 places read as a verdict where it was
  // missing. None is drawn, with or without a paragraph — and a vibe that
  // restates a category is said once, by the kinds row.
  it('draws no vibe, judgement or otherwise', () => {
    show(place({ desc_en: 'Brunch.', categories: ['cafes'], vibe_tags: ['cafes', 'quiet', 'romantic', 'late_night'] }));
    expect(screen.queryByTestId('detail-vibes')).toBeNull();
    expect(screen.queryByText('Quiet')).toBeNull();
    expect(screen.queryByText('Romantic')).toBeNull();
    expect(screen.queryByText('Late night')).toBeNull();
    expect(screen.getAllByText('Cafés')).toHaveLength(1);
    cleanup();
    show(place({ desc_en: null, desc_vi: null, desc_ja: null, vibe_tags: ['chill'] }));
    expect(screen.queryByText('Chill')).toBeNull();
  });

  // Whose words these are. Most blurbs are the desk's own and carry no
  // credit at all; the ones that came out of somebody's Threads post are
  // theirs, and the line under the paragraph is where that gets said.
  const blurb = { desc_en: 'Shaded courtyard, two quiet floors.' };

  it('credits the person whose post the blurb came from, and opens it', () => {
    show(place({
      ...blurb,
      reviewer_source: 'threads',
      reviewer_name: 'gowithchinne',
      reviewer_url: 'https://www.threads.com/@gowithchinne/post/DdeLnFwj10o',
    }));
    const credit = screen.getByTestId('blurb-credit');
    // A line of its own under the paragraph (17 Oct 2026), so the mark and
    // the name can never be wrapped apart — and the paragraph is the words
    // alone.
    expect(screen.getByTestId('detail-desc').contains(credit)).toBe(false);
    expect(screen.getByTestId('detail-desc').textContent).toBe('Shaded courtyard, two quiet floors.');
    expect(screen.getByTestId('detail-desc').nextElementSibling).toBe(credit);
    // A link, named for VoiceOver with the platform the glyph shows.
    expect(credit.getAttribute('role')).toBe('link');
    expect(credit.getAttribute('aria-label')).toBe('gowithchinne on Threads');
    fireEvent.click(credit);
    expect(openURL).toHaveBeenCalledTimes(1);
    // The mark carries the platform, so the words stop repeating it —
    // and the @ goes with them, being a second marker for the same thing.
    expect(credit.querySelector('[data-icon="logo-threads"]')).toBeTruthy();
    expect(credit.textContent).toContain('gowithchinne');
    expect(credit.textContent).not.toContain('@');
    expect(credit.textContent).not.toContain('on Threads');
    expect(openURL).toHaveBeenCalledWith('https://www.threads.com/@gowithchinne/post/DdeLnFwj10o');
  });

  // Google writes the editorial summary the import copies and signs it with
  // nobody — `import-place.ts` does not even ask for `reviews`. A name here
  // could only have been invented, so the line names the platform and the
  // tap goes to the place's own Maps page.
  // One step between the cards of the page (27 Nov 2026): `cardGap`
  // above the highlights, the guide's panel, the reviews and the facts.
  it('stands every card on the page the same gap from the one above', async () => {
    show(place({ ...blurb }));
    for (const id of ['detail-why-card', 'detail-info-card']) {
      expect(getComputedStyle(screen.getByTestId(id)).marginTop).toBe(`${space.cardGap}px`);
    }
  });

  it('credits Google by platform alone and opens the Maps page', () => {
    show(place({
      ...blurb,
      reviewer_source: 'google',
      reviewer_name: null,
      reviewer_url: null,
      google_place_id: 'ChIJabc',
    }));
    const credit = screen.getByTestId('blurb-credit');
    // The credit names the platform by its mark; the words "on Google"
    // are the score line's, about the rating (27 Nov 2026), not this.
    expect(credit.textContent).not.toContain('on Google');
    expect(credit.querySelector('[data-icon="logo-google"]')).toBeTruthy();
    expect(credit.textContent).toContain('Google');
    fireEvent.click(credit);
    // The documented pair, which is what the address row sends too.
    // `maps/place/?q=place_id:…` searched for the literal string and
    // Maps answered "No results found".
    expect(openURL).toHaveBeenCalledWith(
      'https://www.google.com/maps/search/?api=1'
      + '&query=C%E1%BB%99ng%20C%C3%A0%20Ph%C3%AA%20-%20Old%20Quarter&query_place_id=ChIJabc',
    );
  });

  // Only the credit leaves the app (owner, 17 Oct 2026). A thumb resting
  // on the words while reading, or starting a scroll on them, was thrown
  // into Threads.
  it('leaves the blurb itself inert, even when the credit goes somewhere', () => {
    show(place({
      ...blurb,
      reviewer_source: 'threads',
      reviewer_name: 'gowithchinne',
      reviewer_url: 'https://www.threads.com/@gowithchinne/post/DdeLnFwj10o',
    }));
    fireEvent.click(screen.getByTestId('detail-desc'));
    expect(openURL).not.toHaveBeenCalled();
    expect(screen.getByTestId('detail-desc').closest('[role="button"], [role="link"]')).toBeNull();
  });

  it('leaves the blurb inert when there is nowhere to send anybody', () => {
    show(place({ ...blurb, reviewer_source: null }));
    fireEvent.click(screen.getByTestId('detail-desc'));
    expect(openURL).not.toHaveBeenCalled();
  });

  it('says nothing under a blurb the desk wrote itself', () => {
    // The majority case, and the one worth protecting: a credit line on
    // house copy would attribute it to nobody in particular, at length.
    show(place({ ...blurb, reviewer_source: null }));
    expect(screen.getByTestId('detail-why')).toBeTruthy();
    expect(screen.queryByTestId('blurb-credit')).toBeNull();
  });

  it('shows the credit as plain text when there is nowhere to send the reader', () => {
    // A tappable line that does nothing is worse than an untappable one.
    show(place({
      ...blurb, reviewer_source: 'threads', reviewer_name: null, reviewer_url: null,
    }));
    const credit = screen.getByTestId('blurb-credit');
    fireEvent.click(credit);
    expect(credit.getAttribute('role')).not.toBe('link');
    expect(credit.getAttribute('aria-label')).toBe('Threads');
    // No handle, so the mark's own name is the label — and the glyph is
    // still there, because the platform is the whole of what is known.
    expect(credit.querySelector('[data-icon="logo-threads"]')).toBeTruthy();
    expect(credit.textContent).toContain('Threads');
    expect(openURL).not.toHaveBeenCalled();
  });

  // A source recorded before this app learned about it. No glyph would be
  // wrong to guess, so the long wording carries the platform instead.
  it('spells out a source it has no mark for', () => {
    show(place({
      ...blurb, reviewer_source: 'tiktok', reviewer_name: 'chinne', reviewer_url: null,
    }));
    const credit = screen.getByTestId('blurb-credit');
    expect(credit.querySelector('[data-icon^="logo-"]')).toBeNull();
    expect(credit.textContent).toContain('chinne on tiktok');
  });

  // And with no name either: the platform is all that is known, and with no
  // mark to stand for it, the platform's own word is the whole line.
  it('names only the source when it has neither a mark nor a name', () => {
    show(place({
      ...blurb, reviewer_source: 'tiktok', reviewer_name: null, reviewer_url: null,
    }));
    const credit = screen.getByTestId('blurb-credit');
    expect(credit.querySelector('[data-icon^="logo-"]')).toBeNull();
    expect(credit.textContent).toBe('tiktok');
    expect(credit.getAttribute('aria-label')).toBe('tiktok');
  });

  it('tells the reader when the source will not open', async () => {
    openURL.mockRejectedValueOnce(new Error('nope'));
    show(place({
      ...blurb,
      reviewer_source: 'threads',
      reviewer_name: 'gowithchinne',
      reviewer_url: 'https://www.threads.com/@gowithchinne/post/DdeLnFwj10o',
    }));
    fireEvent.click(screen.getByTestId('blurb-credit'));
    await settle();
    expect(alert).toHaveBeenCalledWith('Could not open the source');
  });
});

// The blurb's language, when it is not the reader's. 837 of 940 places had
// no Japanese blurb on 13 Oct 2026, and the English fallback said nothing
// about itself — so the note exists, and so does the test that it stays
// away when the reader got their own language.
describe('the blurb in another language', () => {
  const EN_ONLY = { desc_en: 'Riverside benches.', desc_vi: null, desc_ja: null };

  it('says so, in the reader’s language, when a Vietnamese reader gets English', () => {
    state.lang = 'vi';
    show(place(EN_ONLY));
    expect(screen.getByTestId('detail-desc').textContent).toContain('Riverside benches.');
    expect(screen.getByTestId('blurb-fallback').textContent).toBe('Bản tiếng Anh');
  });

  it('says so to a Japanese reader, in Japanese', () => {
    state.lang = 'ja';
    show(place(EN_ONLY));
    expect(screen.getByTestId('blurb-fallback').textContent).toBe('英語の原文');
  });

  it('names Vietnamese when that is what a Japanese reader was handed', () => {
    state.lang = 'ja';
    show(place({ desc_en: null, desc_vi: 'Ghế đá bờ sông.', desc_ja: null }));
    expect(screen.getByTestId('detail-desc').textContent).toContain('Ghế đá bờ sông.');
    expect(screen.getByTestId('blurb-fallback').textContent).toBe('ベトナム語の原文');
  });

  it('says nothing when the reader got their own language', () => {
    state.lang = 'ja';
    show(place({ ...EN_ONLY, desc_ja: '川沿いのベンチ。' }));
    expect(screen.getByTestId('detail-desc').textContent).toContain('川沿いのベンチ。');
    expect(screen.queryByTestId('blurb-fallback')).toBeNull();
  });

  it('says nothing to an English reader, who is never falling back to anything', () => {
    state.lang = 'en';
    show(place({ desc_en: null, desc_vi: 'Ghế đá bờ sông.', desc_ja: null }));
    expect(screen.getByTestId('detail-desc').textContent).toContain('Ghế đá bờ sông.');
    expect(screen.queryByTestId('blurb-fallback')).toBeNull();
  });

  it('has nothing to say about a place with no blurb', () => {
    state.lang = 'vi';
    show(place({ desc_en: null, desc_vi: null, desc_ja: null }));
    expect(screen.queryByTestId('detail-desc')).toBeNull();
    expect(screen.queryByTestId('blurb-fallback')).toBeNull();
  });
});

// "Đánh giá từ khách" (owner, 26 Nov 2026): asked of this place, and
// drawn after the local guide's panel, before the facts.
describe('PlaceDetailScreen — guest reviews', () => {
  it('asks for this place’s, draws the count between the highlights and the facts, and nothing when there is nothing', async () => {
    show();
    await waitFor(() => expect(spies.reviews).toHaveBeenCalledWith('cong-caphe'));
    expect(screen.queryByTestId('guest-reviews')).toBeNull();
    cleanup();
    state.reviews = { count: 4, visits: [] };
    show();
    const section = await screen.findByTestId('guest-reviews');
    expect(within(section).getByTestId('guest-reviews-count').textContent).toBe('4 check-ins');
    const order = ['detail-why-card', 'guest-reviews', 'detail-info-card'].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  const reviewed = {
    count: 1,
    visits: [{
      id: 'k1', user_id: 'u2', handle: 'lan', full_name: 'Lan', avatar_url: null, day: '2026-11-24',
      note: 'Soft.', photos: [{ id: 'p1', path: 'u2/k1/p1.jpg', width: 10, height: 10 }], likes: 0, liked: false,
    }],
  };

  it('opens a guest’s page from their name where the stack has one', async () => {
    state.reviews = reviewed;
    const n = Object.assign(nav(), { getState: () => ({ routes: [{ name: 'ExploreHome' }], routeNames: ['ExploreHome', 'PlaceDetail', 'Person'] }) });
    show(place(), n as unknown as ReturnType<typeof nav>);
    await screen.findByTestId('guest-review-person');
    // Let the page settle: a press on an element the next render replaced
    // reaches nothing.
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    fireEvent.click(screen.getByTestId('guest-review-person'));
    expect(n.navigate).toHaveBeenCalledWith('Person', { handle: 'lan' });
  });

  it('lets the name be read, not pressed, in a stack with no person page', async () => {
    state.reviews = reviewed;
    const n = Object.assign(nav(), { getState: () => ({ routes: [{ name: 'IdeasHome' }], routeNames: ['IdeasHome', 'PlaceDetail'] }) });
    show(place(), n as unknown as ReturnType<typeof nav>);
    await screen.findByTestId('guest-review-person');
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    fireEvent.click(screen.getByTestId('guest-review-person'));
    expect(n.navigate).not.toHaveBeenCalled();
  });

  // A photo of a review held to be moved (owner, 14 Dec 2026;
  // `ReviewPhotos`): the page stands still under it, and gives up the
  // swipe back from anywhere while there is a photo to move.
  it('holds its scroll while a review’s photo is up, and its swipe back to the edge while one can be moved', async () => {
    state.reviews = { count: 1, visits: [{ id: 'k1', user_id: 'u2', handle: 'lan', full_name: 'Lan', avatar_url: null, day: '2026-11-24', note: 'Good.', photos: [], likes: 0, liked: false }] };
    const n = show();
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    const reviews = () => propsWhere((p) => 'onHold' in p && 'onArrangeable' in p);
    const page = () => propsWhere((p) => p.testID === 'detail-place-cong-caphe') as unknown as { scrollEnabled: boolean };
    expect(page().scrollEnabled).toBe(true);
    expect(n.setOptions).toHaveBeenLastCalledWith({ fullScreenGestureEnabled: true });
    act(() => { reviews().onHold(true); });
    expect(page().scrollEnabled).toBe(false);
    act(() => { reviews().onHold(false); });
    expect(page().scrollEnabled).toBe(true);
    act(() => { reviews().onArrangeable(true); });
    expect(n.setOptions).toHaveBeenLastCalledWith({ fullScreenGestureEnabled: false });
  });
});
