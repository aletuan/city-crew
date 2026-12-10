// @vitest-environment jsdom
//
// Explore, the guest's front door, rendered.
//
// Everything pinned here is something a reader either sees or reaches by
// tapping: the headline naming their city (or the desk's override of it),
// which photograph the hero picked, the community shelf and what its heart
// does for a signed-out guest, the category chips and the order of the
// list under them, and where each control lands. The catalog, the city,
// auth and the save flow are mocked at the screen's own imports so each
// state — loading, failed, empty, filtered — can be set up directly.

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Animated, Dimensions } from 'react-native';
import { act, fireEvent, propsWhere, render, screen, viewStyleOf, waitFor, within } from '../uitest/render';
import { switchOrDoor } from '../components/ExploreFilterSheet';
import { pinImage } from '../components/mapPins';
import { appFlags } from '../lib/flags';
import type { Collection, Place } from '../lib/data';
import * as catalog from '../lib/catalog';
import { cacheKey, packCache } from '../lib/data/cache';
import { usePlacesQuery } from '../lib/data/hooks';
import * as placesApi from '../lib/data/places';
import type { Nav } from '../nav';
import { colors, coverScrim, photoSheet, space } from '../theme';

const tourState = vi.hoisted(() => ({ step: -1, next: vi.fn() }));
vi.mock('../components/SignupTour', async orig => ({
  ...(await orig<Record<string, unknown>>()), useSignupTour: () => tourState,
}));
beforeEach(() => { tourState.step = -1; tourState.next.mockClear(); });

// Every card drawn, by slug — the real card underneath, counted on the way
// through, for the test of what a redraw of the screen costs the list.
const cardDraws = vi.hoisted(() => new Map<string, number>());
vi.mock('../components/PlaceCard', async (orig) => {
  const Real = (await orig<{ default: React.ComponentType<{ place: { slug: string } }> }>()).default;
  return {
    default: (props: { place: { slug: string } }) => {
      cardDraws.set(props.place.slug, (cardDraws.get(props.place.slug) ?? 0) + 1);
      return <Real {...props} />;
    },
  };
});

// The top of the list the same way: the photograph and the shelf, real,
// counted each time they draw.
const topDraws = vi.hoisted(() => ({ hero: 0, shelf: 0 }));
vi.mock('./explore/Hero', async (orig) => {
  const real = await orig<typeof import('./explore/Hero')>();
  return {
    ...real,
    Hero: (props: Parameters<typeof real.Hero>[0]) => { topDraws.hero += 1; return <real.Hero {...props} />; },
  };
});
vi.mock('./explore/CollectionShelf', async (orig) => {
  const real = await orig<typeof import('./explore/CollectionShelf')>();
  return {
    ...real,
    CollectionShelf: (props: Parameters<typeof real.CollectionShelf>[0]) => {
      topDraws.shelf += 1;
      return <real.CollectionShelf {...props} />;
    },
  };
});

type City = Record<string, unknown> & { id: string; short_en: string };

const state = vi.hoisted(() => ({
  sheet: { on: false, up: false, setUp: () => {}, height: 440, rise: 0 } as { on: boolean; up: boolean; setUp: (up: boolean) => void; height: number; rise: number },
  sheets: [] as Record<string, unknown>[],
  zh: false,
  city: null as City | null,
  cities: null as City[] | null,
  index: [] as unknown[],
  places: {
    loading: false, loaded: true, error: null as string | null,
    data: [] as unknown[], reload: (() => {}) as () => void,
  },
  cols: { loaded: true, loading: false, data: [] as unknown[] },
  // This week's check-ins, as the server would answer the shelf.
  highlights: [] as unknown[],
  likes: {} as Record<string, number>,
  // What a shelf ranks by, when a test needs it to differ from the shown count.
  rankLikes: undefined as Record<string, number> | undefined,
  myLikes: [] as string[],
  uid: null as string | null,
  pending: false,
  saved: new Set<string>(),
  checkins: [] as { id: string; place_slug: string; city_id: string | null; at: string }[],
  locationGranted: true,
  position: { latitude: 21.0285, longitude: 105.8542 },
  taste: null as null | { affinity: (p: { slug: string }) => number },
  sky: null as null | { icon: string; temp: number; gold?: boolean },
  ducked: false,
  scheme: 'dark' as 'dark' | 'light',
}));
const spies = vi.hoisted(() => ({
  animateCamera: vi.fn(),
  // A pull's fetch is in flight the moment it is asked for, which is what
  // the provider's own `reload` does to `loading` in the same batch.
  reload: vi.fn(() => { state.places.loading = true; }),
  reloadCols: vi.fn(),
  reloadLikes: vi.fn(),
  fetchHighlights: vi.fn(async (_city: string) => state.highlights),
  toggleLike: vi.fn(async () => {}),
  askToSignIn: vi.fn(),
  setCity: vi.fn(),
  goTo: vi.fn(),
  mark: vi.fn(),
  settle: vi.fn(),
  reportStartup: vi.fn(),
  setStatusBarStyle: vi.fn(),
  useScrollToTop: vi.fn(),
  show: vi.fn(),
  getForegroundPermissionsAsync: vi.fn(async () => ({ status: state.locationGranted ? 'granted' : 'denied' })),
  requestForegroundPermissionsAsync: vi.fn(async () => ({ status: state.locationGranted ? 'granted' : 'denied' })),
  getLastKnownPositionAsync: vi.fn(async () => (state.locationGranted
    ? { coords: { ...state.position } }
    : null)),
  getCurrentPositionAsync: vi.fn(async () => ({ coords: { ...state.position } })),
}));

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
vi.mock('../lib/i18n', () => ({
  useI18n: () => ({
    lang: state.zh ? 'zh' : 'en', setLang: () => {},
    t: (en: string, _vi?: string, _ja?: string, zh?: string | null) => (state.zh ? zh ?? en : en),
  }),
}));
vi.mock('../lib/city', () => {
  const m = {
    useCity: () => ({ city: state.city, cities: state.cities ?? (state.city ? [state.city] : []), setCity: spies.setCity }),
  };
  const all = () => (m as { useCity: () => object }).useCity();
  return { ...m, useCurrentCity: all, useCityList: all };
});
vi.mock('../lib/catalog', () => ({
  usePlaces: () => ({ ...state.places, reload: spies.reload }),
  useCollections: () => ({ ...state.cols, reload: spies.reloadCols }),
  useLikes: () => ({
    likes: state.likes, rankLikes: state.rankLikes ?? state.likes, myLikes: state.myLikes, toggleLike: spies.toggleLike,
    reloadLikes: spies.reloadLikes,
  }),
}));
vi.mock('../lib/auth', () => {
  const m = {
    // `userId` as the provider gives it: undefined while the launch has
    // read nothing (`pending`), then the session's id or null.
    useAuth: () => ({
      session: state.uid ? { user: { id: state.uid } } : null,
      userId: state.pending ? undefined : state.uid ?? null,
    }),
  };
  const all = () => (m as { useAuth: () => object }).useAuth();
  return { ...m, useSession: all, useProfile: all, useAuthActions: all, useAuthEvent: () => {} };
});
const NO_SAVED = vi.hoisted(() => new Set<string>());
vi.mock('../lib/save', () => {
  const useSave = () => ({ save: vi.fn(), askToSignIn: spies.askToSignIn, isSaved: (slug: string) => state.saved.has(slug) });
  return { useSave, useMyLists: () => (useSave() as { mine?: unknown }).mine, useSaveActions: () => useSave(),
    // The bookmark's fill, a hook of its own — see `useIsSaved`.
    useIsSaved: (slug: string) => useSave().isSaved(slug),
    // The saved set, and an empty one while nothing asks — `useSavedSlugs`.
    useSavedSlugs: (on: boolean) => (on ? state.saved : NO_SAVED) };
});
vi.mock('expo-location', () => ({
  Accuracy: { Low: 1 },
  getForegroundPermissionsAsync: spies.getForegroundPermissionsAsync,
  requestForegroundPermissionsAsync: spies.requestForegroundPermissionsAsync,
  getLastKnownPositionAsync: spies.getLastKnownPositionAsync,
  getCurrentPositionAsync: spies.getCurrentPositionAsync,
}));
vi.mock('../lib/theme', () => ({
  useScheme: () => ({ scheme: state.scheme, setScheme: () => {}, ready: true }),
}));
// The order of a public shelf is `lib/listRank`'s, tested there, and
// reaches a screen through `useListRank`. Stood in for here by the
// simplest ranking — most liked first, the order handed over on a tie —
// so what is under test is that the screen shows what the ranking
// returns, for the lists it handed it. One function for the life of the
// file: the screens memoise on its identity.
const ranking = vi.hoisted(() => ({ asked: [] as string[][] }));
vi.mock('../lib/tasteProfile', () => {
  const rank = (lists: readonly { slug: string }[]) => {
    ranking.asked.push(lists.map((c) => c.slug));
    const likes = state.rankLikes ?? state.likes;
    return [...lists].sort((a, b) => (likes[b.slug] ?? 0) - (likes[a.slug] ?? 0));
  };
  return { useBrowseTaste: () => state.taste, useListRank: () => rank };
});
vi.mock('../lib/checkins', () => ({
  useMyCheckins: () => ({ data: state.checkins, loading: false, loaded: true, error: null, loadedAt: 1, fromCache: false, reload: () => {} }),
}));
vi.mock('../lib/sky', () => ({ useSky: () => state.sky }));
vi.mock('../components/tabBarDuck', () => ({
  useTabBarDuck: () => ({ ducked: state.ducked, show: spies.show }),
  useDuckOnScroll: () => undefined,
}));
// The sheet has its own suite (CitySwitcher.ui.test.tsx); what Explore owes
// it is opening and closing, so a stand-in that says which is enough.
vi.mock('../components/CitySwitcher', () => ({
  CitySwitcherModal: ({ visible, onClose }: { visible: boolean; onClose: () => void }) =>
    (visible ? <button type="button" onClick={onClose}>close-city-sheet</button> : null),
}));
// The status bar is owned through `useNavigation` and painted through
// `setStatusBarStyle`; the shared stubs have neither `isFocused` nor the
// setter, and the ink the clock wears over the photograph is behaviour
// this screen decides, so both are stood in for here.
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ isFocused: () => true, addListener: () => () => {} }),
  useIsFocused: () => true,
  useFocusEffect: () => {},
  useScrollToTop: spies.useScrollToTop,
  createNavigationContainerRef: () => ({ isReady: () => false, navigate: () => {} }),
}));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarStyle: spies.setStatusBarStyle }));
vi.mock('../nav', () => ({ goTo: spies.goTo }));
vi.mock('../lib/trace', () => ({ startupTrace: { mark: spies.mark, marks: () => [] } }));
vi.mock('../lib/launch', () => ({ launchSettled: { settle: spies.settle } }));
vi.mock('../lib/tracereport', () => ({ reportStartup: spies.reportStartup }));
vi.mock('../components/mapsModule', async () => {
  const R = await import('react');
  const MapView = R.forwardRef((p: any, ref: any) => {
    R.useImperativeHandle(ref, () => ({ fitToCoordinates: () => {}, getCamera: async () => ({ zoom: 12 }), animateCamera: spies.animateCamera }));
    return R.createElement('div', { 'data-stub': 'MapView', 'data-testid': p.testID }, p.children);
  });
  const Marker = (p: any) => R.createElement('button', { type: 'button', 'data-stub': 'Marker', 'data-slug': p.identifier, 'data-color': p.pinColor ?? '', 'data-icon': p.image ?? '', onClick: p.onPress }, p.children);
  return { MapView, Marker, PROVIDER_GOOGLE: 'google' };
});
// The verdict on whether a map can be drawn is the binary's, not the
// test's; here it is a switch the test flips. Mocking `MiniMap` is also
// what keeps `expo-constants` out of jsdom.
const mapState = vi.hoisted(() => ({ canDrawMap: true }));
vi.mock('../components/MiniMap', () => ({ get canDrawMap() { return mapState.canDrawMap; } }));

// The screen asks for the per-city counts when the map opens. Unmocked
// that is a real request to the live project — `lib/supabase` falls back
// to the production URL and anon key when the environment is empty, and
// a test suite must not talk to it. Everything else in the module is the
// real thing: these are the pure helpers the screen renders with.
vi.mock('../lib/data', async (actual) => ({
  ...(await actual() as object),
  fetchPlaceIndex: vi.fn(async () => state.index),
  fetchHighlightCheckins: spies.fetchHighlights,
}));

const motion = vi.hoisted(() => ({ still: false }));
vi.mock('../components/ui', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useReducedMotion: () => motion.still }));
import ExploreScreen from './ExploreScreen';
import { FILTER_PAD_BOTTOM } from './explore/styles';
import { SLIDE_MS } from './explore/useExploreScroll';

const photo = (uri: string) => ({ photo_uri: uri, is_cover: true, is_hidden: false, sort_order: 0, attribution_name: null });

const place = (slug: string, over: Partial<Place> = {}): Place => ({
  slug,
  city_id: 'hanoi',
  name_en: `Place ${slug}`,
  name_vi: `Địa ${slug}`,
  name_ja: null,
  category: 'out',
  categories: [],
  is_featured: false,
  is_published: true,
  review_status: 'approved',
  vibe_tags: [],
  place_photos: [],
  rating: null,
  rating_count: null,
  ...over,
} as unknown as Place);

const collection = (slug: string, members: string[], over: Partial<Collection> = {}): Collection => ({
  id: `id-${slug}`,
  slug,
  title_en: `List ${slug}`,
  title_vi: slug,
  title_ja: null,
  desc_en: null, desc_vi: null, desc_ja: null,
  curator_handle: null,
  cover: null,
  collection_places: members.map((m, i) => ({ sort_order: i, places: { slug: m } })),
  ...over,
} as unknown as Collection);

const hanoi: City = { id: 'hanoi', short_en: 'Hanoi', short_vi: 'Hà Nội', short_ja: 'ハノイ' };

// Google's weekday strings, the shape `opening_hours` holds.
const week = (value: string) =>
  ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    .map((day) => `${day}: ${value}`);

type NavSpy = Nav & {
  navigate: ReturnType<typeof vi.fn>;
  parentNavigate: ReturnType<typeof vi.fn>;
  focus: () => void;
  /** Explore's own tab pressed while it is already the selected one. */
  retap: (opts?: { prevented?: boolean }) => void;
  /** Whether this screen is the one on top — false under a place's page. */
  focused: boolean;
};
const nav = (): NavSpy => {
  const parentNavigate = vi.fn();
  let onFocus = () => {};
  let onTabPress: (e: { defaultPrevented: boolean }) => void = () => {};
  const n = {
    navigate: vi.fn(), goBack: vi.fn(), replace: vi.fn(), popToTop: vi.fn(),
    getParent: () => ({
      navigate: parentNavigate,
      addListener: (ev: string, cb: typeof onTabPress) => { if (ev === 'tabPress') onTabPress = cb; return () => {}; },
    }),
    addListener: vi.fn((ev: string, cb: () => void) => { if (ev === 'focus') onFocus = cb; return () => {}; }),
    isFocused: () => n.focused,
    focused: true,
    parentNavigate,
    focus: () => onFocus(),
    retap: ({ prevented = false } = {}) => onTabPress({ defaultPrevented: prevented }),
  };
  return n as unknown as NavSpy;
};

/** A shelf card, found by its title: the nearest ancestor that also holds
 *  the card's scrim, which sits beside the text. */
const shelfCard = (title: string): HTMLElement => {
  let el: HTMLElement | null = screen.getByText(title);
  while (el && !el.querySelector('[data-stub="LinearGradient"]')) el = el.parentElement;
  if (!el) throw new Error(`no shelf card for ${title}`);
  return el;
};

/**
 * The list's own props, as the screen handed them over.
 *
 * jsdom lays nothing out, so a virtualized list never learns which cards
 * are on screen and a real pull gesture does not exist. The screen's
 * handlers for both are still its own code, so they are reached where the
 * screen passes them — on the `SectionList` element carrying its testID —
 * and fed the events a phone would send.
 */
type ListProps = {
  onViewableItemsChanged: (e: { viewableItems: { index: number | null }[] }) => void;
  onScroll: unknown;
  onRefresh: () => void;
  refreshing: boolean;
};
const listProps = (): ListProps => {
  // From the committed tree's root down, because a fiber reached from a
  // DOM node can be the stale half of its pair and carry last render's props.
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
  const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
  const stack: Fiber[] = [host[key].stateNode.current];
  while (stack.length) {
    const f = stack.pop()!;
    const p = f.memoizedProps;
    if (p && typeof p === 'object' && 'sections' in p && p.testID === 'explore-list') return p as unknown as ListProps;
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  throw new Error('no explore-list SectionList in the committed tree');
};
/** The pinned block — the heading, its control and the chips. */
const sectionHeader = (): HTMLElement => {
  // Up from the filter control, which only the section header draws, to
  // the element carrying the row's own bottom padding.
  let el: HTMLElement | null = screen.getByTestId('explore-filter');
  while (el && window.getComputedStyle(el).paddingBottom !== `${FILTER_PAD_BOTTOM}px`) el = el.parentElement;
  if (!el) throw new Error('no pinned chips row in the tree');
  return el;
};

// The web ScrollView throttles its events to `scrollEventThrottle`, so each
// scroll is spaced past it — the tests using this run on fake timers.
/**
 * Report a height for the list header, the way a phone's layout pass
 * would. jsdom lays nothing out, so `onLayout` never fires on its own,
 * and without a header height the screen cannot know when its chips row
 * has reached the top.
 */
const measureHeader = (height: number) => {
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
  const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
  const stack: Fiber[] = [host[key].stateNode.current];
  while (stack.length) {
    const f = stack.pop()!;
    const p = f.memoizedProps;
    if (p && typeof p === 'object' && typeof p.onLayout === 'function' && !('style' in p)) {
      act(() => { (p.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height } } }); });
      return;
    }
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  throw new Error('no measurable list header in the committed tree');
};

const scrollTo = (y: number) => {
  act(() => { vi.advanceTimersByTime(50); });
  const el = screen.getByTestId('explore-list');
  el.scrollTop = y;
  fireEvent.scroll(el);
};
const seeCards = (...idx: (number | null)[]) =>
  act(() => { listProps().onViewableItemsChanged({ viewableItems: idx.map((index) => ({ index })) }); });

const cardNames = () => screen.getAllByTestId(/^place-card-\d+$/).map((el) => el.textContent ?? '');

beforeEach(async () => {
  // The switches back to their shipped positions, so one test turning
  // the credit off cannot leave it off for the rest of the file.
  appFlags.reset();
  state.sheet = { on: false, up: false, setUp: () => {}, height: 440, rise: 0 }; state.sheets = [];
  state.zh = false;
  state.city = { ...hanoi };
  state.cities = null;
  state.index = [];
  state.places = { loading: false, loaded: true, error: null, data: [], reload: () => {} };
  state.cols = { loaded: true, loading: false, data: [] };
  state.highlights = [];
  state.likes = {};
  state.rankLikes = undefined;
  state.myLikes = [];
  state.uid = null;
  state.pending = false;
  state.saved = new Set();
  state.checkins = [];
  state.locationGranted = true;
  state.position = { latitude: 21.0285, longitude: 105.8542 };
  state.taste = null;
  state.sky = null;
  state.ducked = false;
  state.scheme = 'dark';
  mapState.canDrawMap = true;
  await AsyncStorage.removeItem('citycrew.explore.view');
  Object.values(spies).forEach((s) => s.mockClear());
});

describe('the hero', () => {
  it('names the city in the default headline and sub-line', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('Ideas for a night in Hanoi')).toBeTruthy();
    expect(screen.getByText('Browse public collections and places — no account needed.')).toBeTruthy();
    expect(screen.getByText('Explore')).toBeTruthy();
  });

  it('wears the desk’s headline, sub-line and button when the city has them', () => {
    state.city = { ...hanoi, hero_title_en: 'Hanoi after dark', hero_sub_en: 'Lanterns and lakes', hero_cta_en: 'Plan it' };
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('Hanoi after dark')).toBeTruthy();
    expect(screen.getByText('Lanterns and lakes')).toBeTruthy();
    expect(screen.getByText('Plan it')).toBeTruthy();
    expect(screen.queryByText('Ideas for a night in Hanoi')).toBeNull();
  });

  // The desk's Chinese, and where a city has none yet, the English — never
  // a blank hero. The city's name stays as it is in both.
  it('wears the desk’s Chinese, and falls back to English line by line', () => {
    state.zh = true;
    state.city = { ...hanoi, hero_title_en: 'The wind sways the bamboo low', hero_title_zh: '风吹竹枝，低低摇曳', hero_sub_en: 'A folk verse', hero_sub_zh: null };
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('风吹竹枝，低低摇曳')).toBeTruthy();
    expect(screen.getByText('A folk verse')).toBeTruthy();
    expect(screen.getByText('探索')).toBeTruthy();
  });

  // `onTextLayout` never fires in jsdom, which lays nothing out, so the
  // title's own handler is called with the lines a phone reported. What
  // this pins is what the screen does with a measurement; where the break
  // goes is `lib/balance`'s rule and has its own suite.
  describe('its headline, broken so the last line is not one word', () => {
    const verse = 'Mịt mù khói toả ngàn sương';
    const titleProps = () => {
      type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
      const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
      const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
      const stack: Fiber[] = [host[key].stateNode.current];
      while (stack.length) {
        const f = stack.pop()!;
        const p = f.memoizedProps;
        if (p && typeof p === 'object' && p.testID === 'explore-hero-title' && 'onTextLayout' in p) {
          return p as unknown as { onTextLayout: (e: unknown) => void };
        }
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      throw new Error('no hero title in the committed tree');
    };
    const measure = (...lines: string[]) => act(() => {
      titleProps().onTextLayout({ nativeEvent: { lines: lines.map((text) => ({ text })) } });
    });
    const drawn = () => screen.getByTestId('explore-hero-title').textContent;
    const open = () => {
      state.city = { ...hanoi, hero_title_en: verse };
      state.places.data = [place('a')];
      return render(<ExploreScreen navigation={nav()} />);
    };

    it('wraps by itself first, then moves the break to the caesura', () => {
      open();
      expect(drawn()).toBe(verse);
      measure('Mịt mù khói toả ngàn ', 'sương');
      expect(drawn()).toBe('Mịt mù khói toả\nngàn sương');
    });

    it('leaves a headline that fits one line as it is', () => {
      open();
      measure(verse);
      expect(drawn()).toBe(verse);
    });

    // Balancing is for two lines. A headline that already needs three,
    // at a large text size, is not rearranged on a guess.
    it('leaves a headline that wraps to three lines as it is', () => {
      open();
      measure('Mịt mù khói ', 'toả ngàn ', 'sương');
      expect(drawn()).toBe(verse);
    });

    // Even one whose first line holds most of it, as when a long word is
    // split across the last two: that is not a two-line headline.
    it('leaves three lines alone whatever the first one holds', () => {
      open();
      measure('Mịt mù khói toả ngàn ', 'sư', 'ơng');
      expect(drawn()).toBe(verse);
    });

    // A larger text size than the characters allowed for: three lines is
    // worse than a lone word, so the natural wrap comes back, and stays.
    it('gives the break up if it drew three lines, and does not try again', () => {
      open();
      measure('Mịt mù khói toả ngàn ', 'sương');
      measure('Mịt mù khói ', 'toả ', 'ngàn sương');
      expect(drawn()).toBe(verse);
      measure('Mịt mù khói toả ngàn ', 'sương');
      expect(drawn()).toBe(verse);
    });

    it('keeps the break once it has drawn two lines', () => {
      open();
      measure('Mịt mù khói toả ngàn ', 'sương');
      measure('Mịt mù khói toả', 'ngàn sương');
      expect(drawn()).toBe('Mịt mù khói toả\nngàn sương');
    });

    // The answer belongs to the text it was worked out for.
    it('measures afresh when the headline changes', () => {
      const view = open();
      measure('Mịt mù khói toả ngàn ', 'sương');
      state.city = { ...hanoi, hero_title_en: 'Bốn mùa trong một ngày' };
      view.rerender(<ExploreScreen navigation={nav()} />);
      expect(drawn()).toBe('Bốn mùa trong một ngày');
      measure('Bốn mùa trong một ', 'ngày');
      expect(drawn()).toBe('Bốn mùa trong\nmột ngày');
    });
  });

  it('says "the city" and hides the city chip before a city resolves', () => {
    state.city = null;
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('Ideas for a night in the city')).toBeTruthy();
    expect(screen.queryByTestId('explore-city')).toBeNull();
  });

  it('opens and closes the city switcher from the chip', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const chip = screen.getByTestId('explore-city');
    expect(chip.getAttribute('aria-label')).toBe('Choose a city');
    expect(within(chip).getByText('Hanoi')).toBeTruthy();
    expect(screen.queryByText('close-city-sheet')).toBeNull();
    fireEvent.click(chip);
    fireEvent.click(screen.getByText('close-city-sheet'));
    expect(screen.queryByText('close-city-sheet')).toBeNull();
  });

  it('shows the temperature once the sky has arrived', () => {
    state.sky = { icon: 'sunny', temp: 31, gold: true };
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('31°')).toBeTruthy();
  });

  it('shows no temperature while the sky is unknown', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByText(/°$/)).toBeNull();
  });

  it('opens Search from the search disc', () => {
    state.places.data = [place('a')];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    const search = screen.getByTestId('explore-search');
    expect(search.getAttribute('aria-label')).toBe('Search');
    fireEvent.click(search);
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
  });

  it('sends the button to the planner in the Ideas tab', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByText('Explore'));
    expect(spies.goTo).toHaveBeenCalledWith('Ideas', { screen: 'IdeasHome' });
  });
});

describe('the hero photograph', () => {
  const heroSrc = () => document.querySelector('img')?.getAttribute('src');

  it('uses the city’s pinned place when it has a photo', () => {
    state.city = { ...hanoi, hero_place_slug: 'pinned' };
    state.places.data = [
      place('views', { is_featured: true, vibe_tags: ['views'], place_photos: [photo('views.jpg')] }),
      place('pinned', { place_photos: [photo('pinned.jpg')] }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(heroSrc()).toBe('pinned.jpg');
  });

  // The city's own cover, and the whole reason it exists: `hero_place_slug`
  // can only ever offer a photograph of a shop, which is no way to
  // illustrate a line about a whole town.
  it('puts the city’s own cover in front of the pinned place', () => {
    state.city = {
      ...hanoi,
      hero_place_slug: 'pinned',
      hero_photo_uri: 'city.jpg',
      hero_photo_credit: '@studio',
    };
    state.places.data = [place('pinned', { place_photos: [photo('pinned.jpg')] })];
    render(<ExploreScreen navigation={nav()} />);
    expect(heroSrc()).toBe('city.jpg');
  });

  it('never renders a city cover source during flag hydration or later updates', () => {
    state.city = {
      ...hanoi, name: 'Hải Phòng', hero_photo_uri: 'city.jpg',
      hero_photo_credit: '@studio', hero_photo_credit_uri: 'https://example.test/studio',
    };
    state.places.data = [place('a', { place_photos: [photo('a.jpg')] })];
    // The default is true before the server responds. That first frame was
    // the flash; checking only the eventual false value would miss it.
    expect(appFlags.get('photo_attribution')).toBe(true);
    render(<ExploreScreen navigation={nav()} />);
    const hidden = () => {
      expect(heroSrc()).toBe('city.jpg');
      expect(screen.queryByText('@studio')).toBeNull();
      expect(screen.queryByRole('link', { name: /studio/ })).toBeNull();
    };
    hidden();
    act(() => appFlags.set('photo_attribution', false)); hidden();
    act(() => appFlags.set('photo_attribution', true)); hidden();
  });

  it('falls back to the pinned place once the cover is removed', () => {
    state.city = { ...hanoi, hero_place_slug: 'pinned', hero_photo_uri: null, hero_photo_credit: null };
    state.places.data = [place('pinned', { place_photos: [photo('pinned.jpg')] })];
    render(<ExploreScreen navigation={nav()} />);
    expect(heroSrc()).toBe('pinned.jpg');
  });

  it('falls through a pinned slug that matches nothing to a featured views place', () => {
    state.city = { ...hanoi, hero_place_slug: 'gone' };
    state.places.data = [
      place('plain', { place_photos: [photo('plain.jpg')] }),
      place('feat', { is_featured: true, place_photos: [photo('feat.jpg')] }),
      place('night', { is_featured: true, vibe_tags: ['nightlife'], place_photos: [photo('night.jpg')] }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(heroSrc()).toBe('night.jpg');
  });

  it('prefers any featured photo over an unfeatured one', () => {
    state.places.data = [
      place('plain', { place_photos: [photo('plain.jpg')] }),
      place('feat', { is_featured: true, place_photos: [photo('feat.jpg')] }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(heroSrc()).toBe('feat.jpg');
  });

  it('never picks a featured place with no photograph', () => {
    state.places.data = [
      place('bare', { is_featured: true, vibe_tags: ['views'] }),
      place('plain', { place_photos: [photo('plain.jpg')] }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(heroSrc()).toBe('plain.jpg');
  });
});

describe('loading and failure', () => {
  it('holds skeletons, not the list, until the catalog has loaded', () => {
    state.places = { ...state.places, loading: true, loaded: false };
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByTestId('explore-list')).toBeNull();
    expect(screen.queryByText('Places')).toBeNull();
    expect(spies.settle).not.toHaveBeenCalled();
  });

  it('tells the launch the content has landed once it loads', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(spies.mark).toHaveBeenCalledWith('explore:mounted');
    expect(spies.mark).toHaveBeenCalledWith('explore:content');
    expect(spies.settle).toHaveBeenCalledOnce();
  });

  it('files the startup report ten seconds after content, not before', () => {
    vi.useFakeTimers();
    try {
      state.places.data = [place('a')];
      render(<ExploreScreen navigation={nav()} />);
      act(() => { vi.advanceTimersByTime(9_999); });
      expect(spies.reportStartup).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(1); });
      expect(spies.reportStartup).toHaveBeenCalledOnce();
      expect(spies.reportStartup.mock.calls[0][1]).toMatchObject({ isDev: false });
    } finally {
      vi.useRealTimers();
    }
  });

  // Nothing in hand: the failure is the body, in the app's words rather
  // than the server's, with the one control that can change anything.
  it('names the failure and offers to try again when there is nothing to show', () => {
    state.places = { ...state.places, error: 'The Internet connection appears to be offline. (at ExpoModulesCore/Promise.swift:56)', data: [] };
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByTestId('explore-load-fail')).toBeTruthy();
    expect(screen.getByText('You’re offline.')).toBeTruthy();
    expect(screen.queryByText(/Swift|Promise/)).toBeNull();
    expect(screen.queryByTestId('explore-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(spies.reload).toHaveBeenCalledOnce();
  });

  // The screenshot that started this: "JWT expired" on an empty screen,
  // with a whole catalog in the cache behind it. A failed refresh must not
  // make the screen forget what it knows — the list stays, and the
  // failure is a line above it.
  it('keeps the list and says the refresh failed above it', () => {
    state.places = { ...state.places, error: 'JWT expired', data: [place('a')] };
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByTestId('explore-list')).toBeTruthy();
    expect(screen.getByTestId('explore-load-banner')).toBeTruthy();
    expect(screen.getByText(/signing you back in/)).toBeTruthy();
    expect(screen.queryByText(/JWT/)).toBeNull();
    expect(screen.queryByTestId('explore-load-fail')).toBeNull();
  });
});

describe('offline recovery on Explore', () => {
  const key = cacheKey('places', 'hanoi', null);
  const Places = React.createContext<ReturnType<typeof usePlacesQuery> | null>(null);

  // Share one live query between Explore and its collection shelf, just as
  // CatalogProvider does. Other catalog reads keep their screen fixtures.
  function GuestExplore({ navigation }: { navigation: Nav }) {
    const places = usePlacesQuery(null);
    return <Places.Provider value={places}><ExploreScreen navigation={navigation} /></Places.Provider>;
  }

  afterEach(async () => {
    vi.restoreAllMocks();
    await AsyncStorage.removeItem(key);
  });

  it.each([
    { launch: 'without cached places', cached: false },
    { launch: 'with cached places', cached: true },
  ])('recovers $launch and opens the refreshed place', async ({ cached }) => {
    if (cached) await AsyncStorage.setItem(key, packCache([place('previous')], Date.now()));
    vi.spyOn(catalog, 'usePlaces').mockImplementation(function useTestPlaces() {
      return React.useContext(Places)!;
    });
    const fetchPlaces = vi.spyOn(placesApi, 'fetchPlaces')
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce([place('recovered')]);
    const navigation = nav();
    render(<GuestExplore navigation={navigation} />);

    const failure = await screen.findByTestId(cached ? 'explore-load-banner' : 'explore-load-fail');
    expect(within(failure).getByText(/You’re offline/)).toBeTruthy();
    if (cached) {
      expect(cardNames()).toHaveLength(1);
      expect(cardNames()[0]).toContain('Place previous');
    } else {
      expect(screen.queryByTestId('explore-list')).toBeNull();
    }
    expect(fetchPlaces).toHaveBeenCalledTimes(1);
    fireEvent.click(within(failure).getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.getByTestId('place-card-0').textContent).toContain('Place recovered'));
    expect(cardNames()).toHaveLength(1);
    expect(screen.queryByTestId('explore-load-banner')).toBeNull();
    expect(screen.queryByTestId('explore-load-fail')).toBeNull();
    expect(fetchPlaces).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTestId('place-card-0'));
    expect(navigation.navigate).toHaveBeenCalledWith('PlaceDetail', { slug: 'recovered' });
  });
});

describe('the places list', () => {
  it('orders the list best-rated first', () => {
    state.places.data = [
      place('low', { rating: 3.9, rating_count: 500 } as Partial<Place>),
      place('none'),
      place('high', { rating: 4.9, rating_count: 500 } as Partial<Place>),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(cardNames().map((n) => n.match(/Place (\w+)/)?.[1])).toEqual(['high', 'low', 'none']);
  });

  it('lets the reader’s taste lift a place among equals', () => {
    state.taste = { affinity: (p) => (p.slug === 'zeta' ? 1 : 0) };
    state.places.data = [place('alpha'), place('zeta')];
    render(<ExploreScreen navigation={nav()} />);
    expect(cardNames()[0]).toContain('Place zeta');
  });

  // A bookmark tapped redraws the screen: the reader's taste moves with
  // their lists and the order is cut from it. Each card used to be handed a
  // fresh `onPress` on every redraw, so all of them drew again to change one
  // bookmark — measured here as five of five before `ExploreCard` (owner,
  // 30 Oct 2026). Now a card whose place, figures and position are the
  // same is left as it was; its fill is its own subscription.
  it('leaves the cards alone when the screen redraws without changing them', () => {
    state.places.data = ['a', 'b', 'c', 'd', 'e'].map((slug) => place(slug));
    const navigation = nav();
    const view = render(<ExploreScreen navigation={navigation} />);
    cardDraws.clear();
    // A new taste with the same verdicts: what a save hands the screen.
    state.taste = { affinity: () => 0 };
    view.rerender(<ExploreScreen navigation={navigation} />);
    expect([...cardDraws.values()].reduce((a, b) => a + b, 0)).toBe(0);
  });

  // Each card scrolled past moves the topmost one on screen, and the
  // screen draws again; the photograph and the shelf above used to draw
  // with it every time (owner, 30 Oct 2026).
  it('leaves the photograph and the shelf alone as the cards go by', () => {
    state.places.data = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((slug) => place(slug));
    const navigation = nav();
    const view = render(<ExploreScreen navigation={navigation} />);
    expect(topDraws.hero).toBeGreaterThan(0);
    expect(topDraws.shelf).toBeGreaterThan(0);
    const scroll = listProps().onScroll;
    Object.assign(topDraws, { hero: 0, shelf: 0 });
    seeCards(3, 4);
    seeCards(6, 7);
    state.taste = { affinity: () => 0 };
    view.rerender(<ExploreScreen navigation={navigation} />);
    expect(topDraws).toEqual({ hero: 0, shelf: 0 });
    // And the list keeps the one scroll event it was given: a new one on
    // every redraw is detached and attached again on the native side.
    expect(listProps().onScroll).toBe(scroll);
  });

  it('draws the cards again when their place has changed', () => {
    state.places.data = ['a', 'b'].map((slug) => place(slug));
    const navigation = nav();
    const view = render(<ExploreScreen navigation={navigation} />);
    cardDraws.clear();
    state.places.data = [place('a', { rating: 4.1 } as Partial<Place>), state.places.data[1]];
    view.rerender(<ExploreScreen navigation={navigation} />);
    expect(cardDraws.get('a')).toBe(1);
    expect(cardDraws.get('b') ?? 0).toBe(0);
  });

  it('opens a place’s detail from its card', () => {
    state.places.data = [place('bun-cha')];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    fireEvent.click(within(screen.getByTestId('place-card-0')).getByText('Place bun-cha'));
    expect(navigation.navigate).toHaveBeenCalledWith('PlaceDetail', { slug: 'bun-cha' });
  });

  it('ends in the add-a-place row, which opens AddPlace', () => {
    state.places.data = [place('a')];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    expect(screen.getByText('Search by name or address')).toBeTruthy();
    fireEvent.click(screen.getByText('Add a new place'));
    expect(navigation.navigate).toHaveBeenCalledWith('AddPlace');
  });

  it('says there is nothing here when the city has no places, and still offers to add one', () => {
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('Nothing here yet.')).toBeTruthy();
    expect(screen.getByText('Add a new place')).toBeTruthy();
  });

  it('does not say "nothing here" over a list with places in it', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
  });
});

describe('the category filter', () => {
  // By role: every card now names its kind too, so the word alone finds
  // the chip and each card that says it.
  const chip = (name: string) => screen.getByRole('button', { name });
  const noChip = (name: string) => screen.queryByRole('button', { name });
  const mixed = () => [
    place('cafe1', { categories: ['cafes'] }),
    // Derived from its vibe rather than stored — the older rows' path.
    place('bar1', { vibe_tags: ['food_tour'] }),
    place('cafe2', { categories: ['cafes'] }),
  ];

  const on = (name: string) => chip(name).getAttribute('aria-selected') === 'true';

  // "All" first, and underlined while nothing is chosen: out on 15 Oct
  // 2026 when it was a chip, back on 25 Oct as a word in the row.
  it('offers All, then only the categories this city has, in taxonomy order, none chosen', () => {
    state.places.data = [place('bar1', { categories: ['nightlife'] }), place('cafe1', { categories: ['cafes'] })];
    render(<ExploreScreen navigation={nav()} />);
    expect(on('All')).toBe(true);
    expect(chip('All').compareDocumentPosition(chip('Cafés')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const cafes = chip('Cafés');
    const night = chip('Nightlife');
    expect(cafes.compareDocumentPosition(night) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(noChip('Eats')).toBeNull();
    expect(on('Cafés') || on('Nightlife')).toBe(false);
    expect(cardNames()).toHaveLength(2);
  });

  // One at a time (owner, 24 Oct 2026): another kind moves to it rather
  // than widening, and the chosen one tapped again lets go.
  it('narrows to one category, moves to another, and lets go on a second tap', () => {
    state.places.data = mixed();
    render(<ExploreScreen navigation={nav()} />);
    expect(cardNames()).toHaveLength(3);
    fireEvent.click(chip('Cafés'));
    expect(on('Cafés')).toBe(true);
    expect(cardNames().every((n) => n.includes('cafe'))).toBe(true);
    expect(cardNames()).toHaveLength(2);
    fireEvent.click(chip('Eats'));
    expect(on('Eats')).toBe(true);
    expect(on('Cafés')).toBe(false);
    expect(cardNames()).toHaveLength(1);
    expect(cardNames()[0]).toContain('Place bar1');
    fireEvent.click(chip('Eats'));
    expect(on('Eats')).toBe(false);
    expect(on('All')).toBe(true);
    expect(cardNames()).toHaveLength(3);
    // All is the way back too.
    fireEvent.click(chip('Cafés'));
    fireEvent.click(chip('All'));
    expect(on('All')).toBe(true);
    expect(on('Cafés')).toBe(false);
    expect(cardNames()).toHaveLength(3);
  });

  // A city switch retires a chosen kind its places do not have.
  it('lets go of a chosen kind a city switch retires, and keeps one it still has', () => {
    state.places.data = mixed();
    const { rerender } = render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(chip('Eats'));
    state.places.data = [
      place('cafe9', { categories: ['cafes'] }),
      place('cafe8', { categories: ['cafes'] }),
      place('park', { categories: ['nature'] }),
    ];
    rerender(<ExploreScreen navigation={nav()} />);
    expect(noChip('Eats')).toBeNull();
    expect(on('Cafés') || on('Nature')).toBe(false);
    expect(cardNames()).toHaveLength(3);
    fireEvent.click(chip('Cafés'));
    state.places.data = [place('cafe7', { categories: ['cafes'] }), place('bar7', { categories: ['nightlife'] })];
    rerender(<ExploreScreen navigation={nav()} />);
    expect(on('Cafés')).toBe(true);
    expect(cardNames()).toHaveLength(1);
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
  });

  // Underlined, not chipped (owner, 24 Oct 2026): the row is
  // `UnderlineChoice`, whose cut and fade are tested with it in
  // `components/ui`. Here: that Explore draws it, and draws no fade over
  // a row it has not yet measured.
  it('draws the kinds as an underlined row', () => {
    state.places.data = mixed();
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByTestId('explore-kinds')).toBeTruthy();
    expect(screen.getByTestId('explore-kinds-scroll')).toBeTruthy();
    expect(screen.queryByTestId('explore-kinds-fade')).toBeNull();
  });
});

// The card's pill follows the pin's rule: under a kind it names the kind,
// so the row, the pins and the cards say one thing.
describe('the card under a chip', () => {
  it('names the chosen kind it answers to rather than what the place is most', () => {
    state.places.data = [place('work1', { categories: ['cafes', 'focus', 'eats'] })];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByTestId('place-card-0-kind').textContent).toBe('Cafés+2');
    fireEvent.click(screen.getByRole('button', { name: 'Eats' }));
    expect(screen.getByTestId('place-card-0-kind').textContent).toBe('Eats+2');
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    expect(screen.getByTestId('place-card-0-kind').textContent).toBe('Focus+2');
    fireEvent.click(screen.getByRole('button', { name: 'Focus' }));
    expect(screen.getByTestId('place-card-0-kind').textContent).toBe('Cafés+2');
  });
});

describe('sort and filter', () => {
  it('opens beside the Places heading and applies rating order', async () => {
    state.places.data = [
      place('low', { rating: 3.8 }),
      place('high', { rating: 4.9 }),
      place('none'),
    ];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    expect(screen.getByText('Sort & filter')).toBeTruthy();
    fireEvent.click(screen.getByText('Top rated'));
    await act(async () => { fireEvent.click(screen.getByText('Show 3 places')); });
    expect(cardNames().map((n) => n.match(/Place (\w+)/)?.[1])).toEqual(['high', 'low', 'none']);
  });

  it('filters known opening status and excludes places with unknown hours', async () => {
    state.places.data = [
      place('open', { opening_hours: week('Open 24 hours') }),
      place('closed', { opening_hours: week('Closed') }),
      place('unknown'),
    ];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Open now'));
    await act(async () => { fireEvent.click(screen.getByText('Show 1 place')); });
    expect(cardNames()).toHaveLength(1);
    expect(cardNames()[0]).toContain('Place open');
  });

  // Each place is read on its own city's clock, not the chosen city's
  // and not Vietnam's: two places with the same hours, 3 PM to 10 PM, at
  // 06:56Z — 16:56 in Melbourne, open; 13:56 in Hanoi, shut.
  it('reads Open now on each place’s own city clock', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-09-22T06:56:00Z'));
      state.cities = [
        { id: 'hanoi', short_en: 'Hanoi', tz: 'Asia/Ho_Chi_Minh' },
        { id: 'melbourne', short_en: 'Melbourne', tz: 'Australia/Melbourne' },
      ];
      state.places.data = [
        place('kumo', { city_id: 'melbourne', opening_hours: week('3:00 – 10:00 PM') }),
        place('twin', { city_id: 'hanoi', opening_hours: week('3:00 – 10:00 PM') }),
      ];
      render(<ExploreScreen navigation={nav()} />);
      fireEvent.click(screen.getByTestId('explore-filter'));
      fireEvent.click(screen.getByText('Open now'));
      await act(async () => { fireEvent.click(screen.getByText('Show 1 place')); });
      expect(cardNames()).toHaveLength(1);
      expect(cardNames()[0]).toContain('Place kumo');
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks a guest to sign in when Bookmarked only is tapped', async () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Bookmarked only'));
    await waitFor(() => expect(spies.askToSignIn).toHaveBeenCalledOnce());
    // Not the frame's timestamp, which is what a bare
    // `requestAnimationFrame(askToSignIn)` would have handed it.
    expect(spies.askToSignIn).toHaveBeenCalledWith('saved');
  });

  // UX-01: the guest's rows open sign-in, so they are announced as the
  // buttons they are — not as checkboxes marked disabled, which told a
  // VoiceOver reader not to try the one thing that works, and not as
  // "unchecked", since a guest has no box to tick.
  it('announces a guest\'s saved and visited rows as buttons that sign in, not disabled checkboxes', () => {
    appFlags.set('place_checkin', true);
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    for (const [id, name] of [['filter-saved', 'Bookmarked only, sign in'], ['filter-visited', 'Visited only, sign in']]) {
      const row = screen.getByTestId(id);
      expect(row).toBe(screen.getByRole('button', { name }));
      expect(row.getAttribute('aria-checked')).toBeNull();
    }
    expect(screen.queryByRole('checkbox')).toBeNull();
    // `disabled` never reaches the DOM — react-native-web drops
    // `accessibilityState` and Pressable's `aria-disabled` alike — so
    // the props are read before they get there. This is the half of the
    // bug VoiceOver spoke ("dimmed") and the render cannot show.
    const guest = switchOrDoor(false, false, 'Bookmarked only', 'Bookmarked only, sign in', 'why');
    expect(guest).not.toHaveProperty('accessibilityState');
    expect(guest).not.toHaveProperty('aria-disabled');
  });

  it('announces a signed-in reader\'s saved and visited rows as checkboxes that say whether they are ticked', () => {
    appFlags.set('place_checkin', true);
    state.uid = 'u1';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    for (const name of ['Bookmarked only', 'Visited only']) {
      const row = screen.getByRole('checkbox', { name, checked: false });
      fireEvent.click(row);
      expect(screen.getByRole('checkbox', { name, checked: true })).toBe(row);
    }
  });

  // The fourth question, behind the same flag as the Check-in pill: a
  // filter on a thing nobody on this build can do is a question with
  // one answer.
  it('shows no Visited only row while check-in is off', () => {
    state.uid = 'u1';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    expect(screen.queryByText('Visited only')).toBeNull();
    expect(screen.queryByTestId('filter-visited')).toBeNull();
  });

  // The saved set reaches the screen only while something asks it — the
  // sheet open and counting, or the filter applied (owner, 30 Oct 2026) —
  // so both have to see it: the count before Show, the list after.
  it('keeps only the places the reader bookmarked, counted in the sheet and kept once it shuts', async () => {
    state.uid = 'u1';
    state.saved = new Set(['b']);
    state.places.data = [place('a'), place('b'), place('c')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bookmarked only' }));
    await act(async () => { fireEvent.click(screen.getByText('Show 1 place')); });
    expect(cardNames().map((n) => n.match(/Place (\w+)/)?.[1])).toEqual(['b']);
  });

  it('keeps only the places the reader checked in at, and counts the filter', async () => {
    appFlags.set('place_checkin', true);
    state.uid = 'u1';
    state.checkins = [{ id: 'k1', place_slug: 'b', city_id: 'hanoi', at: '2026-10-01T03:00:00Z' }];
    state.places.data = [place('a'), place('b'), place('c')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    const row = screen.getByRole('checkbox', { name: 'Visited only' });
    expect(row.querySelector('[data-icon="checkmark-circle-outline"]')).toBeTruthy();
    fireEvent.click(row);
    expect(row.querySelector('[data-icon="checkmark-circle"]')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByText('Show 1 place')); });
    expect(cardNames().map((n) => n.match(/Place (\w+)/)?.[1])).toEqual(['b']);
    expect(screen.getByRole('button', { name: 'Filter and sort places, 1 applied' })).toBeTruthy();
  });

  it('asks a guest to sign in when Visited only is tapped', async () => {
    appFlags.set('place_checkin', true);
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Visited only'));
    await waitFor(() => expect(spies.askToSignIn).toHaveBeenCalledOnce());
    expect(spies.askToSignIn).toHaveBeenCalledWith('saved');
  });

  // Distance is the one control that can fail, and it fails in two
  // different places: the permission, and the fix itself. Both are
  // answered inside the sheet rather than by closing it — the reader
  // asked for an order and has not got one, so the sheet stays open with
  // the reason and the choice still in it.
  it('says why distance is unavailable when location is refused, and keeps the sheet open', async () => {
    state.locationGranted = false;
    state.places.data = [place('a'), place('b')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Nearest'));
    await act(async () => { fireEvent.click(screen.getByText('Show 2 places')); });
    expect(screen.getByText('Allow location access to sort places by distance.')).toBeTruthy();
    expect(screen.getByText('Sort & filter')).toBeTruthy();
  });

  it('says so when the location is allowed but cannot be read', async () => {
    spies.getLastKnownPositionAsync.mockResolvedValueOnce(null);
    spies.getCurrentPositionAsync.mockRejectedValueOnce(new Error('no fix'));
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Nearest'));
    await act(async () => { fireEvent.click(screen.getByText('Show 1 place')); });
    expect(screen.getByText("Couldn't read your location. Try again in a moment.")).toBeTruthy();
  });

  it('requests location only when Distance is applied and sorts nearest first', async () => {
    state.places.data = [
      place('far', { lat: 21.1, lng: 105.9 }),
      place('near', { lat: 21.029, lng: 105.854 }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(spies.getForegroundPermissionsAsync).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Nearest'));
    await act(async () => { fireEvent.click(screen.getByText('Show 2 places')); });
    expect(spies.getForegroundPermissionsAsync).toHaveBeenCalledOnce();
    expect(cardNames()[0]).toContain('Place near');
  });

  // The order's evidence: under "Nearest first" every card says how far,
  // from the fix the sort was made with. Nothing says it under any other
  // sort, position or no position — a figure that did not decide the
  // order would be a figure to argue with.
  it('prints the distance on each card under Nearest first, and nowhere else', async () => {
    state.locationGranted = true;
    state.places.data = [
      place('far', { lat: 21.1, lng: 105.9 }),   // ~9.3 km from the fix
      place('near', { lat: 21.029, lng: 105.854 }), // ~60 m
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByText(/\d (m|km)$/)).toBeNull();
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Nearest'));
    await act(async () => { fireEvent.click(screen.getByText('Show 2 places')); });
    const first = screen.getByTestId('place-card-0').textContent ?? '';
    const second = screen.getByTestId('place-card-1').textContent ?? '';
    expect(first).toMatch(/Place near.*50 m\b/);
    expect(second).toMatch(/Place far.*9\.3 km\b/);
    // Back to Recommended: the fix is still held, the figures go.
    fireEvent.click(screen.getByTestId('explore-filter'));
    fireEvent.click(screen.getByText('Recommended'));
    await act(async () => { fireEvent.click(screen.getByText('Show 2 places')); });
    expect(screen.queryByText(/\d (m|km)$/)).toBeNull();
  });
});

// The pinned chips row is drawn over the Places heading: its top padding
// is FILTER_PAD plus the safe-area inset, the heading is pulled up into
// that padding, and a sticky section header stacks above the list's own
// header. So the row must not take touches itself — underneath it is the
// sort button, and a plain View takes a touch anywhere inside it,
// padding included. This is that rule, and it is the bug it was written
// for: every tap on the sort control was eaten here.
describe('the pinned chips row', () => {
  // The control lives inside the pinned block, and that is the fix rather
  // than a detail of it.
  //
  // It used to sit in the list's own header, with this row pulled up over
  // it so the 72pt of padding the row carries for its pinned life would
  // not read as a gap. A sticky section header takes every touch landing
  // in its box, padding included — measured on a device: a real tap never
  // reached the control's `onPressIn`, and the same tap worked the moment
  // the overlap went. No `pointerEvents` fixes it, as a prop or as a
  // style, because React Native hoists this row's style onto a wrapper of
  // its own; both were tried on a device and neither worked.
  //
  // So what has to stay true is structural: the control renders inside
  // the section header, where nothing covers it. jsdom lays nothing out,
  // so it cannot be asked whether one box is over another — but it can be
  // asked which block the control belongs to, and that is the invariant
  // the device proved.
  it('keeps the control inside the pinned block, where nothing covers it', () => {
    state.places.data = [place('p1')];
    render(<ExploreScreen navigation={nav()} />);
    const header = sectionHeader();
    expect(within(header).getByTestId('explore-filter')).toBeTruthy();
    expect(within(header).getByText('Places')).toBeTruthy();
    // And the scope is real: the hero is on the same screen and not in here.
    expect(within(header).queryByText('Explore')).toBeNull();
  });

  // The heading and its control stay on screen while the list scrolls
  // under them — which is the whole reason they were put in this block.
  //
  // They are drawn twice to manage it: the copy in the list scrolls away
  // like anything else, and a second copy over the screen takes over at
  // the moment the first would slide under the clock. A sticky section
  // header cannot do this job — pinned it needs the clock's clearance
  // above it, and at rest that clearance has nowhere to be but a 72pt
  // gap, which is what it cost when it was tried.
  it('keeps the heading and its control on screen once the list scrolls past them', () => {
    vi.useFakeTimers();
    try {
      state.places.data = [place('p1'), place('p2')];
      render(<ExploreScreen navigation={nav()} />);
      measureHeader(400);

      // At the top there is one of each, and no bar over the screen.
      expect(screen.queryByTestId('explore-pinned-bar')).toBeNull();
      expect(screen.getByTestId('explore-filter')).toBeTruthy();

      scrollTo(500);
      const over = screen.getByTestId('explore-pinned-bar');
      expect(within(over).getByText('Places')).toBeTruthy();
      expect(within(over).getByTestId('explore-filter-pinned')).toBeTruthy();

      scrollTo(0);
      expect(screen.queryByTestId('explore-pinned-bar')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens the sort sheet from the control beside the heading', () => {
    state.places.data = [place('p1')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByText('Sort & filter')).toBeNull();
    fireEvent.click(screen.getByTestId('explore-filter'));
    expect(screen.getByText('Sort & filter')).toBeTruthy();
  });
});

describe('the view switch', () => {
  it('starts on the list, and offers the map beside the heading', () => {
    state.places.data = [place('p1')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByTestId('explore-list')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Map' })).toBeTruthy();
    expect(screen.queryByTestId('places-map')).toBeNull();
  });

  // The map itself arrives in the next task; what this one owns is the
  // choice and its memory — so this test asks only what the switch wrote.
  it('remembers the choice', async () => {
    state.places.data = [place('p1')];
    render(<ExploreScreen navigation={nav()} />);
    // Let the mount-time storage read settle before tapping: its `.then`
    // is a microtask, and inside the click's `act` it would land *after*
    // the tap and put the list back.
    await act(async () => {});
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
    // Kept under the map, not taken down — and not there to be read.
    expect(screen.getByTestId('explore-list-keep').getAttribute('aria-hidden')).toBe('true');
    expect(await AsyncStorage.getItem('citycrew.explore.view')).toBe('map');
  });

  // No map in this binary — Expo Go on an iPhone, a build without the
  // key — means no switch: a control that leads to a blank is worse than
  // no control.
  it('offers no switch where the binary cannot draw a map', () => {
    mapState.canDrawMap = false;
    state.places.data = [place('p1')];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByRole('button', { name: 'Map' })).toBeNull();
  });
});

describe('the map', () => {
  beforeEach(async () => { await AsyncStorage.setItem('citycrew.explore.view', 'map'); });
  // What the map itself shows: the list is kept underneath it (owner, 25
  // Nov 2026), with the same words on it.
  const onMap = () => within(screen.getByTestId('explore-map'));

  it('opens on the map when that is what was remembered', async () => {
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    // Whatever was drawn before the remembered view was read stays
    // underneath, out of reach and unread.
    expect(screen.getByTestId('explore-list-keep').getAttribute('aria-hidden')).toBe('true');
    expect(propsWhere((p) => p.testID === 'explore-list-keep').pointerEvents).toBe('none');
  });

  // The remembered view read before the places came: nothing was ever
  // drawn under the map, and nothing is built there for it.
  it('builds no list under a map it was never seen from behind', async () => {
    state.places = { ...state.places, loading: true, loaded: false };
    const r = render(<ExploreScreen navigation={nav()} />);
    await act(async () => {});
    state.places = { ...state.places, loading: false, loaded: true, data: [place('p1', { lat: 21, lng: 105 })] };
    r.rerender(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(screen.queryByTestId('explore-list-keep')).toBeNull();
    // Asked for, it is built, and takes touches.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'List' })); });
    expect(propsWhere((p) => p.testID === 'explore-list-keep').pointerEvents).toBe('auto');
    expect(screen.getByTestId('explore-list-keep').getAttribute('aria-hidden')).toBeNull();
  });

  // Owner's recording, 25 Nov 2026: back from the map the list was at
  // its top, and the bar that had pinned was gone with it.
  it('comes back to the list where it was left, its bar still pinned', async () => {
    await AsyncStorage.setItem('citycrew.explore.view', 'list');
    state.places.data = [place('p1', { lat: 21, lng: 105 }), place('p2', { lat: 21.1, lng: 105.1 })];
    render(<ExploreScreen navigation={nav()} />);
    await act(async () => {});
    vi.useFakeTimers();
    try {
      measureHeader(400);
      scrollTo(500);
      expect(screen.getByTestId('explore-pinned-bar')).toBeTruthy();
      const list = screen.getByTestId('explore-list');
      await act(async () => { fireEvent.click(within(screen.getByTestId('explore-pinned-bar')).getByRole('button', { name: 'Map' })); });
      expect(screen.getByTestId('places-map')).toBeTruthy();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'List' })); });
      // The same list, not one built again; still down the page.
      expect(screen.getByTestId('explore-list')).toBe(list);
      expect(list.scrollTop).toBe(500);
      expect(screen.getByTestId('explore-pinned-bar')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // Owner's recording, 8 Dec 2026: asked for mid-page, the map came up
  // with its heading at the top while the list's stood half way down —
  // a jump inside a hundred-millisecond fade.
  describe('asked for from part-way down the list', () => {
    const listScroll = () => {
      const ref = spies.useScrollToTop.mock.calls.at(-1)?.[0] as { current: { getScrollResponder: () => unknown } };
      const scroll = vi.fn();
      vi.spyOn(ref.current, 'getScrollResponder').mockReturnValue({ scrollTo: scroll });
      return scroll;
    };
    let drawn: ReturnType<typeof render>;
    const open = async (at: number) => {
      await AsyncStorage.setItem('citycrew.explore.view', 'list');
      state.places.data = [place('p1', { lat: 21, lng: 105 }), place('p2', { lat: 21.1, lng: 105.1 })];
      drawn = render(<ExploreScreen navigation={nav()} />);
      await act(async () => {});
      vi.useFakeTimers();
      measureHeader(400);
      scrollTo(at);
      return listScroll();
    };
    afterEach(() => { vi.useRealTimers(); motion.still = false; });

    it('slides the list’s own heading up under the clock first, and only then brings the map', async () => {
      const scroll = await open(120);
      expect(screen.queryByTestId('explore-pinned-bar')).toBeNull();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
      // To where the heading pins, and moving: not to the top, not at once.
      expect(scroll).toHaveBeenCalledTimes(1);
      const [{ y, animated }] = scroll.mock.calls[0] as [{ y: number; animated: boolean }];
      expect(animated).toBe(true);
      expect(y).toBeGreaterThan(120);
      expect(screen.queryByTestId('explore-map')).toBeNull();
      await act(async () => { vi.advanceTimersByTime(SLIDE_MS - 1); });
      expect(screen.queryByTestId('explore-map')).toBeNull();
      await act(async () => { vi.advanceTimersByTime(1); });
      expect(screen.getByTestId('explore-map')).toBeTruthy();
    });

    it('has nothing to slide for a list already that far down', async () => {
      const scroll = await open(500);
      await act(async () => { fireEvent.click(within(screen.getByTestId('explore-pinned-bar')).getByRole('button', { name: 'Map' })); });
      expect(scroll).not.toHaveBeenCalled();
      expect(screen.getByTestId('explore-map')).toBeTruthy();
    });

    it('lets a second press take the first back: the list, and no map a moment later', async () => {
      const scroll = await open(120);
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
      await act(async () => { vi.advanceTimersByTime(100); });
      // Still the list's button: the view has not changed yet.
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
      expect(scroll).toHaveBeenCalledTimes(2);
      await act(async () => { vi.advanceTimersByTime(SLIDE_MS - 1); });
      // The first press's moment has passed and brought nothing.
      expect(screen.queryByTestId('explore-map')).toBeNull();
      await act(async () => { vi.advanceTimersByTime(1); });
      expect(screen.getByTestId('explore-map')).toBeTruthy();
    });

    it('brings no map to a screen that was left while its list was sliding', async () => {
      const scroll = await open(120);
      const stored = vi.spyOn(AsyncStorage, 'setItem');
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
      expect(scroll).toHaveBeenCalledTimes(1);
      stored.mockClear();
      await act(async () => { drawn.unmount(); });
      await act(async () => { vi.advanceTimersByTime(SLIDE_MS * 2); });
      expect(stored).not.toHaveBeenCalledWith('citycrew.explore.view', 'map');
      stored.mockRestore();
    });

    it('goes at once, without a slide, for a reader who asked for less motion', async () => {
      motion.still = true;
      const scroll = await open(120);
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
      expect(scroll).not.toHaveBeenCalled();
      expect(screen.getByTestId('explore-map')).toBeTruthy();
    });
  });

  // Back was a cut while in was a fade: two screens, not two views of
  // one list (owner, 8 Dec 2026).
  describe('going back to the list', () => {
    // The fade out, held: here an animation is over the moment it starts,
    // and what is under test is the two hundred milliseconds it lasts.
    // `end()` is its last frame. The fade in is left to run.
    const heldFade = () => {
      const real = Animated.timing;
      const outs: { cfg: Record<string, unknown>; done?: (r: { finished: boolean }) => void; stopped: boolean }[] = [];
      const spy = vi.spyOn(Animated, 'timing').mockImplementation((value, cfg) => {
        const { toValue, duration } = cfg as { toValue?: unknown; duration?: unknown };
        if (toValue !== 0 || duration !== 200) return real(value, cfg);
        const out = { cfg: cfg as unknown as Record<string, unknown>, done: undefined as ((r: { finished: boolean }) => void) | undefined, stopped: false };
        outs.push(out);
        return {
          start: (cb?: (r: { finished: boolean }) => void) => { out.done = cb; },
          stop: () => { out.stopped = true; },
        } as unknown as ReturnType<typeof Animated.timing>;
      });
      return { outs, end: () => act(async () => { outs.at(-1)!.done?.({ finished: true }); }), restore: () => spy.mockRestore() };
    };

    it('fades the map’s body out over a list that is already live, its heading the list’s own', async () => {
      const fade = heldFade();
      state.places.data = [place('p1', { lat: 21, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await waitFor(() => expect(screen.getByTestId('explore-map')).toBeTruthy());
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'List' })); });
      try {
        // The map is no longer the map: out of reach, unread, bar-less.
        expect(screen.queryByTestId('explore-map')).toBeNull();
        const ghost = screen.getByTestId('explore-map-leaving');
        expect(ghost.getAttribute('aria-hidden')).toBe('true');
        expect(propsWhere((p) => p.testID === 'explore-map-leaving').pointerEvents).toBe('none');
        expect(within(ghost).queryByRole('button', { name: 'Map' })).toBeNull();
        expect(within(ghost).getByTestId('places-map')).toBeTruthy();
        // One switch on the screen, and it is the list's.
        expect(screen.getAllByRole('button', { name: 'Map' })).toHaveLength(1);
        expect(propsWhere((p) => p.testID === 'explore-list-keep').pointerEvents).toBe('auto');
        expect(fade.outs).toHaveLength(1);
        expect(fade.outs[0].cfg).toMatchObject({ toValue: 0, duration: 200, useNativeDriver: true });
        // Faded, it is gone.
        await fade.end();
        expect(screen.queryByTestId('explore-map-leaving')).toBeNull();
        expect(screen.queryByTestId('places-map')).toBeNull();
      } finally {
        fade.restore();
      }
    });

    it('is the map again, whole, when it is asked back before it has gone', async () => {
      const fade = heldFade();
      try {
        state.places.data = [place('p1', { lat: 21, lng: 105 })];
        render(<ExploreScreen navigation={nav()} />);
        await waitFor(() => expect(screen.getByTestId('explore-map')).toBeTruthy());
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'List' })); });
        expect(screen.getByTestId('explore-map-leaving')).toBeTruthy();
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
        expect(screen.queryByTestId('explore-map-leaving')).toBeNull();
        expect(within(screen.getByTestId('explore-map')).getByRole('button', { name: 'List' })).toBeTruthy();
        // The fade it interrupted was stopped, and its end changes nothing.
        expect(fade.outs[0].stopped).toBe(true);
        await fade.end();
        expect(screen.getByTestId('explore-map')).toBeTruthy();
      } finally {
        fade.restore();
      }
    });

    it('cuts for a reader who asked for less motion', async () => {
      motion.still = true;
      try {
        state.places.data = [place('p1', { lat: 21, lng: 105 })];
        render(<ExploreScreen navigation={nav()} />);
        await waitFor(() => expect(screen.getByTestId('explore-map')).toBeTruthy());
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'List' })); });
        expect(screen.queryByTestId('explore-map')).toBeNull();
        expect(screen.queryByTestId('explore-map-leaving')).toBeNull();
      } finally {
        motion.still = false;
      }
    });
  });

  it('fades the map in over the list, and cuts for a reader who asked for less motion', async () => {
    const timing = vi.spyOn(Animated, 'timing');
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const r = render(<ExploreScreen navigation={nav()} />);
    // The fade starts in an effect after the map's first frame, so wait
    // for it as well: under the full suite's load the map was there and
    // the fade not yet (CI, 27 Nov 2026, `fade` undefined).
    const fadeOf = () => timing.mock.calls.find(([, cfg]) => (cfg as { duration?: number }).duration === 200);
    await waitFor(() => {
      expect(screen.getByTestId('explore-map')).toBeTruthy();
      expect(fadeOf()).toBeDefined();
    });
    expect(fadeOf()![1]).toMatchObject({ toValue: 1, duration: 200, useNativeDriver: true });
    r.unmount();
    timing.mockClear();
    motion.still = true;
    try {
      render(<ExploreScreen navigation={nav()} />);
      await waitFor(() => expect(screen.getByTestId('explore-map')).toBeTruthy());
      expect(timing.mock.calls.some(([, cfg]) => (cfg as { duration?: number }).duration === 200)).toBe(false);
      expect(Number(getComputedStyle(screen.getByTestId('explore-map')).opacity || 1)).toBe(1);
    } finally {
      motion.still = false;
      timing.mockRestore();
    }
  });

  // The map's box starts under the floating bar by the bar's own
  // measured height (`marginTop`, not padding: the map fills its parent
  // absolutely and would ignore padding).
  it('starts the map under the floating bar, by the height the bar reports', async () => {
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const bar = screen.getByTestId('explore-pinned-bar');
    type Fiber = { return: Fiber | null; memoizedProps: Record<string, unknown> };
    const key = Object.keys(bar).find((k) => k.startsWith('__reactFiber'))!;
    let f = (bar as unknown as Record<string, Fiber>)[key];
    while (f && !(f.memoizedProps.testID === 'explore-pinned-bar' && typeof f.memoizedProps.onLayout === 'function')) f = f.return!;
    act(() => { (f.memoizedProps.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { height: 131.6 } } }); });
    // The map's parent: the box the bar's height is kept off.
    let body = screen.getByTestId('places-map').parentElement!;
    while (body && !body.style.marginTop) body = body.parentElement!;
    expect(body.style.marginTop).toBe('132px');
  });

  it('switches from the list to the map on the spot, and keeps the way back', async () => {
    await AsyncStorage.setItem('citycrew.explore.view', 'list');
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await act(async () => {}); // the stored 'list' lands here, not after the tap
    expect(screen.getByTestId('explore-list')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
    expect(screen.getByTestId('places-map')).toBeTruthy();
    // The bar — and with it the switch — must survive the tap, or map mode
    // is a room with no door. In map mode there is exactly one copy.
    expect(screen.getByTestId('explore-view-pinned')).toBeTruthy();
    // Owner, 25 Nov 2026: over the map the way back is the filled pill,
    // named for where it goes; on the list the pill is the pale one.
    const face = (id: string) => (propsWhere((p) => p.testID === id).contentStyle as unknown[]).flat(3).filter(Boolean) as { backgroundColor?: string }[];
    const back = screen.getByRole('button', { name: 'List' });
    expect(back.textContent).toBe('List');
    expect(face('explore-view-pinned').at(-1)!.backgroundColor).toBe(colors.text);
    await act(async () => { fireEvent.click(back); });
    expect(face('explore-view').at(-1)!.backgroundColor).toBe(colors.surfaceGlassStrong);
    expect(screen.getByTestId('explore-list')).toBeTruthy();
    expect(screen.queryByTestId('places-map')).toBeNull();
  });

  it('pins exactly the places the list would show, after the same filters', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105, categories: ['cafes'] }), place('b', { lat: 21.1, lng: 105.1, categories: ['heritage'] })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(document.querySelectorAll('[data-stub="Marker"]')).toHaveLength(2);
    fireEvent.click(onMap().getByText('Cafés'));
    // The pin the set lost fades for a tenth of a second (`pinFade`), as
    // `gone-b`; what is pinned is everything else.
    expect([...document.querySelectorAll('[data-stub="Marker"]')].map((m) => m.getAttribute('data-slug'))).toEqual(['a', 'gone-b']);
    await waitFor(() => expect(document.querySelectorAll('[data-stub="Marker"]')).toHaveLength(1));
  });

  // What a chip means on the map: every pin in it is that kind of place,
  // so the chip's own colour is the only one that adds anything. A café
  // that is also a place to work would otherwise come out café-brown
  // under Focus, because a place that is several things takes the first
  // of them — true at "All", noise inside a chip.
  it('paints the pins in the chip’s picture, and lets them speak for themselves with none chosen', async () => {
    state.places.data = [
      place('a', { lat: 21, lng: 105, categories: ['cafes', 'focus'] }),
      place('b', { lat: 21.1, lng: 105.1, categories: ['focus'] }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const pins = () => [...document.querySelectorAll('[data-stub="Marker"]')].map((m) => m.getAttribute('data-icon'));
    const cafesPin = String(pinImage({ categories: ['cafes'] }, null, false));
    const focusPin = String(pinImage({ categories: ['focus'] }, null, false));
    expect(pins()).toEqual([cafesPin, focusPin]);

    fireEvent.click(onMap().getByText('Focus'));
    expect(pins()).toEqual([focusPin, focusPin]);

    // Tapped again, the chip lets go: each pin is its own kind again.
    fireEvent.click(onMap().getByText('Focus'));
    expect(pins()).toEqual([cafesPin, focusPin]);
  });

  // The spy below is set by a passive effect, not by the render the DOM
  // assertion above it settles for — React flushes passive effects on its
  // own schedule after commit, so a plain `expect` right after the map
  // appears can win the race and fire before the effect has. Waiting for
  // the spy itself, not for the frame it happens to follow, is what keeps
  // this from flaking.
  it('asks for the reader’s position on entering, and does not fail without it', async () => {
    state.locationGranted = false;
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await waitFor(() => expect(spies.getForegroundPermissionsAsync).toHaveBeenCalled());
  });

  it('shows the strip for a tapped pin, and opens the place from it', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105, rating: 4.6 })];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(onMap().queryByText('Place a')).toBeNull();
    await act(async () => { fireEvent.click(document.querySelector('[data-slug="a"]')!); });
    fireEvent.click(screen.getByRole('button', { name: /Place a/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('PlaceDetail', { slug: 'a' });
  });

  // A chip that takes the chosen place off the map lets it go with its
  // strip: back at "All", it does not come back (owner, 24 Nov 2026).
  it('lets the chosen place go when a chip takes it off the map, so "All" does not bring it back', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105, categories: ['cafes'] }), place('b', { lat: 21.1, lng: 105.1, categories: ['heritage'] })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(document.querySelector('[data-slug="b"]')!); });
    expect(screen.getByRole('button', { name: /Place b/ })).toBeTruthy();
    await act(async () => { fireEvent.click(onMap().getByText('Cafés')); });
    await act(async () => { fireEvent.click(onMap().getByText('Cafés')); });
    await waitFor(() => expect(screen.queryByRole('button', { name: /Place b/ })).toBeNull());
  });

  // The crosshair (owner, 27 Nov 2026): the map on the reader, or a word on
  // its caption saying why not.
  describe('the crosshair', () => {
    const cross = async () => {
      await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'My location' })); });
    };
    it('says so on the map when the reader gave no position', async () => {
      state.locationGranted = false;
      state.places.data = [place('a', { lat: 21, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await cross();
      await waitFor(() => expect(screen.getByText(/Allow location access, or try again/)).toBeTruthy());
    });
    it('says nothing, and has the position, when it was given', async () => {
      state.locationGranted = true;
      state.places.data = [place('a', { lat: 21, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await cross();
      await waitFor(() => expect(spies.animateCamera).toHaveBeenCalled());
      expect(spies.animateCamera.mock.calls[0][0].zoom).toBeGreaterThanOrEqual(15);
      expect(screen.queryByText(/Allow location access, or try again/)).toBeNull();
    });
  });

  // The strip is a row to swipe when other places stand near the open one
  // (owner, 26 Nov 2026) and the card alone when none do — no edge peeking
  // from behind a card with nothing behind it.
  describe('the swipe row', () => {
    /** Props of the first committed element that has `prop`. */
    const propsWith = (prop: string): Record<string, any> => {
      type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, any> | null };
      const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
      const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
      const stack: Fiber[] = [host[key].stateNode.current];
      while (stack.length) {
        const f = stack.pop()!;
        if (f.memoizedProps && typeof f.memoizedProps === 'object' && prop in f.memoizedProps) return f.memoizedProps;
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      throw new Error(`nothing with ${prop}`);
    };
    const open = async (slug: string) => {
      await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
      await act(async () => { fireEvent.click(document.querySelector(`[data-slug="${slug}"]`)!); });
    };

    it('is a row of the places round the tapped one', async () => {
      state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.02, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await open('a');
      await waitFor(() => expect(screen.getByTestId('map-deck')).toBeTruthy());
      expect(screen.getByRole('button', { name: /Place b/ })).toBeTruthy();
    });

    it('is the card alone for a place with nobody near, with no edge to promise a neighbour', async () => {
      state.places.data = [place('a', { lat: 21, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await open('a');
      expect(screen.queryByTestId('map-deck')).toBeNull();
      expect(screen.getByRole('button', { name: /Place a/ })).toBeTruthy();
    });

    // The distance on each card is from the reader's fix when there is one,
    // and left out when there is none — not a stale or zero figure.
    it('measures every card in the row from the reader, and leaves the figure out without a fix', async () => {
      state.locationGranted = true;
      state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.02, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await open('a');
      await waitFor(() => expect(screen.getByRole('button', { name: /km, Place b/ })).toBeTruthy());
      expect(screen.getByRole('button', { name: /km, Place a/ })).toBeTruthy();
    });

    it('has no distance on the cards when the reader gave no fix', async () => {
      state.locationGranted = false;
      state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.02, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await open('a');
      await waitFor(() => expect(screen.getByTestId('map-deck')).toBeTruthy());
      expect(screen.getByRole('button', { name: /Place b/ }).getAttribute('aria-label')).not.toMatch(/km|\bm,/);
    });

    // Owner, 9–10 Dec 2026: the card pulled up into a sheet, behind `map_sheet`.
    it('wraps each card in the sheet when its switch is on — which is at rest, what is next, and no number in a city’s row', async () => {
      state.sheet = { ...state.sheet, on: true };
      state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.02, lng: 105 })];
      const navigation = nav();
      render(<ExploreScreen navigation={navigation} />);
      await open('a');
      await waitFor(() => expect(screen.getByTestId('map-deck')).toBeTruthy());
      const a = screen.getByTestId('sheet-a').dataset;
      const b = screen.getByTestId('sheet-b').dataset;
      expect([a.active, b.active]).toEqual(['true', 'false']);
      expect([a.next, b.next]).toEqual(['b', '']);
      expect([a.position, b.position]).toEqual(['', '']);
      expect(screen.getByTestId('sheet-a').querySelector('[role="button"]')).toBeTruthy();
      fireEvent.click(screen.getByTestId('sheet-open-b'));
      expect(navigation.navigate).toHaveBeenCalledWith('PlaceDetail', { slug: 'b' });
    });

    it('wraps the card alone too, with nothing next', async () => {
      state.sheet = { ...state.sheet, on: true };
      state.places.data = [place('a', { lat: 21, lng: 105 })];
      render(<ExploreScreen navigation={nav()} />);
      await open('a');
      expect(screen.getByTestId('sheet-a').dataset.next).toBe('');
      expect(state.sheets.at(-1)!.inset).toBeUndefined();
    });

    it('has the map clear what the sheet covers while it is up, and only then', async () => {
      state.places.data = [place('a', { lat: 21, lng: 105 })];
      const navigation = nav();
      const view = render(<ExploreScreen navigation={navigation} />);
      await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
      const down = propsWith('edgePadding').edgePadding.bottom as number;
      state.sheet = { ...state.sheet, on: true, up: true, rise: 332 };
      await act(async () => { view.rerender(<ExploreScreen navigation={navigation} />); });
      expect(propsWith('edgePadding').edgePadding.bottom).toBe(down + 332);
    });

    it('moves the choice to the card a swipe settles on, and opens that place', async () => {
      state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.02, lng: 105 })];
      const navigation = nav();
      render(<ExploreScreen navigation={navigation} />);
      await open('a');
      // The set settles after the tap (the reader's fix arrives and
      // re-sorts it), and the deck follows it: a deck of one grows.
      await waitFor(() => expect(screen.getByTestId('map-deck')).toBeTruthy());
      await act(async () => { propsWith('onMomentumScrollEnd').onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 10_000 } } }); });
      expect(screen.getByTestId('map-deck')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /Place b/ }));
      expect(navigation.navigate).toHaveBeenCalledWith('PlaceDetail', { slug: 'b' });
    });

    it('keeps the open place and rebuilds round it when a chip takes only its neighbour off', async () => {
      state.places.data = [
        place('a', { lat: 21, lng: 105, categories: ['cafes'] }),
        place('b', { lat: 21.02, lng: 105, categories: ['heritage'] }),
      ];
      render(<ExploreScreen navigation={nav()} />);
      await open('a');
      await waitFor(() => expect(screen.getByTestId('map-deck')).toBeTruthy());
      await act(async () => { fireEvent.click(onMap().getAllByText('Cafés')[0]); });
      await waitFor(() => expect(screen.queryByTestId('map-deck')).toBeNull());
      expect(screen.getByRole('button', { name: /Place a/ })).toBeTruthy();
    });

    it('lets the strip sink, and does not carry the reader elsewhere, when a chip takes the open place off', async () => {
      state.places.data = [
        place('a', { lat: 21, lng: 105, categories: ['cafes'] }),
        place('b', { lat: 21.02, lng: 105, categories: ['heritage'] }),
      ];
      render(<ExploreScreen navigation={nav()} />);
      await open('b');
      await act(async () => { fireEvent.click(onMap().getAllByText('Cafés')[0]); });
      await waitFor(() => expect(screen.queryByRole('button', { name: /Place b/ })).toBeNull());
      expect(screen.queryByRole('button', { name: /Place a/ })).toBeNull();
    });
  });

  // Explore reads one city at a time, and the map is where that stops
  // being invisible: the others stand at their own centres, and a tap on
  // one is what makes it the city being read. The wiring is the thing
  // under test here — `PlacesMap` is covered on its own.
  it('draws the app’s other cities, and goes to the one that is tapped', async () => {
    state.cities = [{ ...hanoi }, { id: 'hcmc', short_en: 'Saigon', short_vi: 'Sài Gòn', short_ja: 'サイゴン', center_lat: 10.7769, center_lng: 106.7009 } as City];
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    // The bubble carries its count and nothing else — Google's own map
    // writes the name — so it is drawn once the index has arrived.
    state.index = [{ slug: 's1', city_id: 'hcmc', categories: [], vibe_tags: [] }];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await waitFor(() => expect(document.querySelector('[data-slug="city-hcmc"]')).toBeTruthy());
    const pill = document.querySelector('[data-slug="city-hcmc"]')!;
    expect(pill.textContent).toBe('1');
    // The city being read is not offered as somewhere to go.
    expect(document.querySelector('[data-slug="city-hanoi"]')).toBeNull();

    await act(async () => { fireEvent.click(pill); });
    expect(spies.setCity).toHaveBeenCalledWith('hcmc');
  });

  // One rule for every number on the map. A chip that narrows this city
  // has to narrow the others too, or the figures beside each other are
  // in different units and invite the wrong comparison.
  it('counts the other cities under the same filters as this one', async () => {
    state.cities = [{ ...hanoi }, { id: 'hcmc', short_en: 'Saigon', short_vi: 'Sài Gòn', short_ja: 'サイゴン', center_lat: 10.7769, center_lng: 106.7009 } as City];
    state.index = [
      { slug: 's1', city_id: 'hcmc', categories: ['cafes'], vibe_tags: [] },
      { slug: 's2', city_id: 'hcmc', categories: ['cafes'], vibe_tags: [] },
      { slug: 's3', city_id: 'hcmc', categories: ['eats'], vibe_tags: [] },
    ];
    state.places.data = [place('a', { lat: 21, lng: 105, categories: ['cafes'] })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const pill = () => document.querySelector('[data-slug="city-hcmc"]')!;
    await waitFor(() => expect(pill().textContent).toBe('3'));

    fireEvent.click(onMap().getByText('Cafés'));
    expect(pill().textContent).toBe('2');
  });

  // And under Open now, each of those cities is counted on its own clock:
  // at 06:56Z a Melbourne place open 3 PM to 10 PM is open (16:56 there),
  // and would have counted as shut on Vietnam's (13:56).
  it('counts another city’s open places on that city’s clock', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-09-22T06:56:00Z'));
      state.cities = [
        { ...hanoi, tz: 'Asia/Ho_Chi_Minh' },
        { id: 'melbourne', short_en: 'Melbourne', short_vi: 'Melbourne', short_ja: 'メルボルン', center_lat: -37.81, center_lng: 144.96, tz: 'Australia/Melbourne' } as City,
      ];
      state.index = [{ slug: 'kumo', city_id: 'melbourne', categories: ['cafes'], vibe_tags: [], opening_hours: week('3:00 – 10:00 PM') }];
      state.places.data = [place('a', { lat: 21, lng: 105, opening_hours: week('Open 24 hours') })];
      render(<ExploreScreen navigation={nav()} />);
      await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
      const pill = () => document.querySelector('[data-slug="city-melbourne"]')!;
      await waitFor(() => expect(pill().textContent).toBe('1'));

      await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
      expect(pill().textContent).toBe('1');
    } finally {
      vi.useRealTimers();
    }
  });

  // The tab bar's only way onto this screen is a scroll-up — the map
  // never scrolls — so a reader who ducked it on the list and then
  // switched to the map must not be left with a strip floating above no
  // bar at all.
  it('surfaces the tab bar on entering the map', async () => {
    state.ducked = true;
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await waitFor(() => expect(spies.show).toHaveBeenCalled());
  });

  // The floating bar's ground is the page's own, not the hero's dark
  // scrim, so map mode wants the scheme's own ink rather than the
  // light type the hero always asks for.
  it('wears the scheme’s own ink over the bar, not the hero’s light', async () => {
    state.scheme = 'light';
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await waitFor(() => expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('dark', true));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'List' })); });
    await waitFor(() => expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('light', true));
  });
});

describe('the map’s quick filters', () => {
  beforeEach(async () => { await AsyncStorage.setItem('citycrew.explore.view', 'map'); });

  // The buttons write to what is *applied*, not to a draft: the badge on
  // the sort control counts them at once, and opening the sheet shows
  // them already chosen. One state, three views of it.
  it('cycles the status and the sort control counts it', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const status = screen.getByRole('button', { name: /opening hours/i });
    await act(async () => { fireEvent.click(status); });
    expect(screen.getByRole('button', { name: 'Filter and sort places, 1 applied' })).toBeTruthy();
    await act(async () => { fireEvent.click(status); });
    await act(async () => { fireEvent.click(status); });
    expect(screen.getByRole('button', { name: 'Filter and sort places' })).toBeTruthy();
  });

  // No disc behind the filter glyph, on or off (owner, 24 Oct 2026): what
  // says a filter is on is the glyph turning coral and the badge counting
  // it. The only ground inside the button is the badge's.
  it('draws the filter control as a glyph and a badge, with no disc', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const grounds = (btn: HTMLElement) => [btn, ...btn.querySelectorAll('div')]
      .map((e) => window.getComputedStyle(e).backgroundColor)
      .filter((c) => c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)');
    const off = screen.getByRole('button', { name: 'Filter and sort places' });
    expect(grounds(off)).toEqual([]);
    expect(off.querySelector('[data-icon="options-outline"]')!.getAttribute('data-color')).toBe(String(colors.textSecondary));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    const on = screen.getByRole('button', { name: 'Filter and sort places, 1 applied' });
    expect(grounds(on)).toHaveLength(1);
    expect(within(on).getByText('1')).toBeTruthy();
    expect(on.querySelector('[data-icon="options-outline"]')!.getAttribute('data-color')).toBe(String(colors.accent));
  });

  it('shows the sheet already on Open now after the button chose it', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    fireEvent.click(screen.getByTestId('explore-filter-pinned'));
    // `checked`, not `selected`: Testing Library refuses `selected` on a
    // radio, and react-native-web drops `accessibilityState` entirely —
    // the sheet gains an `aria-checked` in this task so the DOM carries it.
    expect(screen.getByRole('radio', { name: 'Open now', checked: true })).toBeTruthy();
  });

  it('asks a guest to sign in instead of switching on Bookmarked only', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /bookmarked only/i })); });
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(spies.askToSignIn).toHaveBeenCalledWith('saved', expect.any(Function));
    expect(screen.getByRole('button', { name: 'Filter and sort places' })).toBeTruthy();
  });

  // What the sheet hands back once the guest has signed in — see
  // `lib/resume`. It must act as the render that knows they are signed in:
  // the guest's own `pickSaved` would only raise the sheet a second time.
  it('switches Bookmarked only on once the guest who asked has signed in', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    const navigation = nav();
    const { rerender } = render(<ExploreScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /bookmarked only/i })); });
    const resume = spies.askToSignIn.mock.calls.at(-1)![1] as () => void;
    state.uid = 'u1';
    rerender(<ExploreScreen navigation={navigation} />);
    await act(async () => { resume(); });
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Filter and sort places, 1 applied' })).toBeTruthy();
  });

  it('switches Bookmarked only on and off for a signed-in reader', async () => {
    state.uid = 'u1';
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const saved = screen.getByRole('button', { name: /bookmarked only/i });
    await act(async () => { fireEvent.click(saved); });
    expect(screen.getByRole('button', { name: 'Filter and sort places, 1 applied' })).toBeTruthy();
    await act(async () => { fireEvent.click(saved); });
    expect(screen.getByRole('button', { name: 'Filter and sort places' })).toBeTruthy();
  });

  // The disc's own label is the only place its three answers are spelled
  // out in full — the badge just counts, it never says which.
  it('cycles the status disc through its three answers, in words', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Opening hours: Any time' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    expect(screen.getByRole('button', { name: 'Opening hours: Open now' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    expect(screen.getByRole('button', { name: 'Opening hours: Closed now' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    expect(screen.getByRole('button', { name: 'Opening hours: Any time' })).toBeTruthy();
  });

  it('narrows the pinned places when the status disc picks Open now', async () => {
    state.places.data = [
      place('open', { lat: 21, lng: 105, opening_hours: week('Open 24 hours') }),
      place('closed', { lat: 21.1, lng: 105.1, opening_hours: week('Closed') }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(document.querySelectorAll('[data-stub="Marker"]')).toHaveLength(2);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    // Once the closed one has faded out (`pinFade`).
    await waitFor(() => expect([...document.querySelectorAll('[data-stub="Marker"]')].map((m) => m.getAttribute('data-slug'))).toEqual(['open']));
  });

  // Both what a screen reader hears — the row's `aria-checked`, which it
  // carries since UX-01 — and what the eye sees, the filled bookmark
  // rather than the outline, on the row the disc's press chose.
  it('leaves the sheet’s Bookmarked only row showing checked after the disc set it', async () => {
    state.uid = 'u1';
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /bookmarked only/i })); });
    fireEvent.click(screen.getByTestId('explore-filter-pinned'));
    const row = screen.getByRole('checkbox', { name: 'Bookmarked only', checked: true });
    expect(row.querySelector('[data-icon="bookmark"]')).toBeTruthy();
  });
});

// The discs' switch is a colour change on a busy map, which the owner could
// not read from a screenshot; the toast says, in one plain sentence, what
// the press did.
describe('the map’s quick filters, said aloud', () => {
  beforeEach(async () => { await AsyncStorage.setItem('citycrew.explore.view', 'map'); });
  const toast = () => screen.getByTestId('explore-map-toast').textContent;

  it('says what each opening-hours answer shows', async () => {
    state.places.data = [
      place('open', { lat: 21, lng: 105, opening_hours: week('Open 24 hours') }),
      place('closed', { lat: 21.1, lng: 105.1, opening_hours: week('Closed') }),
    ];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(screen.queryByTestId('explore-map-toast')).toBeNull();
    const status = () => screen.getByRole('button', { name: /opening hours/i });
    await act(async () => { fireEvent.click(status()); });
    expect(toast()).toBe('Showing only places open now.');
    await act(async () => { fireEvent.click(status()); });
    expect(toast()).toBe('Showing only places closed now.');
    // Off is said as the filter going, not as "all places": another
    // filter may still be narrowing the map.
    await act(async () => { fireEvent.click(status()); });
    expect(toast()).toBe('Opening-hours filter off.');
  });

  // Owner, 9 Dec 2026: beside the pill, three cells left it 22 characters.
  it('says it on a line of its own under the pill, across the map and centred, not in the pill’s row', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105, opening_hours: week('Open 24 hours') })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /opening hours/i })); });
    const line = screen.getByTestId('explore-map-toast').parentElement!;
    expect(line.contains(screen.getByRole('button', { name: /opening hours/i }))).toBe(false);
    const css = getComputedStyle(line);
    expect([css.position, css.top, css.left, css.right, css.alignItems, css.pointerEvents])
      .toEqual(['absolute', '82px', '22px', '22px', 'center', 'none']);
  });

  it('says Bookmarked only on, and the filter going off, for a signed-in reader', async () => {
    state.uid = 'u1';
    state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.1, lng: 105.1 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const saved = screen.getByRole('button', { name: /bookmarked only/i });
    await act(async () => { fireEvent.click(saved); });
    expect(toast()).toBe('Showing only places you saved.');
    await act(async () => { fireEvent.click(saved); });
    expect(toast()).toBe('Saved-places filter off.');
  });

  it('says nothing to a guest, who is asked to sign in instead', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /bookmarked only/i })); });
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('explore-map-toast')).toBeNull();
  });

  // The third cell is the sheet's Visited row with the words taken off,
  // so it is held to the row's rules: behind the flag, a door for a
  // guest, and one state with the sheet and the badge.
  it('has no Visited cell until check-in is switched on', async () => {
    state.uid = 'u1';
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    expect(screen.queryByTestId('map-visited')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Visited only' })).toBeNull();
  });

  it('asks a guest to sign in instead of switching Visited only on, and resumes it once they have', async () => {
    appFlags.set('place_checkin', true);
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    const navigation = nav();
    const { rerender } = render(<ExploreScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Visited only' })); });
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(spies.askToSignIn).toHaveBeenCalledWith('saved', expect.any(Function));
    expect(screen.queryByTestId('explore-map-toast')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filter and sort places' })).toBeTruthy();
    const resume = spies.askToSignIn.mock.calls.at(-1)![1] as () => void;
    state.uid = 'u1';
    rerender(<ExploreScreen navigation={navigation} />);
    await act(async () => { resume(); });
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Filter and sort places, 1 applied' })).toBeTruthy();
  });

  it('switches Visited only on and off for a signed-in reader, in words, and the sheet agrees', async () => {
    appFlags.set('place_checkin', true);
    state.uid = 'u1';
    state.checkins = [{ id: 'k1', place_slug: 'b', city_id: 'hanoi', at: '2026-10-01T03:00:00Z' }];
    state.places.data = [place('a', { lat: 21, lng: 105 }), place('b', { lat: 21.1, lng: 105.1 })];
    render(<ExploreScreen navigation={nav()} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    const cell = screen.getByRole('button', { name: 'Visited only' });
    expect(cell.querySelector('[data-icon="checkmark-circle-outline"]')).toBeTruthy();
    await act(async () => { fireEvent.click(cell); });
    expect(cell.querySelector('[data-icon="checkmark-circle"]')).toBeTruthy();
    expect(toast()).toBe('Showing only places you checked in at.');
    expect(screen.getByRole('button', { name: 'Filter and sort places, 1 applied' })).toBeTruthy();
    // The sheet reads the same state the cell wrote.
    fireEvent.click(screen.getByTestId('explore-filter-pinned'));
    expect(screen.getByRole('checkbox', { name: 'Visited only' }).querySelector('[data-icon="checkmark-circle"]')).toBeTruthy();
    fireEvent.click(screen.getByTestId('filter-close'));
    await act(async () => { fireEvent.click(cell); });
    expect(cell.querySelector('[data-icon="checkmark-circle-outline"]')).toBeTruthy();
    expect(toast()).toBe('Visited-places filter off.');
    expect(screen.getByRole('button', { name: 'Filter and sort places' })).toBeTruthy();
  });
});

// Explore's tab pressed while it is already the selected one. The stack's
// pop and the scroll to the top are React Navigation's; closing the map is
// this screen's, and it must happen only when this screen is the one on top.
describe('its tab, pressed again', () => {
  beforeEach(async () => { await AsyncStorage.setItem('citycrew.explore.view', 'map'); });

  it('closes the map, and remembers the list', async () => {
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { navigation.retap(); });
    expect(screen.getByTestId('explore-list')).toBeTruthy();
    expect(screen.queryByTestId('places-map')).toBeNull();
    expect(await AsyncStorage.getItem('citycrew.explore.view')).toBe('list');
  });

  // The frame between the map being drawn and the screen's passive
  // effects running: a press there used to be ignored, because the handler
  // read a mirror of the view those effects keep. The test above met it on
  // a busy CI runner, whose waitFor saw the map inside that frame. Here
  // the DOM is polled outside act, so the commit is visible before its
  // passive effects have run.
  it('closes a map pressed for the moment it is drawn', async () => {
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    for (let i = 0; i < 200 && !document.querySelector('[data-testid="places-map"]'); i++) {
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(document.querySelector('[data-testid="places-map"]')).toBeTruthy();
    navigation.retap();
    await act(async () => {});
    expect(screen.getByTestId('explore-list')).toBeTruthy();
  });

  it('leaves the map up when a place’s page is on top — that press only pops', async () => {
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    navigation.focused = false;
    await act(async () => { navigation.retap(); });
    expect(screen.getByTestId('places-map')).toBeTruthy();
  });

  it('leaves the map up when something else took the press', async () => {
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    await waitFor(() => expect(screen.getByTestId('places-map')).toBeTruthy());
    await act(async () => { navigation.retap({ prevented: true }); });
    expect(screen.getByTestId('places-map')).toBeTruthy();
  });

  it('does nothing to the list, which the scroll to the top is for', async () => {
    await AsyncStorage.setItem('citycrew.explore.view', 'list');
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    await act(async () => {});
    await act(async () => { navigation.retap(); });
    expect(screen.getByTestId('explore-list')).toBeTruthy();
    expect(screen.queryByTestId('places-map')).toBeNull();
  });

  it('hands the scroll to the top the list itself', async () => {
    await AsyncStorage.setItem('citycrew.explore.view', 'list');
    state.places.data = [place('p1')];
    render(<ExploreScreen navigation={nav()} />);
    await act(async () => {});
    const ref = spies.useScrollToTop.mock.calls.at(-1)?.[0] as { current: unknown };
    // A SectionList, which is what `useScrollToTop` knows how to scroll —
    // not null, which is what a ref left off the list would be.
    expect(ref.current).toHaveProperty('scrollToLocation');
  });
});

describe('the community shelf', () => {
  it('shows only lists with a member in this city, most liked first', () => {
    state.places.data = [place('p1'), place('p2'), place('far', { city_id: 'saigon' })];
    state.cols.data = [
      collection('quiet', ['p1']),
      collection('elsewhere', ['far']),
      collection('empty', []),
      collection('loved', ['p1', 'p2']),
    ];
    state.likes = { loved: 7 };
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('Community collections')).toBeTruthy();
    expect(screen.queryByText('List elsewhere')).toBeNull();
    expect(screen.queryByText('List empty')).toBeNull();
    const loved = screen.getByText('List loved');
    const quiet = screen.getByText('List quiet');
    expect(loved.compareDocumentPosition(quiet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
  });

  // The one ramp both cover cards wear — see `coverScrim` for why it is
  // these stops.
  it('lays the cover scrim under each card’s words', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('quiet', ['p1'])];
    render(<ExploreScreen navigation={nav()} />);
    const scrim = screen.getByTestId('shelf-card-scrim');
    expect(scrim.getAttribute('colors')).toBe(coverScrim.colors.join(','));
    expect(scrim.getAttribute('locations')).toBe(coverScrim.locations.join(','));
  });

  it('counts members with the right plural', () => {
    state.places.data = [place('p1'), place('p2')];
    state.cols.data = [collection('one', ['p1']), collection('two', ['p1', 'p2'])];
    render(<ExploreScreen navigation={nav()} />);
    // The pin and the figure on the card; the word is what is heard.
    expect(screen.getByLabelText('1 place').textContent).toBe('1');
    expect(screen.getByLabelText('2 places').textContent).toBe('2');
  });

  it('is absent altogether when no list touches the city', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('empty', [])];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByText('Community collections')).toBeNull();
  });

  it('holds its header over placeholders while collections load', () => {
    state.places.data = [place('p1')];
    state.cols = { loaded: false, loading: false, data: [collection('later', ['p1'])] };
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('Community collections')).toBeTruthy();
    expect(screen.queryByText('List later')).toBeNull();
  });

  it('covers a card with its chosen cover, else its first member’s photo', () => {
    state.places.data = [place('p1', { place_photos: [photo('member.jpg')] })];
    state.cols.data = [
      collection('chosen', ['p1'], { cover: { photo_uri: 'chosen.jpg' } }),
      collection('fallback', ['p1']),
    ];
    render(<ExploreScreen navigation={nav()} />);
    const srcs = [...document.querySelectorAll('img')].map((i) => i.getAttribute('src'));
    expect(srcs).toContain('chosen.jpg');
    expect(srcs.filter((s) => s === 'member.jpg').length).toBeGreaterThanOrEqual(2);
  });

  // No category badge: the card is what the Collections tab's card is —
  // cover, title, count, heart — even when every member is one kind.
  it('wears no category badge, as the Collections tab’s card does not', () => {
    state.places.data = [
      place('p1', { categories: ['nightlife', 'eats'] }),
      place('p2', { categories: ['nightlife'] }),
    ];
    state.cols.data = [collection('bars', ['p1', 'p2'])];
    render(<ExploreScreen navigation={nav()} />);
    const icons = [...shelfCard('List bars').querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'));
    // The count's pin and the heart, and no kind's glyph between them.
    expect(icons).toEqual(['location-outline', 'heart-outline']);
  });

  // The one mark a card does wear (owner, 29 Oct 2026): "New", on a list
  // made this week — the same word the Collections tab puts on the same
  // list, and on the reader's own as well (owner, 31 Oct 2026).
  it('marks a list made this week New, your own too, but not an older one', () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    state.uid = 'u1';
    state.places.data = [place('p1')];
    state.cols.data = [
      collection('fresh', ['p1'], { created_at: ago(3) } as Partial<Collection>),
      collection('old', ['p1'], { created_at: ago(9) } as Partial<Collection>),
      collection('mine', ['p1'], { owner_id: 'u1', created_at: ago(1) } as Partial<Collection>),
    ];
    render(<ExploreScreen navigation={nav()} />);
    expect(within(shelfCard('List fresh')).getByTestId('new-badge')).toBeTruthy();
    expect(within(shelfCard('List old')).queryByTestId('new-badge')).toBeNull();
    expect(within(shelfCard('List mine')).getByTestId('new-badge')).toBeTruthy();
  });

  // The badge came and went as the app opened (owner, 29 Oct 2026),
  // while the shelf waited on the session to tell the reader's own list
  // from a stranger's. It no longer asks, so it no longer waits.
  it('marks the same lists before it knows who is reading as after', () => {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    state.pending = true;
    state.places.data = [place('p1')];
    state.cols.data = [
      collection('mine', ['p1'], { owner_id: 'u1', created_at: ago(1) } as Partial<Collection>),
      collection('theirs', ['p1'], { owner_id: 'u2', created_at: ago(1) } as Partial<Collection>),
    ];
    const { rerender } = render(<ExploreScreen navigation={nav()} />);
    expect(screen.getAllByTestId('new-badge')).toHaveLength(2);
    state.pending = false;
    rerender(<ExploreScreen navigation={nav()} />);
    expect(screen.getAllByTestId('new-badge')).toHaveLength(2);
    state.uid = 'u1';
    rerender(<ExploreScreen navigation={nav()} />);
    expect(within(shelfCard('List theirs')).getByTestId('new-badge')).toBeTruthy();
    expect(within(shelfCard('List mine')).getByTestId('new-badge')).toBeTruthy();
  });

  it('opens a list from its card', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('bars', ['p1'])];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    fireEvent.click(screen.getByText('List bars'));
    expect(navigation.navigate).toHaveBeenCalledWith('CollectionDetail', { slug: 'bars' });
  });

  it('lands "See all" on the Community tab of Collections', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('bars', ['p1'])];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    fireEvent.click(screen.getByText('See all →'));
    expect(navigation.parentNavigate).toHaveBeenCalledWith('Collections', {
      screen: 'CollectionsHome', params: { tab: 'community', at: expect.any(Number) },
    });
    // A second tap is a fresh param, so the tab re-aims even if the
    // reader switched away from it in between.
    const first = navigation.parentNavigate.mock.calls[0][1].params.at;
    vi.spyOn(Date, 'now').mockReturnValue(first + 1000);
    fireEvent.click(screen.getByText('See all →'));
    expect(navigation.parentNavigate.mock.calls[1][1].params.at).not.toBe(first);
  });

  it('asks a signed-out guest to sign in instead of liking', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('bars', ['p1'])];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like this collection' }));
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(spies.askToSignIn).toHaveBeenCalledWith('like');
    expect(spies.toggleLike).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('likes the list for a signed-in reader, by id and slug', () => {
    state.uid = 'u1';
    state.places.data = [place('p1')];
    state.cols.data = [collection('bars', ['p1'])];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like this collection' }));
    expect(spies.toggleLike).toHaveBeenCalledWith({ id: 'id-bars', slug: 'bars' });
    expect(spies.askToSignIn).not.toHaveBeenCalled();
  });

  it('shows a list already liked as such, and offers to unlike it', () => {
    state.uid = 'u1';
    state.myLikes = ['id-bars'];
    state.places.data = [place('p1')];
    state.cols.data = [collection('bars', ['p1'])];
    render(<ExploreScreen navigation={nav()} />);
    const heart = screen.getByRole('button', { name: 'Unlike this collection' });
    expect(heart.querySelector('[data-icon="heart"]')).toBeTruthy();
  });

  // The shelf draws every public list, the reader's own included — a
  // list you published and cannot find on the front door reads as a list
  // that did not publish. And your own wears the same heart as everybody
  // else's (owner, 17 Oct 2026): a curator may like their own list.
  it('offers the reader’s own list the same heart, at any count', () => {
    state.uid = 'u1';
    state.places.data = [place('p1')];
    state.cols.data = [collection('mine', ['p1'], { owner_id: 'u1' } as Partial<Collection>)];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByText('List mine')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Like this collection' }));
    expect(spies.toggleLike).toHaveBeenCalledWith({ id: 'id-mine', slug: 'mine' });
  });

  // Ranked by everybody's likes but the owner's, shown with all of them.
  it('orders the shelf by the ranking figure, and prints the whole count', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('selfish', ['p1']), collection('liked', ['p1'])];
    // More on `selfish`'s heart, two of them its owner's — so by the shown
    // count it would lead, and by everybody else's it follows.
    state.likes = { selfish: 3, liked: 2 };
    state.rankLikes = { selfish: 1, liked: 2 };
    render(<ExploreScreen navigation={nav()} />);
    const liked = screen.getByText('List liked');
    const selfish = screen.getByText('List selfish');
    expect(liked.compareDocumentPosition(selfish) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(shelfCard('List selfish').textContent).toContain('3');
  });

  // The city is the filter and comes before the ranking: every signal in
  // it is measured among the lists it is handed.
  it('hands the ranking this city’s lists and no others, and shows them in its order', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('first', ['p1']), collection('elsewhere', ['not-here']), collection('second', ['p1'])];
    state.rankLikes = { second: 5 };
    ranking.asked.length = 0;
    render(<ExploreScreen navigation={nav()} />);
    expect(ranking.asked.at(-1)).toEqual(['first', 'second']);
    const first = screen.getByText('List first');
    expect(screen.getByText('List second').compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('List elsewhere')).toBeNull();
  });

  it('still offers the heart on somebody else’s list', () => {
    state.uid = 'u1';
    state.places.data = [place('p1')];
    state.cols.data = [collection('theirs', ['p1'], { owner_id: 'u2' } as Partial<Collection>)];
    render(<ExploreScreen navigation={nav()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Like this collection' }));
    expect(spies.toggleLike).toHaveBeenCalledWith({ id: 'id-theirs', slug: 'theirs' });
  });

  it('draws no heart on a list without an id, and prints no zero tally', () => {
    state.places.data = [place('p1')];
    state.cols.data = [collection('bars', ['p1'], { id: undefined } as Partial<Collection>)];
    state.likes = { bars: 0 };
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.queryByRole('button', { name: 'Like this collection' })).toBeNull();
    expect(screen.queryByText('0')).toBeNull();
  });
});


describe('the status bar over the photograph', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  // Light type over the hero's dark scrim whatever the theme; past it, the
  // scheme's own ink — which on the paper theme is dark.
  it('wears light ink over the hero and hands back the scheme’s past it', () => {
    state.scheme = 'light';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('light', true);
    scrollTo(2000);
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('dark', true);
    scrollTo(0);
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('light', true);
  });

  // The page's ground under the clock (owner's screenshot, 12 Nov 2026):
  // clear over the photograph, opaque by the moment the clock turns dark,
  // so dark ink never sits on a picture. The insets are zero here, so the
  // clock turns 44pt before the hero's foot, and the ground fades in over
  // the 44pt before that.
  it('lays the page under the clock as the ink turns dark, and not before', () => {
    state.scheme = 'light';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const heroH = Math.min(500, Math.max(330, Math.round(Dimensions.get('window').height * 0.48)));
    const turn = heroH - 44;
    const veil = () => Number(getComputedStyle(screen.getByTestId('explore-status-veil')).opacity);
    expect(veil()).toBe(0);
    // The page's own ground, the pinned row's colour, so the two meet clean.
    const hex = String(colors.bg).match(/^#(\w\w)(\w\w)(\w\w)$/)!.slice(1).map((h) => parseInt(h, 16));
    expect(getComputedStyle(screen.getByTestId('explore-status-veil')).backgroundColor)
      .toBe(`rgb(${hex.join(', ')})`);
    scrollTo(turn - 44);
    expect(veil()).toBe(0);
    scrollTo(turn - 22);
    expect(veil()).toBeCloseTo(0.5, 2);
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('light', true);
    scrollTo(turn + 1);
    expect(veil()).toBe(1);
    expect(spies.setStatusBarStyle).toHaveBeenLastCalledWith('dark', true);
  });

  // The photograph ends on the page's sheet (owner, 28 Nov 2026): square
  // to the screen's edges, a wash that leaves the picture's foot a
  // picture, and the page risen 18 over it with two round corners — the
  // person page's cover ends the same way.
  it('ends the photograph on the page’s sheet, under a wash that stops short of black', () => {
    state.scheme = 'light';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const sheet = screen.getByTestId('explore-hero-sheet');
    const hero = sheet.parentElement!;
    expect(hero.lastElementChild).toBe(sheet);
    expect(hero.contains(screen.getByTestId('explore-hero-words'))).toBe(true);
    const box = viewStyleOf(hero);
    expect(box.borderBottomLeftRadius).toBeUndefined();
    expect(box.borderBottomRightRadius).toBeUndefined();
    const dress = viewStyleOf(sheet);
    expect(dress).toMatchObject({ height: photoSheet.rise, borderTopLeftRadius: photoSheet.round, borderTopRightRadius: photoSheet.round, overflow: 'hidden' });
    expect(dress.backgroundColor).toBe(colors.bg);
    // 24 from the sheet's edge to the content, as from the photograph's
    // before: the sheet and what is left under it.
    expect(photoSheet.rise + Number(box.marginBottom)).toBe(space.titleToContent);
    // The wash: enough for light ink on a white photograph (0.54 for
    // 4.5:1, computed), and no more than 0.85 — at 0.97 the last fifth
    // of the picture was black.
    const foot = Number(String((propsWhere((p) => p.testID === 'explore-hero-scrim').colors as string[]).at(-1)).match(/([\d.]+)\)$/)![1]);
    expect(foot).toBeGreaterThanOrEqual(0.8);
    expect(foot).toBeLessThanOrEqual(0.85);
    // Paper has no glow, so nothing is drawn in the sheet's window.
    expect(screen.getByTestId('explore-hero-sheet-glow').childElementCount).toBe(0);
  });

  // In the dark theme the page glows behind the list (`AmbientWarmth`),
  // fixed to the screen. The sheet shows a second copy, held where the
  // first is, or it would be a flat band across the glow.
  it('shows the page’s glow through the sheet in the dark theme, held to the screen as the page scrolls', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const heroH = Math.min(500, Math.max(330, Math.round(Dimensions.get('window').height * 0.48)));
    const glow = screen.getByTestId('explore-hero-sheet-glow');
    expect(glow.childElementCount).toBe(1);
    const lift = () => Number(getComputedStyle(glow).transform.match(/translateY\((-?[\d.]+)px\)/)![1]);
    // At rest the sheet's top is `heroH − 18` down the screen, and the
    // copy is lifted by that to hang from the screen's top.
    expect(lift()).toBe(photoSheet.rise - heroH);
    // The sheet goes up with the page; the copy comes down by as much.
    scrollTo(100);
    expect(lift()).toBe(photoSheet.rise - heroH + 100);
  });

  it('draws no ground under the clock on the map, whose bar has its own', async () => {
    state.places.data = [place('a', { lat: 21, lng: 105 })];
    render(<ExploreScreen navigation={nav()} />);
    expect(screen.getByTestId('explore-status-veil')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Map' })); });
    expect(screen.queryByTestId('explore-status-veil')).toBeNull();
  });

  // The hero's words fade before they reach the clock: from 24pt short
  // of it until 60% of the block has gone under. Nothing fades before the
  // block is measured.
  it('fades the hero’s words as they reach the clock, once it knows where they are', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const words = () => screen.getByTestId('explore-hero-words');
    const opacity = () => Number(getComputedStyle(words()).opacity || '1');
    scrollTo(250);
    expect(opacity()).toBe(1);
    scrollTo(0);
    type Fiber = { return: Fiber | null; memoizedProps: Record<string, unknown> };
    const key = Object.keys(words()).find((k) => k.startsWith('__reactFiber'))!;
    let f = (words() as unknown as Record<string, Fiber>)[key];
    while (f && !(f.memoizedProps.testID === 'explore-hero-words' && typeof f.memoizedProps.onLayout === 'function')) f = f.return!;
    act(() => { (f.memoizedProps.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: 200, height: 150 } } }); });
    // 200 − 24 = 176 to 200 + 90 = 290.
    scrollTo(176);
    expect(opacity()).toBe(1);
    scrollTo(233);
    expect(opacity()).toBeCloseTo(0.5, 2);
    scrollTo(290);
    expect(opacity()).toBe(0);
  });

  // The dateline and search sit 6pt under the clock, so they go first:
  // from rest until 60% of the 44pt row is under it (owner's screenshot,
  // 12 Nov 2026, 07:59 — the pill under the time at ~37pt down).
  it('fades the dateline and search from the first point of scroll', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const opacity = () => Number(getComputedStyle(screen.getByTestId('explore-hero-top')).opacity || '1');
    expect(opacity()).toBe(1);
    // 6 + 26.4 = 32.4: halfway is 16.2.
    scrollTo(16.2);
    expect(opacity()).toBeCloseTo(0.5, 2);
    scrollTo(32.4);
    expect(opacity()).toBe(0);
    scrollTo(0);
    expect(opacity()).toBe(1);
    // Search is still inside it, and still opens search.
    expect(screen.getByTestId('explore-hero-top').contains(screen.getByTestId('explore-search'))).toBe(true);
  });

  it('repaints once per crossing, not on every scroll frame', () => {
    state.scheme = 'light';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    scrollTo(1000);
    const after = spies.setStatusBarStyle.mock.calls.length;
    scrollTo(1500);
    scrollTo(2000);
    expect(spies.setStatusBarStyle.mock.calls.length).toBe(after);
  });
});

// The heading and its category row read as one cluster (owner, 12 Nov
// 2026): 8 less under the heading than the app's 16, and 14 rather than
// 10 under the row, before the first card.
describe('the Places heading and its row', () => {
  it('sits the row nearer its heading and further from the first card', () => {
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    const head = screen.getByText('Places').parentElement as HTMLElement;
    const bar = head.parentElement as HTMLElement;
    expect(getComputedStyle(head).marginBottom).toBe('8px');
    expect(getComputedStyle(bar).paddingBottom).toBe('14px');
    // The pin is still placed by the bar's top, which did not move.
    expect(getComputedStyle(bar).paddingTop).toBe('10px');
  });
});

describe('pull to refresh', () => {
  // The shelf's read is a promise even signed out, so a pull is not done
  // until it has answered.
  const answered = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });

  it('reloads the catalog and spins only for the pull it started', async () => {
    state.places.data = [place('a')];
    const { rerender } = render(<ExploreScreen navigation={nav()} />);
    expect(listProps().refreshing).toBe(false);
    act(() => { listProps().onRefresh(); });
    expect(spies.reload).toHaveBeenCalledOnce();
    expect(listProps().refreshing).toBe(true);
    // The fetch it started is in flight, then settles.
    state.places = { ...state.places, loading: true };
    rerender(<ExploreScreen navigation={nav()} />);
    expect(listProps().refreshing).toBe(true);
    state.places = { ...state.places, loading: false };
    rerender(<ExploreScreen navigation={nav()} />);
    await answered();
    expect(listProps().refreshing).toBe(false);
  });

  // The owner's pull (26 Nov 2026): a third person's check-in landed, the
  // catalog came back, and the shelf did not — it had not been asked.
  it('asks again for everything the page shows, the shelves too', async () => {
    state.uid = 'me';
    state.places.data = [place('a')];
    render(<ExploreScreen navigation={nav()} />);
    await answered();
    expect(spies.fetchHighlights).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('checkin-shelf')).toBeNull();
    state.highlights = ['a', 'b', 'c'].map((id) => ({
      id, place_slug: `s-${id}`, place: { name_en: id, name_vi: '', i18n: null }, handle: id, full_name: id,
      avatar_url: null, note: null, likes: 0, liked: false, visitors: 1,
      faces: [{ handle: id, full_name: id, avatar_url: null }],
      photo: { id: `p${id}`, path: `u/${id}.jpg`, width: 1, height: 1 }, cover: null,
    }));
    act(() => { listProps().onRefresh(); });
    expect(spies.reload).toHaveBeenCalledOnce();
    expect(spies.reloadCols).toHaveBeenCalledOnce();
    expect(spies.reloadLikes).toHaveBeenCalledOnce();
    expect(spies.fetchHighlights).toHaveBeenCalledTimes(2);
    await answered();
    expect(screen.getAllByTestId('checkin-shelf-card')).toHaveLength(3);
  });

  // Off once every read has settled, not the first: the places are back
  // while the collections are still on their way.
  it('spins until the shelves are back as well as the places', async () => {
    state.places.data = [place('a')];
    const { rerender } = render(<ExploreScreen navigation={nav()} />);
    act(() => { listProps().onRefresh(); });
    state.places = { ...state.places, loading: false };
    state.cols = { ...state.cols, loading: true };
    rerender(<ExploreScreen navigation={nav()} />);
    await answered();
    expect(listProps().refreshing).toBe(true);
    state.cols = { ...state.cols, loading: false };
    rerender(<ExploreScreen navigation={nav()} />);
    expect(listProps().refreshing).toBe(false);
  });

  it('does not spin for a background refresh nobody pulled', () => {
    state.places = { ...state.places, loading: true, data: [place('a')] };
    render(<ExploreScreen navigation={nav()} />);
    expect(listProps().refreshing).toBe(false);
  });
});

describe('the scroll nudge', () => {
  const long = () => Array.from({ length: 6 }, (_, i) => place(`p${i}`));
  // Mounted only while offered or fading out (`DockSlot`): absent is
  // away, and once there its fade says whether it has arrived.
  const shown = () => {
    let el: HTMLElement | null = screen.queryByText('Not finding it?');
    if (!el) return false;
    while (el && !el.style.opacity) el = el.parentElement;
    return el?.style.opacity === '1';
  };
  const settle = () => act(() => { vi.advanceTimersByTime(400); });

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('offers search and add once the reader is deep and the tab bar has left', () => {
    state.ducked = true;
    state.places.data = long();
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    settle();
    expect(shown()).toBe(false);
    seeCards(3, 2, null, 4);
    settle();
    expect(shown()).toBe(true);
    expect(screen.getByText('Search, or add your own')).toBeTruthy();
    // The dock's pill is `AddPill`, the 44pt one, as in Gallery's header:
    // the dock around it is a button to Search, so a small pill sent near
    // misses there. It has the one height now (the button scale, owner,
    // 28 Oct 2026), pinned in add.ui.test. Its word is "+ New", every making pill's word (owner, 25 Oct
    // 2026), and VoiceOver hears what it makes: "New place".
    const add = screen.getByRole('button', { name: 'New place' });
    expect(add.textContent).toBe('New');
    fireEvent.click(add);
    expect(navigation.navigate).toHaveBeenCalledWith('AddPlace');
    fireEvent.click(screen.getByText('Not finding it?'));
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
  });

  it('stays away while the tab bar holds the dock', () => {
    state.places.data = long();
    render(<ExploreScreen navigation={nav()} />);
    seeCards(3);
    settle();
    expect(shown()).toBe(false);
  });

  it('stays away until two cards have passed overhead', () => {
    state.ducked = true;
    state.places.data = long();
    render(<ExploreScreen navigation={nav()} />);
    seeCards(1, 2);
    settle();
    expect(shown()).toBe(false);
  });

  // Between frames the list reports an empty set, which says nothing about
  // where the reader is: it must neither withdraw the offer nor raise it.
  it('reads an empty viewability batch as no news', () => {
    state.ducked = true;
    state.places.data = long();
    render(<ExploreScreen navigation={nav()} />);
    seeCards(0, 1);
    seeCards();
    settle();
    expect(shown()).toBe(false);
    seeCards(3);
    seeCards();
    settle();
    expect(shown()).toBe(true);
  });

  it('never appears on a list too short to get lost in', () => {
    state.ducked = true;
    state.places.data = long().slice(0, 4);
    render(<ExploreScreen navigation={nav()} />);
    seeCards(3);
    settle();
    expect(shown()).toBe(false);
  });

  it('withdraws when the reader scrolls back near the top', () => {
    state.ducked = true;
    state.places.data = long();
    render(<ExploreScreen navigation={nav()} />);
    seeCards(3);
    settle();
    expect(shown()).toBe(true);
    scrollTo(100);
    settle();
    expect(shown()).toBe(false);
  });

  it('starts its beat over when the screen is focused again', () => {
    state.ducked = true;
    state.places.data = long();
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    seeCards(3);
    settle();
    expect(shown()).toBe(true);
    act(() => { navigation.focus(); });
    settle();
    expect(shown()).toBe(false);
  });
});

describe('signup highlight tour', () => {
  it('returns a remembered map view to the list before looking for search', async () => {
    await AsyncStorage.setItem('citycrew.explore.view', 'map');
    state.places.data = [place('p1', { lat: 21, lng: 105 })];
    const navigation = nav();
    const view = render(<ExploreScreen navigation={navigation} />);
    await screen.findByTestId('places-map');
    tourState.step = 0; view.rerender(<ExploreScreen navigation={navigation} />);
    await screen.findByTestId('explore-list');
    expect(screen.queryByTestId('places-map')).toBeNull();
  });
  // Five steps since 21 Nov 2026, Explore driving the pages: search here,
  // a real place for save, Collections on Community, nothing for the
  // profile tab, and the planner last.
  it('keeps search in view, opens a real place, then Collections on Community, your own page, then the planner', () => {
    state.places.data = [place('p1')];
    const navigation = nav();
    const view = render(<ExploreScreen navigation={navigation} />);
    const ref = spies.useScrollToTop.mock.calls.at(-1)?.[0] as { current: { getScrollResponder: () => unknown } };
    const scroll = vi.fn();
    vi.spyOn(ref.current, 'getScrollResponder').mockReturnValue({ scrollTo: scroll });
    tourState.step = 0;
    measureHeader(600);
    expect(scroll).toHaveBeenLastCalledWith({ y: 0, animated: false });
    tourState.step = 1; view.rerender(<ExploreScreen navigation={navigation} />);
    expect(navigation.navigate).toHaveBeenCalledWith('PlaceDetail', { slug: 'p1' });
    tourState.step = 2; view.rerender(<ExploreScreen navigation={navigation} />);
    expect(navigation.popToTop).toHaveBeenCalledOnce();
    expect(spies.goTo).toHaveBeenLastCalledWith('Collections', { screen: 'CollectionsHome', params: { tab: 'community', at: expect.any(Number) } });
    spies.goTo.mockClear();
    tourState.step = 3; view.rerender(<ExploreScreen navigation={navigation} />);
    expect(spies.goTo).toHaveBeenCalledExactlyOnceWith('Profile', { screen: 'ProfileHome' });
    spies.goTo.mockClear();
    tourState.step = 4; view.rerender(<ExploreScreen navigation={navigation} />);
    expect(spies.goTo).toHaveBeenCalledExactlyOnceWith('Ideas', { screen: 'IdeasHome' });
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    tourState.step = -1; view.rerender(<ExploreScreen navigation={navigation} />);
  });
  it('skips the save example when there are no real places', () => {
    state.places.data = [];
    const navigation = nav();
    render(<ExploreScreen navigation={navigation} />);
    tourState.step = 1; measureHeader(600);
    expect(tourState.next).toHaveBeenCalledOnce();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });
});
