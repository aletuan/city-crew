// @vitest-environment jsdom
//
// One collection, opened. What is pinned here is who is allowed to do what
// to it, and that every control does what its label says:
//
// - the owner's list says Private, Friends or Public under the handle at
//   the head of its card, after the list's age, and that word opens the
//   sheet that changes it; an overflow menu with Add /
//   Plan a trip / Edit / Share / Delete, and Add and Plan in the dock once
//   the card has scrolled away;
// - somebody else's list credits its curator, offers a heart that likes or
//   unlikes it, and a menu of Save a copy / Share / Report — never Edit or
//   Delete;
// - signed out, the heart and "Save a copy" open the sign-in sheet rather
//   than failing;
// - publishing is refused (as a sentence, not a Postgres code) while places
//   are still under review — the Public row is dimmed and says why — and
//   otherwise flips the flag, reloads both catalogs and says so in a
//   banner that goes by itself after three seconds;
// - reordering happens on the list itself: the owner holds a card and
//   drags it to where it lands (or uses VoiceOver's Move up / Move down),
//   a tip under the title says so, and the order saves itself a beat
//   after the last move, the whole sequence in one write;
// - deleting is behind a confirmation and tells the taste profile;
// - either menu turns the cards into a grid of tiles and back, and the
//   choice is the reader's, kept for every list; on the owner's own list
//   a tile is held and dragged as a card is, across and down.
//
// Mocks sit at the screen's own seams: the `lib/*` hooks it reads and the
// `lib/data` writes it calls. `membersOf` and `publishBlockers` stay real,
// because which places count as "blocking" is exactly the rule the banner
// has to agree with. `PlaceCard` is a stand-in that names its place — it
// has its own rendering concerns and what this screen owes it is the tap.
// `PlaceTile` is one too, for the same reason.

import React from 'react';
import {
  AccessibilityInfo, Alert, Dimensions, FlatList, PanResponder, type PanResponderCallbacks,
  StyleSheet, type StyleProp, type TextStyle,
} from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { act, cleanup, fireEvent, fontSizeOf, render, screen, textStyleOf, viewStyleOf, waitFor, within } from '../uitest/render';
import type { Nav, RootRoute } from '../nav';
import type { Collection, Place } from '../lib/types';
import { CATEGORIES } from '../lib/categories';
import { colors, space, type } from '../theme';
import { changes } from '../lib/commentsChanged';
import { guideGrant } from '../lib/guideGrant';
import { LIFT_SCALE } from '../components/useListDrag';
import { CHIP_H, CHIP_SLOP, PHOTO_GROUND } from '../components/ui';
import { appFlags } from '../lib/flags';

const spies = vi.hoisted(() => ({
  goTo: vi.fn(),
  reloadLikes: vi.fn(),
  copyCounts: vi.fn(),
  deleteCollection: vi.fn(async (_slug: string) => {}),
  reorderCollection: vi.fn(async (_slug: string, _slugs: string[]) => {}),
  removePlaceFromCollection: vi.fn(async (_slug: string, _place: string, _id?: string) => {}),
  addPlaceToCollection: vi.fn(async (_slug: string, _place: string, _at?: number, _id?: string) => {}),
  say: vi.fn(),
  setCollectionPublic: vi.fn(async (_slug: string, _next: boolean) => {}),
  toggleLike: vi.fn(async (_c: { id: string; slug: string }) => {}),
  askToSignIn: vi.fn(),
  mineReload: vi.fn(),
  colsReload: vi.fn(),
  sharedReload: vi.fn(),
  sharedFor: vi.fn((_id: string | null | undefined) => {}),
  placesReload: vi.fn(),
  note: vi.fn(),
  report: vi.fn(),
  canReport: vi.fn((_t: { kind: string; id: string; ownerId?: string | null }) => true),
  profileLookup: vi.fn((_h: string | null) => ({ data: null as null | { id?: string; full_name?: string; avatar_url: string }, loading: false })),
  blockUser: vi.fn(async (_id: string) => {}),
  setShares: vi.fn(async (_id: string, _add: readonly string[], _remove: readonly string[]) => {}),
  sharesReload: vi.fn(),
  sharesFor: vi.fn((_id: string | null | undefined) => {}),
  shipsReload: vi.fn(),
  prefetchActivity: vi.fn((_reader: string | null | undefined, _list: { id?: string } | null | undefined) => {}),
  countView: vi.fn(async (_id: string) => {}),
}));

const state = vi.hoisted(() => ({
  uid: 'me' as string | null,
  ducked: false,
  profile: { handle: 'andy', avatar_url: '' } as { handle: string; avatar_url: string },
  mine: [] as unknown[],
  cols: [] as unknown[],
  shared: [] as unknown[],
  sharedLoading: false,
  places: [] as unknown[],
  colsLoading: false,
  mineLoading: false,
  placesLoading: false,
  likes: {} as Record<string, number>,
  myLikes: [] as string[],
  cachedAvatar: null as string | null,
  city: { id: 'hanoi' } as { id: string } | null,
  lang: 'en' as 'en' | 'vi' | 'ja',
  // The owner's share rows (`useMyListShares`), and the crew the picker
  // lists — accepted friends of 'me', their faces, and the blocked.
  shares: [] as { collection_id: string; user_id: string; created_at: string }[],
  ships: [] as { requester: string; addressee: string; status: string; created_at: string }[],
  blocks: [] as string[],
  people: {} as Record<string, { id: string; handle: string; full_name: string; avatar_url: string }>,
}));

vi.mock('../lib/auth', () => {
  const m = {
    useAuth: () => ({ session: state.uid ? { user: { id: state.uid } } : null, userId: state.uid, profile: state.profile }),
  };
  const all = () => (m as { useAuth: () => object }).useAuth();
  return { ...m, useSession: all, useProfile: all, useAuthActions: all, useAuthEvent: () => {} };
});
vi.mock('../lib/i18n', () => ({
  // The real fallback order, so a test can switch language and the screen
  // chooses its text the way it does in the app.
  useI18n: () => ({
    lang: state.lang,
    setLang: () => {},
    t: (en: string | null, vi: string | null, ja: string | null) => {
      if (state.lang === 'vi') return vi ?? en ?? '';
      if (state.lang === 'ja') return ja ?? en ?? vi ?? '';
      return en ?? vi ?? '';
    },
  }),
}));
vi.mock('../lib/catalog', () => ({
  useCollections: () => ({ data: state.cols, loading: state.colsLoading, reload: spies.colsReload }),
  usePlaces: () => ({ data: state.places, loading: state.placesLoading, reload: spies.placesReload }),
  useLikes: () => ({ likes: state.likes, myLikes: state.myLikes, toggleLike: spies.toggleLike, reloadLikes: spies.reloadLikes }),
  useCuratorAvatar: () => state.cachedAvatar,
}));
vi.mock('../lib/save', () => {
  const useSave = () => ({
    mine: { data: state.mine, loading: state.mineLoading, reload: spies.mineReload },
    askToSignIn: spies.askToSignIn,
    isSaved: () => false,
    save: vi.fn(),
  });
  return { useSave, useMyLists: () => (useSave() as { mine?: unknown }).mine, useSaveActions: () => useSave() };
});
vi.mock('../lib/city', () => {
  const m = { useCity: () => ({ city: state.city }) };
  const all = () => (m as { useCity: () => object }).useCity();
  return { ...m, useCurrentCity: all, useCityList: all };
});
vi.mock('../nav', async (orig) => ({ ...(await orig<Record<string, unknown>>()), goTo: spies.goTo }));
vi.mock('../lib/tasteProfile', () => ({ useNoteEvent: () => spies.note }));
// The line at the foot, said to a spy: what it says and what its door does.
vi.mock('../lib/notice', () => ({ useNotice: () => ({ note: null, say: spies.say, dismiss: () => {} }) }));
vi.mock('../lib/data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  deleteCollection: spies.deleteCollection,
  reorderCollection: spies.reorderCollection,
  removePlaceFromCollection: spies.removePlaceFromCollection,
  addPlaceToCollection: spies.addPlaceToCollection,
  setCollectionPublic: spies.setCollectionPublic,
  useProfileByHandle: spies.profileLookup,
  usePrefetchOwnListActivity: spies.prefetchActivity,
  blockUser: spies.blockUser,
  setShares: spies.setShares,
  useMyListShares: (id: string | null | undefined) => {
    spies.sharesFor(id);
    return { data: state.shares, loading: false, reload: spies.sharesReload };
  },
  useSharedWithMe: (id: string | null | undefined) => {
    spies.sharedFor(id);
    return { data: state.shared, loading: state.sharedLoading, reload: spies.sharedReload };
  },
}));
// The count itself, under the real `useCountView`: what is under test
// here is when this page counts an open, not how the call is made.
// How many people copied each public list, for the copy button's figure.
const copyRows = vi.hoisted(() => ({ rows: [] as { slug: string; copies: number }[] }));
vi.mock('../lib/data/stats', () => ({
  recordCollectionView: spies.countView,
  fetchCopyCounts: async () => { spies.copyCounts(); return copyRows.rows; },
}));
// What the door to the comments asks for its figure, when it is drawn.
vi.mock('../lib/data/comments', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fetchPreviews: async () => ({ c1: { n: 2, latest: [] } }),
}));
vi.mock('../lib/crew', () => ({
  useCrew: () => ({
    ships: { data: state.ships, reload: spies.shipsReload },
    blocks: { data: state.blocks },
    people: state.people,
    mutual: {},
  }),
}));
// Whether this binary can draw a map: the Map button's condition.
const mapState = vi.hoisted(() => ({ canDrawMap: true }));
vi.mock('../components/MiniMap', () => ({ get canDrawMap() { return mapState.canDrawMap; } }));
vi.mock('../components/reportFlow', () => ({
  useReport: () => ({ report: spies.report, canReport: spies.canReport, node: null }),
}));
vi.mock('../components/tabBarDuck', () => ({ useDuckOnScroll: () => undefined, useTabBarDucked: () => state.ducked }));
// A props-recorder for the card: its looks are its own suite's business.
// Filed by slug on every render, so a test can play the accessibility
// actions VoiceOver would on the card as last drawn.
type CardProps = {
  place: { slug: string; name_en: string };
  onPress: () => void;
  chip?: string | null;
  onLongPress?: (e: { nativeEvent: { pageX?: number; pageY: number } }) => void;
  delayLongPress?: number;
  onPressOut?: () => void;
  accessibilityHint?: string;
  accessibilityActions?: { name: string; label: string }[];
  onAccessibilityAction?: (e: { nativeEvent: { actionName: string } }) => void;
};
const cardProps = vi.hoisted(() => new Map<string, CardProps>());
// And how many times each card and tile was drawn, by slug.
const draws = vi.hoisted(() => new Map<string, number>());
const drew = (slug: string) => draws.set(slug, (draws.get(slug) ?? 0) + 1);
vi.mock('../components/PlaceCard', async () => {
  const { Pressable, Text } = await import('react-native');
  return {
    default: (p: CardProps) => {
      cardProps.set(p.place.slug, p);
      drew(p.place.slug);
      return (
        <Pressable accessibilityRole="button" onPress={p.onPress}>
          <Text>{`card:${p.place.name_en}`}</Text>
        </Pressable>
      );
    },
  };
});

// Which view a list opens in when the reader has chosen none. The app's
// own is the grid (owner, 22 Oct 2026); most of this file is about the
// cards — their drag, their dock, their chips — so it opens on them unless
// a test is about the default, which clears this and gets the screen's
// own. Only the fallback is changed: what is stored, and whether anything
// is, stays the real hook's.
const views = vi.hoisted(() => ({ fallback: 'list' as 'list' | null }));
vi.mock('../lib/stored', async (orig) => {
  const real = await orig<typeof import('../lib/stored')>();
  return {
    ...real,
    // The view's key, whoever is reading: the phone's, or a reader's own.
    useStored: ((key: string | null, fallback: unknown, codec: never) => real.useStored(
      key, key?.startsWith('citycrew.collection.view') && views.fallback ? views.fallback : fallback, codec,
    )) as typeof real.useStored,
  };
});

// The same for the grid's tile, filed by slug as it is last drawn, with
// the testID the screen gives it so a test can find and tap it.
type TileProps = CardProps & { testID?: string; size: number };
const tileProps = vi.hoisted(() => new Map<string, TileProps>());
vi.mock('../components/PlaceTile', async () => {
  const { Pressable, Text } = await import('react-native');
  return {
    default: (p: TileProps) => {
      tileProps.set(p.place.slug, p);
      drew(p.place.slug);
      return (
        <Pressable accessibilityRole="button" onPress={p.onPress} testID={p.testID}>
          <Text>{`tile:${p.place.name_en}`}</Text>
        </Pressable>
      );
    },
  };
});

import CollectionDetailScreen from './CollectionDetailScreen';
import { sendRows } from './collectionDetail/Share';

// The list's drag responder, as the screen made it: the real one, with
// its callbacks kept so a test can play the touch system's side. The
// hold is the card's own long press (the stand-in above records it); the
// responder then claims the touch on the finger's first move, is granted
// it, and hears every move and the release.
const responder = vi.hoisted(() => ({ config: null as null | PanResponderCallbacks }));
const realCreate = PanResponder.create.bind(PanResponder);
vi.spyOn(PanResponder, 'create').mockImplementation((config) => {
  responder.config = config;
  return realCreate(config);
});

// The screen's `Alert` is react-native-web's; spy on that object.
const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => {});

const live = { is_published: true, review_status: 'approved' };
const place = (slug: string, name: string, over: Partial<Place> = {}): Place => ({
  slug, name_en: name, name_vi: name, name_ja: null, neighborhood_en: `${name} area`, place_photos: [],
  ...live, ...over,
} as unknown as Place);

const PHO = place('pho', 'Pho 10');
const CAFE = place('cafe', 'Cafe Giang');
const MUSEUM = place('museum', 'Fine Arts Museum', { neighborhood_en: null } as Partial<Place>);

const collection = (over: Partial<Collection> = {}, members: Place[] = [PHO, CAFE, MUSEUM]): Collection => ({
  id: 'c1', slug: 'old-quarter', title_en: 'Old Quarter eats', title_vi: 'vi', title_ja: null,
  desc_en: 'Where we eat.', desc_vi: null, desc_ja: null,
  curator_handle: null, cover: null, owner_id: 'me', is_public: false, city_id: 'hanoi',
  collection_places: members.map((m, i) => ({ sort_order: i, places: { slug: m.slug } })),
  ...over,
} as Collection);

/** Somebody else's public list, arriving through the public query. */
const theirs = (over: Partial<Collection> = {}, members?: Place[]) => collection({
  owner_id: 'curator', is_public: true, curator_handle: '@hanoicrew', ...over,
}, members);

const focusListeners: (() => void)[] = [];
const nav = () => {
  focusListeners.length = 0;
  const parent = { navigate: vi.fn() };
  const n = {
    navigate: vi.fn(), push: vi.fn(), goBack: vi.fn(), getParent: vi.fn(() => parent), setOptions: vi.fn(), setParams: vi.fn(),
    // The dock hands its slot back on focus; a test fires it through here.
    addListener: vi.fn((_e: string, cb: () => void) => { focusListeners.push(cb); return () => {}; }),
  };
  return { n: n as unknown as Nav, parent, raw: n };
};

const show = (slug = 'old-quarter', seen?: 'public' | 'friends' | 'private') => {
  const navigation = nav();
  render(
    <CollectionDetailScreen
      navigation={navigation.n}
      route={{ params: { slug, seen } } as RootRoute<'CollectionDetail'>}
    />,
  );
  return navigation;
};

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const openMenu = () => fireEvent.click(button('More'));

/** The props of the first committed element `pick` accepts — reached
 *  through the fiber tree, since a list's own gestures (a scroll, a pull)
 *  have no jsdom counterpart. */
const propsWhere = (pick: (p: Record<string, unknown>) => boolean): Record<string, unknown> => {
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
  const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
  const stack: Fiber[] = [host[key].stateNode.current];
  while (stack.length) {
    const fb = stack.pop()!;
    const p = fb.memoizedProps;
    if (p && typeof p === 'object' && pick(p)) return p;
    if (fb.sibling) stack.push(fb.sibling);
    if (fb.child) stack.push(fb.child);
  }
  throw new Error('nothing matched');
};
/**
 * The ⋯'s sheet (13 Nov 2026; an anchored popover until then): its rows,
 * each named `collection-menu-*` and labelled with its title, in the order
 * drawn. Read through the open modal, so a label that is also on the page
 * — "Add place" is the grid's first cell too — is never mistaken for one.
 */
const menuRows = () => [...document.querySelectorAll<HTMLElement>('[aria-modal] [data-testid^="collection-menu-"]')];
/** The sheet's row titles, in order. */
const menuTitles = () => menuRows().map((r) => r.getAttribute('aria-label'));
/** A row of the sheet, by its title; a test fails here if it is not there. */
const menuRow = (title: string) => {
  const row = menuRows().find((r) => r.getAttribute('aria-label') === title);
  if (!row) throw new Error(`no "${title}" in the sheet: ${menuTitles().join(', ')}`);
  return row;
};
/**
 * Press a row of the sheet. A row runs its act 220ms after the sheet
 * starts to close (`SheetRows`), so the clock is wound past it — a fake
 * one for the press alone, if the test is on the real one.
 */
const pick = (title: string) => {
  const real = !vi.isFakeTimers();
  if (real) vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    fireEvent.click(menuRow(title));
    act(() => { vi.advanceTimersByTime(220); });
  } finally {
    if (real) vi.useRealTimers();
  }
};

/**
 * Finish the menu's fade. jsdom runs no CSS animations, so react-native-web's
 * modal never hears its `animationend` and a closed menu would stay mounted.
 * The listener sits on some wrapper above the dialog; it ignores events not
 * aimed at itself, so each ancestor is told in turn.
 */
const endModalFade = () => {
  for (let el = document.querySelector('[aria-modal]')?.parentElement; el; el = el.parentElement) {
    fireEvent.animationEnd(el);
  }
};

/**
 * Choose who can see the list: the word at the card's foot opens the
 * sheet, and a row is pressed. The row runs its choice 220ms after the
 * sheet starts to close (see `SheetRows`), so the clock is wound past it.
 */
const chooseVisibility = (key: 'public' | 'private' | 'friends') => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    pickVisibility(key);
  } finally {
    vi.useRealTimers();
  }
};
/** The same, for a test already on the fake clock. */
const pickVisibility = (key: 'public' | 'private' | 'friends') => {
  fireEvent.click(screen.getByTestId('collection-share'));
  fireEvent.click(screen.getByTestId(`sheet-action-${key}`));
  act(() => { vi.advanceTimersByTime(220); });
};

/** Press a button in the last alert shown, by its label. */
const pressInAlert = (label: string) => {
  const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
  buttons.find((b) => b.text === label)!.onPress?.();
};

/**
 * A change of who sees the list landed, and said so the way the screen
 * says it (`said`): a success tick under the thumb and the sentence to
 * VoiceOver — and nothing drawn, because the word at the card's foot is
 * the record. The sentence on screen was a banner until 13 Nov 2026.
 */
const said = async (sentence: string) => {
  await waitFor(() => expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(sentence));
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Success);
  expect(screen.queryByText(sentence)).toBeNull();
};
/** A change that failed claims nothing: no tick, nothing to VoiceOver. */
const saidNothing = () => {
  expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  alert.mockImplementation(() => {});
  spies.deleteCollection.mockImplementation(async () => {});
  spies.reorderCollection.mockImplementation(async () => {});
  spies.setCollectionPublic.mockImplementation(async () => {});
  spies.canReport.mockImplementation(() => true);
  spies.blockUser.mockImplementation(async () => {});
  spies.setShares.mockImplementation(async () => {});
  spies.profileLookup.mockImplementation(() => ({ data: null, loading: false }));
  state.uid = 'me';
  state.ducked = false;
  state.profile = { handle: 'andy', avatar_url: '' };
  state.mine = [collection()];
  state.cols = [];
  state.shared = [];
  state.sharedLoading = false;
  state.places = [PHO, CAFE, MUSEUM];
  state.colsLoading = false;
  state.mineLoading = false;
  state.placesLoading = false;
  state.likes = {};
  state.myLikes = [];
  state.cachedAvatar = null;
  state.city = { id: 'hanoi' };
  state.lang = 'en';
  state.shares = [];
  state.ships = [];
  state.blocks = [];
  state.people = {};
  views.fallback = 'list';
});

describe('before the list is there', () => {
  it('shows a spinner, not "not found", while any catalog is still loading', () => {
    state.mine = [];
    state.mineLoading = true;
    show();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('Collection not found.')).toBeNull();
  });

  it('says the collection is not found once everything has loaded without it', () => {
    state.mine = [];
    const { raw } = show();
    expect(screen.getByText('Collection not found.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    // No empty-list invitation for a list that is not there.
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
    expect(screen.queryByText('No places in this collection yet.')).toBeNull();
    fireEvent.click(button('Back'));
    expect(raw.goBack).toHaveBeenCalled();
  });

  it('offers no menu for a list that is not found', () => {
    state.mine = [];
    show();
    expect(screen.getByText('Collection not found.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
  });

  it('holds the menu back while your own lists load, so the owner never gets the visitor menu', () => {
    // Your list is only in `mine` here — a private one is in nothing else —
    // so until it answers there is no row saying the list is yours.
    state.mine = [];
    state.mineLoading = true;
    show();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
    expect(screen.queryByText('Save a copy')).toBeNull();
  });

  it('finds a public list in the public catalog when it is not among your own', () => {
    state.mine = [];
    state.cols = [theirs()];
    show();
    expect(screen.getByText('Old Quarter eats')).toBeTruthy();
  });
});

// The way back as its glyph alone, hung past the margin so the ink meets
// the line the cards stand on (owner, 12 Nov 2026) — and since 13 Nov the
// header's only control: the ⋯ is the card's (see "the ⋯ in the card").
describe('the header controls', () => {
  const fills = (el: HTMLElement) => [el, ...el.querySelectorAll('*')]
    .map((n) => getComputedStyle(n as HTMLElement).backgroundColor)
    .filter((c) => c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent');
  const margins = (el: HTMLElement) => {
    const out: string[] = [];
    for (let n: HTMLElement | null = el; n && out.length < 6; n = n.parentElement) {
      const cs = getComputedStyle(n);
      out.push(`${cs.marginLeft}|${cs.marginRight}`);
    }
    return out.join(' ');
  };

  it('draws the way back bare, hung to its margin', () => {
    state.mine = [collection()];
    show();
    const back = screen.getByRole('button', { name: 'Back' });
    expect(fills(back)).toEqual([]);
    expect(margins(back)).toContain('-18px|');
  });

  it('keeps the way back and the title alone, mine or somebody else\u2019s', () => {
    for (const set of [() => { state.mine = [collection()]; }, () => { state.mine = []; state.cols = [theirs()]; }]) {
      set();
      show();
      const header = screen.getByTestId('collection-back').parentElement!;
      // The chevron, then the title's column, and nothing after them.
      expect(header.children).toHaveLength(2);
      expect(header.lastElementChild!.textContent).toBe('Old Quarter eats');
      expect(header.querySelectorAll('[role="button"]')).toHaveLength(1);
      expect(header.contains(screen.getByTestId('collection-more'))).toBe(false);
      cleanup();
    }
  });
});

// The ⋯ in the card's top right, where the pencil and the copy were
// (owner, 13 Nov 2026): on the button scale, its ink on the card's
// padding, on every list there is.
describe('the ⋯ in the card', () => {
  const card = () => screen.getByTestId(/^collection-desc(-empty)?$/);
  /** The flex row an element stands in. */
  const rowOf = (el: HTMLElement) => {
    let n: HTMLElement | null = el.parentElement;
    while (n && viewStyleOf(n).flexDirection !== 'row') n = n.parentElement;
    return n!;
  };

  it('stands at the end of the face’s row, on yours and on somebody else’s', () => {
    for (const set of [() => { state.mine = [collection()]; }, () => { state.mine = []; state.cols = [theirs()]; }]) {
      set();
      show();
      const more = screen.getByTestId('collection-more');
      expect(card().contains(more)).toBe(true);
      const row = rowOf(more);
      expect(row.contains(screen.getByTestId('collection-curator'))).toBe(true);
      expect(row.lastElementChild).toBe(more);
      // The face's row is the first of the words' block, the card's last
      // child since the cover became the card's head (22 Nov 2026).
      expect(row.parentElement).toBe(card().lastElementChild);
      expect(row.parentElement!.firstElementChild).toBe(row);
      cleanup();
    }
  });

  it('keeps its name, in either language', () => {
    show();
    expect(screen.getByTestId('collection-more').getAttribute('aria-label')).toBe('More');
    cleanup();
    state.lang = 'vi';
    show();
    expect(screen.getByTestId('collection-more').getAttribute('aria-label')).toBe('Tùy chọn khác');
  });

  it('is drawn `CHIP_H` tall, made 44 by `CHIP_SLOP`, 44 across, with no fill', () => {
    show();
    const more = screen.getByTestId('collection-more');
    const box = more.firstElementChild as HTMLElement;
    expect([viewStyleOf(box).width, viewStyleOf(box).height]).toEqual([44, CHIP_H]);
    expect(propsWhere((p) => p.testID === 'collection-more').hitSlop).toEqual(CHIP_SLOP);
    expect(getComputedStyle(box).backgroundColor).toMatch(/^(rgba\(0, 0, 0, 0\)|transparent|)$/);
    const glyph = more.querySelector('[data-icon="ellipsis-horizontal"]');
    expect(glyph?.getAttribute('data-color')).toBe(String(colors.textSecondary));
  });

  // The header's measure of the ⋯'s ink, 13 at 21pt in a 44 box, and
  // the 4 a 32pt box leaves each way on the 40pt face's row, which keeps
  // a faceless head the face's height too.
  it('hangs its ink to the card’s padding, and centres on the face', () => {
    show();
    const more = getComputedStyle(screen.getByTestId('collection-more'));
    expect([more.marginRight, more.marginTop, more.marginBottom]).toEqual(['-13px', '4px', '4px']);
    expect(getComputedStyle(rowOf(screen.getByTestId('collection-more'))).alignItems).toBe('center');
  });

  // The sheet the rest of the app's ⋯s open, headed with the list's name
  // as Visited's is with the visit's — not a popover hung off the button.
  it('opens the sheet, headed with the list’s name', () => {
    show();
    expect(document.querySelector('[aria-modal]')).toBeNull();
    openMenu();
    const title = screen.getByRole('heading', { name: 'Old Quarter eats' });
    expect(title.closest('[aria-modal]')).toBeTruthy();
    // The grabber, then the name: `ActionSheet`'s chrome.
    expect(title.previousElementSibling?.children).toHaveLength(0);
    expect(menuRows().length).toBeGreaterThan(0);
    // Each row is its name alone, with no sentence under it (owner,
    // 13 Nov 2026): a menu of acts, whose names say what they do.
    for (const row of menuRows()) {
      expect(row.textContent).toBe(row.getAttribute('aria-label'));
      // One line of text, not a title over an empty sentence.
      expect(row.querySelectorAll('[dir="auto"]')).toHaveLength(1);
      expect(row.getAttribute('aria-describedby') ?? row.getAttribute('aria-description')).toBeNull();
    }
    expect(menuRow('Edit collection').textContent).toBe('Edit collection');
  });

  // Nothing else in the corner: the pencil and the copy are rows of the
  // sheet now, and the corner is the ⋯'s alone.
  it('takes the pencil’s place on yours and the copy’s on somebody else’s', () => {
    show();
    expect(screen.queryByTestId('collection-desc-edit')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit description' })).toBeNull();
    expect(card().querySelector('[data-icon="create-outline"]')).toBeNull();
    cleanup();
    state.mine = [];
    state.cols = [theirs()];
    show();
    expect(screen.queryByTestId('collection-desc-copy')).toBeNull();
    // The copy's glyph on the card is the activity row's button since
    // 20 Nov 2026, not a control in the corner.
    expect(card().querySelectorAll('[data-icon="copy-outline"]')).toHaveLength(1);
    expect(screen.getByTestId('collection-copy').querySelector('[data-icon="copy-outline"]')).toBeTruthy();
  });
});

describe('your own list', () => {
  it('prints the title, description, places in sort order, and Private at the card\u2019s foot', () => {
    state.mine = [collection({
      collection_places: [
        { sort_order: 2, places: { slug: 'pho' } },
        { sort_order: 0, places: { slug: 'museum' } },
        { sort_order: 1, places: { slug: 'cafe' } },
      ],
    })];
    show();
    expect(screen.getByText('Old Quarter eats')).toBeTruthy();
    // One size for a page reached from another (owner, 12 Nov 2026).
    expect(fontSizeOf(screen.getByText('Old Quarter eats'))).toBe(20);
    expect(screen.getByText('Where we eat.')).toBeTruthy();
    const cards = screen.getAllByText(/^card:/).map((e) => e.textContent);
    expect(cards).toEqual(['card:Fine Arts Museum', 'card:Cafe Giang', 'card:Pho 10']);
    // Under the handle — not under the title, and not at the foot any
    // more (owner, 13 Nov 2026). The count is at the end of the kinds'
    // row, and the activity row under them holds no heart on a private
    // list. The way to its activity is in the ⋯ since 10 Dec 2026.
    // The state's mark alone, with no word (owner, 17 Nov 2026): the
    // padlock, named Private for VoiceOver.
    expect(screen.getByTestId('collection-meta').textContent).toBe('');
    expect(screen.getByTestId('collection-meta').querySelector('[data-icon="lock-closed-outline"]')).toBeTruthy();
    expect(screen.getByTestId('collection-activity').textContent).toBe('');
    expect(screen.queryByTestId('collection-count')).toBeNull();
    expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Private');
    expect(screen.queryByText('Public')).toBeNull();
    // Its heart, private as it is (owner, 10 Dec 2026): yours to press.
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
  });

  it('shows a description written only in Japanese to a Japanese reader', () => {
    state.lang = 'ja';
    state.mine = [collection({ desc_en: null, desc_vi: null, desc_ja: '旧市街で食べる。' })];
    show();
    expect(screen.getByText('旧市街で食べる。')).toBeTruthy();
  });

  it('says "place" for one, and "Public" once published', () => {
    state.mine = [collection({ is_public: true }, [PHO])];
    show();
    expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Public');
    expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Share, Public');
    expect(screen.getByTestId('collection-add-cell').getAttribute('aria-label')).toBe('Add place');
    expect(screen.queryByText(/Private/)).toBeNull();
  });

  // A curator may like their own list (owner, 17 Oct 2026): the same
  // heart, pressable, at any count.
  it('gives the owner of a public list the same heart, and it likes', () => {
    state.mine = [collection({ is_public: true })];
    state.likes = { 'old-quarter': 7 };
    show();
    expect(screen.getByText('7')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    expect(spies.toggleLike).toHaveBeenCalledWith(expect.objectContaining({ slug: 'old-quarter' }));
  });

  it('draws the owner\u2019s heart before anybody has liked the list', () => {
    state.mine = [collection({ is_public: true })];
    state.likes = {};
    show();
    const heart = screen.getByRole('button', { name: 'Like' });
    expect(heart.querySelector('[data-icon="heart-outline"]')).toBeTruthy();
    // And no zero beside it.
    expect(heart.textContent).toBe('');
  });

  // A place is opened with the list it is in (29 Nov 2026): its name
  // and its places as they stand on screen, each cut down to what the
  // place's page draws of it — `placeDetail/Trail`.
  it('opens a place with the list it is in: its name, and its places in the order on screen', () => {
    const { raw } = show();
    fireEvent.click(screen.getByText('card:Cafe Giang'));
    expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', {
      slug: 'cafe',
      trail: {
        title: 'Old Quarter eats',
        places: [
          { slug: 'pho', name: 'Pho 10', cover: null, emoji: null },
          { slug: 'cafe', name: 'Cafe Giang', cover: null, emoji: null },
          { slug: 'museum', name: 'Fine Arts Museum', cover: null, emoji: null },
        ],
      },
    });
  });

  it('opens a place from its card', () => {
    const { raw } = show();
    fireEvent.click(screen.getByText('card:Cafe Giang'));
    expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', expect.objectContaining({ slug: 'cafe' }));
  });

  // The old dashed slot at the end of the list stays gone (owner, 16 Oct
  // 2026). Adding came back on 22 Oct as the list's first row instead:
  // under the card, over the first place, and a word with a plus.
  // Search, opened for this list, in this tab's stack (owner, 23 Oct
  // 2026) — not the Explore tab, which is where it went until then.
  it('leads a list of yours with Add place over the first card, and it opens Search for this list', () => {
    const { parent, raw } = show();
    expect(screen.queryByText('From search or your bookmarks')).toBeNull();
    const add = screen.getByTestId('collection-add-cell');
    // The word alone: the count it carried in its corner is on the card
    // now (owner, 13 Nov 2026).
    expect(add.getAttribute('aria-label')).toBe('Add place');
    expect(add.querySelector('[data-icon="location-outline"]')).toBeNull();
    expect(add.querySelector('[data-icon="add"]')).toBeTruthy();
    const follows = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(screen.getByTestId('collection-intro'), add)).toBe(true);
    expect(follows(add, screen.getByText('card:Pho 10'))).toBe(true);
    fireEvent.click(add);
    expect(raw.navigate).toHaveBeenCalledWith('Search', { addTo: 'old-quarter' });
    expect(parent.navigate).not.toHaveBeenCalled();
  });

  it('says Add place in the reader’s language', () => {
    state.lang = 'vi';
    show();
    expect(screen.getByTestId('collection-add-cell').getAttribute('aria-label')).toBe('Thêm địa điểm');
  });

  it('greets an empty list with one invitation to find places for it, and no footer', () => {
    state.mine = [collection({}, [])];
    const { raw } = show();
    expect(screen.getByText('Nothing here yet.')).toBeTruthy();
    expect(screen.queryByText('No places in this collection yet.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Plan a trip' })).toBeNull();
    // No cell, and so no count: the card is the whole answer.
    expect(screen.queryByTestId('collection-add-cell')).toBeNull();
    expect(screen.getByTestId('collection-desc').querySelector('[data-icon="location-outline"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Find places' }).querySelector('[data-icon="search-outline"]')).toBeTruthy();
    fireEvent.click(screen.getByText('Find places'));
    expect(raw.navigate).toHaveBeenCalledWith('Search', { addTo: 'old-quarter' });
    // The card is the one offer; an Add place row over it would be two.
    expect(screen.queryByTestId('collection-add-cell')).toBeNull();
  });

  it('offers the owner the full menu, in its order, and nothing meant for visitors', () => {
    show();
    openMenu();
    // Every act on the list, then the views, then Delete (owner, 16 Nov
    // 2026; the views stood between the acts until then).
    expect(menuTitles()).toEqual([
      'Add place', 'Plan a trip', 'Edit collection', 'Arrange & remove places', 'Activity', 'Grid', 'List', 'Delete collection',
    ]);
    // Delete alone in the warning red, and alone in its card.
    const red = menuRows().filter((r) => r.querySelector(`[data-color="${String(colors.bad)}"]`));
    expect(red.map((r) => r.getAttribute('aria-label'))).toEqual(['Delete collection']);
    expect(menuRow('Delete collection').parentElement!.childElementCount).toBe(1);
    // The order is changed on the list itself now, by holding a card.
    expect(screen.queryByText('Reorder places')).toBeNull();
    expect(screen.queryByText('Save a copy')).toBeNull();
    expect(screen.queryByText('Report this list')).toBeNull();
  });

  it('keeps who can see the list out of the menu, either way round', () => {
    for (const is_public of [false, true]) {
      state.mine = [collection({ is_public })];
      show();
      openMenu();
      expect(menuRow('Delete collection')).toBeTruthy();
      expect(screen.queryByText('Make public')).toBeNull();
      expect(screen.queryByText('Make private')).toBeNull();
      cleanup();
    }
  });

  it('Add place in the menu closes the menu and opens Search for this list', async () => {
    const { raw } = show();
    openMenu();
    pick('Add place');
    expect(raw.navigate).toHaveBeenCalledWith('Search', { addTo: 'old-quarter' });
    // The menu closed behind the action. jsdom runs no CSS animations, so
    // the fade-out's end is signalled by hand; a menu still `visible` would
    // ignore it and stay mounted.
    endModalFade();
    await waitFor(() => expect(screen.queryByText('Edit collection')).toBeNull());
  });

  // The description sits in a card on the theme's own surface (owner, 15
  // Oct 2026), led by your face; its corner is the ⋯ since 13 Nov, and
  // the pencil that was there is the sheet's Edit collection.
  it('draws the description in a card, led by your face, with the ⋯ and no pencil', () => {
    show();
    const card = screen.getByTestId('collection-desc');
    expect(card.textContent).toContain('Where we eat.');
    expect(getComputedStyle(card).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(screen.getByTestId('collection-handle').textContent).toBe('andy');
    expect(card.querySelector('[data-icon="document-text-outline"]')).toBeNull();
    expect(card.contains(screen.getByTestId('collection-more'))).toBe(true);
    expect(card.querySelector('[data-icon="create-outline"]')).toBeNull();
  });

  // A long note stops at four lines with "Read more" under them (owner,
  // 3 and 13 Nov 2026): it had filled the screen the places are for.
  // `MoreText` has its own tests; this pins that the card draws with it.
  it('draws the description through the four-line "Read more"', () => {
    show();
    const desc = propsWhere((p) => p.testID === 'collection-desc-text' && !('text' in p)) as
      { onTextLayout: (e: unknown) => void };
    act(() => desc.onTextLayout({ nativeEvent: { lines: Array.from({ length: 5 }, () => ({ text: 'Where ', width: 60 })) } }));
    expect(screen.getByTestId('collection-desc-text-more').textContent).toBe('Where we eat.Read more');
  });

  // Justified, both edges (owner, 3 Nov 2026); the description only.
  it('sets the description justified', () => {
    show();
    const desc = propsWhere((p) => p.testID === 'collection-desc-text' && !('text' in p));
    expect(StyleSheet.flatten(desc.style as StyleProp<TextStyle>)?.textAlign).toBe('justify');
  });

  // The line is the press, not the whole card: the chips under the line
  // are the list's filter (see "the chips").
  it('invites the owner to write one when there is none, the line the press', () => {
    state.mine = [collection({ desc_en: null })];
    const { raw } = show();
    expect(screen.queryByTestId('collection-desc')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Write a few lines about this collection' }));
    const card = screen.getByTestId('collection-desc-empty');
    expect(card.textContent).toMatch(/^andyWrite a few lines about this collection/);
    // As the empty bio is drawn (21 Nov 2026): the words faint and in
    // italic, then a small pencil in the gold — not a sentence that could
    // pass for the description, and not one more accent button.
    const add = screen.getByTestId('collection-desc-add');
    expect(textStyleOf(screen.getByText('Write a few lines about this collection'))).toMatchObject({ color: colors.textTertiary, fontStyle: 'italic' });
    // The thick gold pencil (`PencilGlyph`), the words' 15 high.
    const pencil = within(add).getByTestId('pencil-glyph');
    expect([pencil.getAttribute('width'), pencil.getAttribute('fill')]).toEqual(['15', String(colors.sun)]);
    expect(add.querySelector('[data-icon="add"]')).toBeNull();
    expect(screen.getByText('Write a few lines about this collection').compareDocumentPosition(pencil) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/Add a few words/)).toBeNull();
    // The invitation, with the pencil gone, is the card's one way to the
    // form; the ⋯ beside the face is the other, through the sheet.
    expect(screen.queryByRole('button', { name: 'Edit description' })).toBeNull();
    expect(card.contains(screen.getByTestId('collection-more'))).toBe(true);
    expect(card.getAttribute('role')).not.toBe('button');
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      slug: 'old-quarter', title: 'Old Quarter eats', desc: '',
    });
  });

  it('Edit hands the form the slug, title and description', () => {
    const { raw } = show();
    openMenu();
    pick('Edit collection');
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      slug: 'old-quarter', title: 'Old Quarter eats', desc: 'Where we eat.',
    });
  });

  it('closes the menu from a backdrop VoiceOver can name', async () => {
    show();
    openMenu();
    expect(menuRow('Edit collection')).toBeTruthy();
    fireEvent.click(screen.getAllByLabelText('Close').at(-1)!);
    endModalFade();
    await waitFor(() => expect(screen.queryByText('Edit collection')).toBeNull());
  });
});

// Share, beside the heart (owner, 17 Nov 2026). Who can see the list was
// a word and a chevron under the handle; the owner wanted the setting out
// of the line that says who made the list and when, and under the sign
// for sharing — where "who has this" and "send it to somebody" are one
// door, as on a shared document.
describe('Share, at the card’s foot', () => {
  const footer = () => screen.getByTestId('collection-activity');
  const iconsOf = (el: Element) => [...el.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'));
  const share = (id: string) => ({ collection_id: 'c1', user_id: id, created_at: '2026-11-13T10:00:00Z' });

  it('stands before the heart at the row’s end on your own list, in the heart’s grey and size', () => {
    state.mine = [collection({ is_public: true })];
    show();
    const button = screen.getByTestId('collection-share');
    expect(footer().contains(button)).toBe(true);
    // The heart is the row's last mark (owner, 10 Dec 2026).
    expect(iconsOf(footer())).toEqual(['paper-plane-outline', 'heart-outline']);
    // 18 in the secondary grey, both (owner, 18 Nov 2026): at 15 in the
    // byline's grey a liked heart stood beside a Share that had gone.
    const worn = (el: Element) => { const g = el.querySelector('[data-icon]')!; return [g.getAttribute('data-size'), g.getAttribute('data-color')]; };
    expect(worn(button)).toEqual(['18', String(colors.textSecondary)]);
    expect(worn(screen.getByRole('button', { name: 'Like' }))).toEqual(['18', String(colors.textSecondary)]);
    expect(button.getAttribute('role')).toBe('button');
    // How the list stands is in the button's name, since the mark at
    // the head no longer says it in words.
    expect(button.getAttribute('aria-label')).toBe('Share, Public');
  });

  // A private list has its heart too since 10 Dec 2026, after Share.
  it('stands before the heart on a private list as on a public one', () => {
    show();
    expect(iconsOf(footer())).toEqual(['paper-plane-outline', 'heart-outline']);
    expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Share, Private');
  });

  // The figure is how many friends have the list, and only while it is
  // shared with friends: beside a share mark on a public list a number
  // reads as "shared 3 times".
  // A paper plane and no word (owner, 18 Nov 2026): the word lasted a
  // night. The figure is the friends the list is shared with.
  it('is a paper plane with no word, and counts the friends a list is shared with', () => {
    show();
    expect(screen.getByTestId('collection-share').textContent).toBe('');
    expect(screen.queryByTestId('collection-share-count')).toBeNull();
    expect(screen.getByTestId('collection-share').querySelector('[data-icon]')!.getAttribute('data-icon')).toBe('paper-plane-outline');
    cleanup();
    state.shares = [share('lan'), share('minh'), share('trang')];
    show();
    expect(screen.getByTestId('collection-share').textContent).toBe('3');
    expect(textStyleOf(screen.getByTestId('collection-share-count'))).toMatchObject({ fontSize: 15, color: colors.textSecondary });
    expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Share, Friends, 3');
    cleanup();
    // Public, whoever it is shared with: everybody, and no number.
    state.mine = [collection({ is_public: true })];
    show();
    expect(screen.queryByTestId('collection-share-count')).toBeNull();
    cleanup();
    // Shares of another of your lists are not this one's.
    state.mine = [collection()];
    state.shares = [{ ...share('lan'), collection_id: 'c2' }];
    show();
    expect(screen.queryByTestId('collection-share-count')).toBeNull();
  });

  it('opens the sheet the mark under the handle opens: headed Share, then the question, the three answers, and sending', () => {
    state.mine = [collection({ is_public: true })];
    show();
    expect(screen.queryByText('Who can see your list?')).toBeNull();
    fireEvent.click(screen.getByTestId('collection-share'));
    const title = screen.getByRole('heading', { name: 'Share' });
    const ask = screen.getByText('Who can see your list?');
    expect(title.compareDocumentPosition(ask) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Quieter than the title it stands under.
    expect(Number(fontSizeOf(ask))).toBeLessThan(Number(fontSizeOf(title)));
    const rows = ['public', 'friends', 'private', 'link'].map((k) => screen.getByTestId(k === 'link' ? 'collection-send-link' : `sheet-action-${k}`));
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1].compareDocumentPosition(rows[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // Two cards: the three answers together, sending alone under them.
    expect(new Set(rows.slice(0, 3).map((r) => r.parentElement)).size).toBe(1);
    expect(rows[3].parentElement).not.toBe(rows[0].parentElement);
    expect(rows[3].parentElement!.childElementCount).toBe(1);
  });

  // Not built: nothing gives a list an address. Drawn dimmed and said to
  // be coming, and the press refused — where an alert in the ⋯ said so.
  it('draws Send a link as not yet a thing to do: Soon, dimmed, and no press', () => {
    vi.useFakeTimers();
    try {
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      const row = screen.getByTestId('collection-send-link');
      expect(row.textContent).toBe('Send a link' + 'Soon');
      expect(row.getAttribute('aria-disabled')).toBe('true');
      expect(row.querySelector('[data-icon="link-outline"]')).toBeTruthy();
      fireEvent.click(row);
      act(() => { vi.advanceTimersByTime(400); });
      expect(alert).not.toHaveBeenCalled();
      // Refused, so the sheet is still there to answer the other question.
      expect(screen.getByText('Who can see your list?')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // The sheet drops the press on a dimmed row; should one ever reach the
  // row's own handler, it is nothing — no alert, no trip elsewhere.
  it('gives the dimmed row a handler that does nothing', () => {
    const { raw } = show();
    const [row] = sendRows((en) => String(en));
    expect(row.disabled).toBe(true);
    expect(row.onPress()).toBeUndefined();
    expect(alert).not.toHaveBeenCalled();
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  it('says it in Vietnamese', () => {
    state.lang = 'vi';
    show();
    expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Chia sẻ, Riêng tư');
    fireEvent.click(screen.getByTestId('collection-share'));
    expect(screen.getByRole('heading', { name: 'Chia sẻ' })).toBeTruthy();
    expect(screen.getByTestId('collection-send-link').textContent).toBe('Gửi liên kết' + 'Sắp có');
  });

  it('changes who can see the list from there, as the mark does', async () => {
    spies.setCollectionPublic.mockImplementation(async (_slug: string, next: boolean) => {
      state.mine = [collection({ is_public: next })];
    });
    vi.useFakeTimers();
    try {
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      fireEvent.click(screen.getByTestId('sheet-action-public'));
      act(() => { vi.advanceTimersByTime(220); });
    } finally {
      vi.useRealTimers();
    }
    expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', true);
    await waitFor(() => expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Share, Public'));
  });

  // A visitor has no setting to change and nothing yet to send.
  it('is not on somebody else’s list, nor on one a friend shared with you', () => {
    state.mine = [];
    state.cols = [collection({ is_public: true, owner_id: 'curator', curator_handle: '@maydidaudo' })];
    show();
    expect(screen.queryByTestId('collection-share')).toBeNull();
    expect(iconsOf(footer())).toEqual(['copy-outline', 'heart-outline']);
  });
});

describe('publishing', () => {
  it('asks who can see the list, says what each answer means, and ticks the one given', () => {
    show();
    fireEvent.click(screen.getByTestId('collection-share'));
    expect(screen.getByText('Who can see your list?')).toBeTruthy();
    const pub = screen.getByTestId('sheet-action-public');
    const priv = screen.getByTestId('sheet-action-private');
    expect(pub.textContent).toBe('PublicShown in Explore and in search');
    expect(priv.textContent).toBe('PrivateOnly you can see it');
    expect(priv.querySelector('[data-testid="sheet-selected"]')).toBeTruthy();
    expect(pub.querySelector('[data-testid="sheet-selected"]')).toBeNull();
    expect(priv.getAttribute('aria-selected')).toBe('true');
    expect(pub.getAttribute('aria-selected')).not.toBe('true');
  });

  it('moves the tick to Public on a public list', () => {
    state.mine = [collection({ is_public: true })];
    show();
    fireEvent.click(screen.getByTestId('collection-share'));
    expect(screen.getByTestId('sheet-action-public').querySelector('[data-testid="sheet-selected"]')).toBeTruthy();
    expect(screen.getByTestId('sheet-action-private').querySelector('[data-testid="sheet-selected"]')).toBeNull();
  });

  it('writes nothing when the answer chosen is the one already given', () => {
    for (const is_public of [false, true]) {
      state.mine = [collection({ is_public })];
      show();
      chooseVisibility(is_public ? 'public' : 'private');
      expect(spies.setCollectionPublic).not.toHaveBeenCalled();
      expect(screen.queryByText('Undo')).toBeNull();
      cleanup();
    }
  });

  // The padlock or the globe on the line under the handle (owner, 13 Nov
  // 2026), and nothing else there on a list with no age to tell — no
  // word and no chevron since 17 Nov: a mark of how the list stands, the
  // place to change it being Share at the card's foot.
  it('draws the padlock or the globe under the handle, alone: no word, no chevron, no count', () => {
    show();
    let line = screen.getByTestId('collection-meta');
    expect([...line.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'))).toEqual(['lock-closed-outline']);
    expect(line.textContent).toBe('');
    cleanup();
    // The globe, after a day without one (owner, 18 Nov 2026: small,
    // after the time, as a public post wears it).
    state.mine = [collection({ is_public: true })];
    show();
    line = screen.getByTestId('collection-meta');
    expect([...line.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'))).toEqual(['globe-outline']);
    expect(line.textContent).toBe('');
    cleanup();
    // After the time, a dot between.
    state.mine = [collection({ is_public: true, created_at: '2020-01-01T00:00:00Z' })];
    show();
    line = screen.getByTestId('collection-meta');
    expect([...line.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'))).toEqual(['globe-outline']);
    expect(line.textContent).toContain('·');
    expect(line.lastElementChild!.contains(screen.getByTestId('collection-visibility'))
      || line.lastElementChild === screen.getByTestId('collection-visibility')).toBe(true);
  });

  // On your own public list the heart stays in the activity row, where
  // it is on everybody's — the same place whoever is looking — and who
  // can see the list is the head's.
  it('keeps the heart in the activity row and the visibility at the head on your own list', () => {
    state.mine = [collection({ is_public: true })];
    show();
    const row = screen.getByTestId('collection-activity');
    expect([...row.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon')))
      .toEqual(['paper-plane-outline', 'heart-outline']);
    expect(row.contains(screen.getByRole('button', { name: 'Like' }))).toBe(true);
    cleanup();
    state.mine = [collection({ is_public: false })];
    show();
    expect(screen.getByTestId('collection-activity').contains(screen.getByTestId('collection-visibility'))).toBe(false);
    expect(screen.getByTestId('collection-meta').contains(screen.getByTestId('collection-visibility'))).toBe(true);
  });

  // Bare (owner, 12 Nov 2026): it wore a pill for a day; now no fill and
  // no outline — and since 17 Nov 2026 the glyph alone, its word spoken
  // and not drawn.
  it('draws the visibility bare: the glyph alone, named for VoiceOver', () => {
    state.mine = [collection({ is_public: false })];
    show();
    const control = screen.getByTestId('collection-visibility');
    const face = viewStyleOf(control.firstElementChild as HTMLElement);
    expect(face.backgroundColor).toBeUndefined();
    expect(face.borderWidth ?? 0).toBe(0);
    expect(face.borderRadius).toBeUndefined();
    expect(control.textContent).toBe('');
    expect(control.getAttribute('aria-label')).toBe('Private');
    expect([...control.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'))).toEqual(['lock-closed-outline']);
    // And it is still a door to the sheet, for whoever learned to press it.
    fireEvent.click(control);
    expect(screen.getByText('Who can see your list?')).toBeTruthy();
  });

  // One grey for both states (owner, 12 Nov 2026): Public was the app's
  // green and semibold, the loudest thing on the card after the title.
  it('wears one grey whether the list is shared or private', () => {
    const worn = (shared: boolean) => {
      state.mine = [collection({ is_public: false })];
      state.shares = shared ? [{ collection_id: 'c1', user_id: 'lan', created_at: '2026-11-13T10:00:00Z' }] : [];
      show();
      const control = screen.getByTestId('collection-visibility');
      const glyph = control.querySelector(`[data-icon="${shared ? 'people-outline' : 'lock-closed-outline'}"]`);
      const out = glyph?.getAttribute('data-color');
      cleanup();
      return out;
    };
    const [priv, friends] = [worn(false), worn(true)];
    expect(friends).toBe(priv);
    expect(friends).toBe(String(colors.textTertiary));
  });

  it('makes a list public, reloads both catalogs, and says so with no Undo', async () => {
    spies.setCollectionPublic.mockImplementation(async (_slug: string, next: boolean) => {
      state.mine = [collection({ is_public: next })];
    });
    show();
    chooseVisibility('public');
    expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', true);
    await said('This collection is now public');
    expect(spies.mineReload).toHaveBeenCalled();
    expect(spies.colsReload).toHaveBeenCalled();
    // The way back is the word at the card's foot, not a button here.
    expect(screen.queryByText('Undo')).toBeNull();
    // And the mark under the handle is the record: it says Public now.
    await waitFor(() => expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Public'));
    expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Share, Public');
  });

  it('makes a public list private again', async () => {
    state.mine = [collection({ is_public: true })];
    show();
    chooseVisibility('private');
    // After the shares (none here), so a beat later than the press.
    await waitFor(() => expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', false));
    await said('This collection is private again');
    expect(spies.mineReload).toHaveBeenCalled();
    expect(spies.colsReload).toHaveBeenCalled();
  });

  // Public with them in (owner, 23 Oct 2026): the list goes out, and the
  // places not live stay out of everyone else's sight. It used to refuse,
  // and a public list gaining one went private unannounced.
  it('publishes with places not public yet, and says which on the row', async () => {
    state.places = [
      PHO,
      place('cafe', 'Cafe Giang', { is_published: false, review_status: 'pending' } as Partial<Place>),
      place('museum', 'Fine Arts Museum', { is_published: false, review_status: 'flagged' } as Partial<Place>),
    ];
    spies.setCollectionPublic.mockImplementation(async (_slug: string, next: boolean) => {
      state.mine = [collection({ is_public: next })];
    });
    show();
    fireEvent.click(screen.getByTestId('collection-share'));
    const row = screen.getByTestId('sheet-action-public');
    // On the row reached for, in place of what Public would mean alone.
    expect(row.textContent).toBe(
      'PublicShown in Explore and in search, except 1 place not public yet and 1 not accepted',
    );
    expect(row.getAttribute('aria-disabled')).not.toBe('true');
    chooseVisibility('public');
    expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', true);
    await said('This collection is now public');
    // And says it again once public: the owner showing it to a friend is
    // told what the friend will not see.
    fireEvent.click(screen.getByTestId('collection-share'));
    expect(screen.getByTestId('sheet-action-public').textContent).toBe(
      'PublicShown in Explore and in search, except 1 place not public yet and 1 not accepted',
    );
  });

  it('pluralises the sentence', () => {
    const pending = { is_published: false, review_status: 'pending' } as Partial<Place>;
    state.places = [place('pho', 'Pho 10', pending), place('cafe', 'Cafe Giang', pending), MUSEUM];
    show();
    fireEvent.click(screen.getByTestId('collection-share'));
    expect(screen.getByText('Shown in Explore and in search, except 2 places not public yet')).toBeTruthy();
  });

  it('says only what Public means when every place is live', () => {
    show();
    fireEvent.click(screen.getByTestId('collection-share'));
    expect(screen.getByTestId('sheet-action-public').textContent).toBe('PublicShown in Explore and in search');
  });

  it('says so when the write fails, and claims no success', async () => {
    spies.setCollectionPublic.mockRejectedValueOnce(new Error('offline'));
    show();
    chooseVisibility('public');
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not publish', 'offline'));
    expect(spies.mineReload).not.toHaveBeenCalled();
    saidNothing();
  });

  it('names the other direction when making private fails', async () => {
    state.mine = [collection({ is_public: true })];
    spies.setCollectionPublic.mockRejectedValueOnce(new Error('nope'));
    show();
    chooseVisibility('private');
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not make private', 'nope'));
  });
});

// ── shared with chosen friends (13 Nov 2026) ──
//
// The third answer to "who can see this list". What is pinned is the
// table at the head of `lib/shares` as the owner meets it — the word at
// the foot, the row that names who has the list — and what each answer
// writes to the column it is not named after: Friends on a public list
// unpublishes it after the shares land, Public keeps the shares, Private
// takes them all off before it unpublishes. The order is part of the
// promise (nobody sees the list in between who should not), so the tests
// that are about it record it.
describe('sharing with friends', () => {
  /** A share made `n` minutes into the morning: the order they were
   *  made is the order the sheet names them. */
  const share = (user_id: string, n = 0, collection_id = 'c1') =>
    ({ collection_id, user_id, created_at: `2026-11-13T10:${String(n).padStart(2, '0')}:00Z` });
  const friend = (id: string, full_name: string, handle = id) => ({ id, handle, full_name, avatar_url: '' });
  const ship = (addressee: string, created_at: string) => ({ requester: 'me', addressee, status: 'accepted', created_at });

  beforeEach(() => {
    // The crew newest first: Lan, then Minh, then Hà.
    state.ships = [ship('ha', '2026-11-01T00:00:00Z'), ship('lan', '2026-11-03T00:00:00Z'), ship('minh', '2026-11-02T00:00:00Z')];
    state.people = {
      lan: friend('lan', 'Lan Phương'), minh: friend('minh', 'Minh Anh'), ha: friend('ha', 'Hà My'),
    };
  });

  /** Friends, on the sheet the foot opens: the picker comes up 220ms
   *  after the first sheet starts to close, in its place. */
  const openPicker = () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      pickVisibility('friends');
    } finally {
      vi.useRealTimers();
    }
  };
  /** Tap a friend in the picker — by its row, since the sheet behind it
   *  can be naming the same friend. */
  const tick = (name: string) => fireEvent.click(
    [...document.querySelectorAll('[data-testid^="share-friend-"]')].find((el) => el.textContent?.startsWith(name))!,
  );
  const ticks = () => [...document.querySelectorAll('[data-testid^="share-friend-"]')]
    .map((el) => `${el.textContent?.split('@')[0]}:${el.getAttribute('aria-checked')}`);
  /** Writes in the order they were sent. */
  const writes = () => {
    const order: string[] = [];
    spies.setShares.mockImplementation(async (_id, add, remove) => { order.push(`shares +${add.join(',')} -${remove.join(',')}`); });
    spies.setCollectionPublic.mockImplementation(async (_slug, next) => { order.push(`public ${next}`); });
    return order;
  };

  describe('the word under the handle', () => {
    it('says Friends, with two heads, for a private list shared with somebody', () => {
      state.shares = [share('lan')];
      show();
      const control = screen.getByTestId('collection-visibility');
      expect(control.getAttribute('aria-label')).toBe('Friends');
      expect(control.textContent).toBe('');
      expect([...control.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon')))
        .toEqual(['people-outline']);
      // The same grey as the other two.
      expect(control.querySelector('[data-icon="people-outline"]')?.getAttribute('data-color')).toBe(String(colors.textTertiary));
    });

    it('asks for your own lists\' shares as you, and for nobody\'s on somebody else\'s', () => {
      show();
      expect(spies.sharesFor).toHaveBeenLastCalledWith('me');
      cleanup();
      spies.sharesFor.mockClear();
      state.mine = [];
      state.cols = [theirs()];
      show();
      expect(spies.sharesFor).toHaveBeenLastCalledWith(null);
    });

    it('says Public for a public list, whoever it is shared with', () => {
      state.mine = [collection({ is_public: true })];
      state.shares = [share('lan')];
      show();
      expect(screen.getByTestId('collection-share').getAttribute('aria-label')).toBe('Share, Public');
      expect(screen.getByTestId('collection-share').textContent).toBe('');
      expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Public');
    });

    it('says Private when the shares are on another of your lists', () => {
      state.shares = [share('lan', 0, 'c2')];
      show();
      expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Private');
    });

    it('says it in Vietnamese', () => {
      state.lang = 'vi';
      state.shares = [share('lan')];
      show();
      expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Bạn bè');
    });
  });

  describe('the sheet', () => {
    // The backdrop, which is the sheet's only way out: no Cancel row (see
    // `whoSeesRows`). Nothing written on the way.
    it('closes from its backdrop and changes nothing', async () => {
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      expect(screen.getByTestId('sheet-action-friends')).toBeTruthy();
      fireEvent.click(screen.getAllByLabelText('Close').at(-1)!);
      endModalFade();
      await waitFor(() => expect(screen.queryByTestId('sheet-action-friends')).toBeNull());
      expect(spies.setShares).not.toHaveBeenCalled();
      expect(spies.setCollectionPublic).not.toHaveBeenCalled();
    });

    // The friends picker, opened and left: the ticks are not saved, and
    // the list is as it was.
    it('lets the friends picker go without sharing anything', async () => {
      show();
      openPicker();
      tick('Lan Phương');
      // The picker's own backdrop: the who-sees sheet it replaced is drawn
      // after it and still fading, so the last Close on the page is that one.
      const save = screen.getByTestId('share-save');
      const backdrop = screen.getAllByLabelText('Close').find((el) => el.parentElement?.contains(save))!;
      fireEvent.click(backdrop);
      endModalFade();
      await waitFor(() => expect(screen.queryByTestId('share-save')).toBeNull());
      expect(spies.setShares).not.toHaveBeenCalled();
      expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Private');
    });

    it('puts Friends between Public and Private, and says what it means while nobody has it', () => {
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      const keys = [...document.querySelectorAll('[data-testid^="sheet-action-"]')].map((el) => el.getAttribute('data-testid'));
      expect(keys).toEqual(['sheet-action-public', 'sheet-action-friends', 'sheet-action-private']);
      const row = screen.getByTestId('sheet-action-friends');
      expect(row.textContent).toBe('FriendsOnly the friends you choose');
      expect(row.querySelector('[data-icon="people-outline"]')).toBeTruthy();
      expect(row.getAttribute('aria-selected')).not.toBe('true');
      expect(screen.getByTestId('sheet-action-private').getAttribute('aria-selected')).toBe('true');
    });

    it('names who has it, ticks Friends, and moves the tick off Private', () => {
      state.shares = [share('minh', 2), share('lan', 1)];
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      const row = screen.getByTestId('sheet-action-friends');
      // In the order they were shared with: Lan first.
      expect(row.textContent).toBe('FriendsLan Phương and Minh Anh');
      expect(row.getAttribute('aria-selected')).toBe('true');
      expect(screen.getByTestId('sheet-action-private').getAttribute('aria-selected')).not.toBe('true');
      expect(screen.getByTestId('sheet-action-public').getAttribute('aria-selected')).not.toBe('true');
    });

    it('names two and counts the rest, by handle or as Someone where there is no name', () => {
      state.people = { ...state.people, vy: friend('vy', '', 'vyvy') };
      state.shares = [share('lan', 2), share('vy', 1), share('ha', 3), share('x1', 4), share('x2', 5)];
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      expect(screen.getByTestId('sheet-action-friends').textContent).toBe('Friends@vyvy, Lan Phương and 3 others');
      cleanup();
      state.shares = [share('nobody')];
      show();
      fireEvent.click(screen.getByTestId('collection-share'));
      expect(screen.getByTestId('sheet-action-friends').textContent).toBe('FriendsSomeone');
    });

    // What the form was told arrives with the list (owner, 20 Nov 2026;
    // the form's `leaveForm`), done by the sheet's own rows and then
    // cleared from the route so a return does not do it twice.
    it('opens the picker on arrival when the form says Friends, and not otherwise', () => {
      const navigation = show('old-quarter', 'friends');
      expect(screen.getByText('Share with friends')).toBeTruthy();
      expect(navigation.raw.setParams).toHaveBeenCalledWith({ seen: undefined });
      cleanup();
      const plain = show();
      expect(screen.queryByText('Share with friends')).toBeNull();
      expect(plain.raw.setParams).not.toHaveBeenCalled();
    });

    it('publishes on arrival when the form says Public, and makes private when it says Private', async () => {
      state.shares = [share('minh')];
      show('old-quarter', 'public');
      await waitFor(() => expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', true));
      cleanup();
      vi.mocked(spies.setCollectionPublic).mockClear();
      show('old-quarter', 'private');
      await waitFor(() => expect(spies.setShares).toHaveBeenCalledWith(expect.any(String), [], ['minh']));
      expect(spies.setCollectionPublic).not.toHaveBeenCalled();
    });

    // The answer the list already has is no change: nothing is written.
    it('writes nothing on arrival when the form’s answer is the list’s own', async () => {
      show('old-quarter', 'private');
      await new Promise((r) => setTimeout(r, 300));
      expect(spies.setShares).not.toHaveBeenCalled();
      expect(spies.setCollectionPublic).not.toHaveBeenCalled();
    });

    it('opens the picker in its place: who has it first and ticked, then the crew in its order', () => {
      state.shares = [share('minh')];
      show();
      openPicker();
      expect(screen.getByText('Share with friends')).toBeTruthy();
      expect(ticks()).toEqual(['Minh Anh:true', 'Lan Phương:false', 'Hà My:false']);
      // Chosen while already true, it still opens: Friends is a who, not
      // a toggle.
      expect(spies.setShares).not.toHaveBeenCalled();
    });

    // The order is worked out from every share on every list of yours
    // (`shareRows`): the page hands the picker the whole read.
    it('puts a friend who has another list of yours before one who has none', () => {
      state.shares = [share('ha', 1, 'c2')];
      show();
      openPicker();
      expect(ticks()).toEqual(['Hà My:false', 'Lan Phương:false', 'Minh Anh:false']);
    });

    it('leaves out of the picker a friend you have blocked', () => {
      state.blocks = ['minh'];
      show();
      openPicker();
      expect(ticks()).toEqual(['Lan Phương:false', 'Hà My:false']);
    });
  });

  describe('sharing', () => {
    it('shares a private list, says with how many, and closes', async () => {
      const order = writes();
      state.shares = [share('minh')];
      show();
      openPicker();
      tick('Lan Phương');
      tick('Hà My');
      fireEvent.click(screen.getByText('Share with 3 people'));
      expect(spies.setShares).toHaveBeenCalledWith('c1', ['lan', 'ha'], []);
      await said('Shared with 3 people');
      // The list was private already: the flag is not written, and the
      // catalogs — which hold no shares — are not read again.
      expect(order).toEqual(['shares +lan,ha -']);
      expect(spies.sharesReload).toHaveBeenCalled();
      expect(spies.mineReload).not.toHaveBeenCalled();
      expect(spies.colsReload).not.toHaveBeenCalled();
      // Closed: its button is gone with it.
      endModalFade();
      expect(screen.queryByTestId('share-save')).toBeNull();
    });

    it('says one person in the singular', async () => {
      show();
      openPicker();
      tick('Hà My');
      fireEvent.click(screen.getByText('Share with 1 person'));
      await said('Shared with 1 person');
    });

    it('makes a public list private after the shares land, and reloads both catalogs', async () => {
      const order = writes();
      state.mine = [collection({ is_public: true })];
      show();
      openPicker();
      expect(screen.getByText(/This list will become private/)).toBeTruthy();
      tick('Lan Phương');
      fireEvent.click(screen.getByText('Share with 1 person'));
      await said('Shared with 1 person');
      expect(order).toEqual(['shares +lan -', 'public false']);
      expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', false);
      expect(spies.mineReload).toHaveBeenCalled();
      expect(spies.colsReload).toHaveBeenCalled();
    });

    it('takes everyone off with Keep private, and says the list is private again', async () => {
      const order = writes();
      state.shares = [share('lan'), share('ha')];
      show();
      openPicker();
      tick('Lan Phương');
      tick('Hà My');
      fireEvent.click(screen.getByText('Keep private'));
      await said('This collection is private again');
      expect(order).toEqual(['shares + -lan,ha']);
    });

    // The crew moved on their phone: nothing was written, so the sheet
    // keeps its ticks, the crew is read again, and the alert says why.
    it('says so in words when a friend is refused, reads the crew again, and stays open', async () => {
      const { NOT_SHAREABLE } = await import('../lib/data/shares');
      spies.setShares.mockRejectedValueOnce(new Error(NOT_SHAREABLE));
      show();
      openPicker();
      tick('Lan Phương');
      fireEvent.click(screen.getByText('Share with 1 person'));
      await waitFor(() => expect(alert).toHaveBeenCalledWith(
        'Could not share',
        'Someone you ticked is no longer in your crew, so nothing was shared. Try again without them.',
      ));
      expect(spies.shipsReload).toHaveBeenCalled();
      saidNothing();
      expect(ticks()).toEqual(['Lan Phương:true', 'Minh Anh:false', 'Hà My:false']);
      expect(spies.setCollectionPublic).not.toHaveBeenCalled();
    });

    it('relays any other failure as it was said, and reads no crew', async () => {
      spies.setShares.mockRejectedValueOnce(new Error('offline'));
      state.shares = [share('lan')];
      show();
      openPicker();
      tick('Lan Phương');
      fireEvent.click(screen.getByText('Keep private'));
      await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not make private', 'offline'));
      expect(spies.shipsReload).not.toHaveBeenCalled();
    });

    it('shows a reader with no crew the way to it', () => {
      state.ships = [];
      show();
      openPicker();
      expect(screen.getByText(/You have no friends here yet/)).toBeTruthy();
      fireEvent.click(screen.getByText('Find friends'));
      expect(spies.goTo).toHaveBeenCalledWith('Profile', { screen: 'Crew', initial: false });
      endModalFade();
      expect(screen.queryByTestId('share-save')).toBeNull();
    });

    it('closes through Not now and writes nothing', () => {
      show();
      openPicker();
      fireEvent.click(screen.getAllByText('Not now').at(-1)!);
      endModalFade();
      expect(screen.queryByTestId('share-save')).toBeNull();
      expect(spies.setShares).not.toHaveBeenCalled();
    });
  });

  describe('the other two answers', () => {
    it('takes every share off with Private, and writes no flag on a list already private', async () => {
      const order = writes();
      state.shares = [share('lan'), share('minh')];
      show();
      chooseVisibility('private');
      await said('This collection is private again');
      expect(order).toEqual(['shares + -lan,minh']);
      expect(spies.sharesReload).toHaveBeenCalled();
      expect(spies.mineReload).not.toHaveBeenCalled();
    });

    // Leaving the waiting shares would make it Friends the moment it
    // stopped being public — not the answer chosen.
    it('takes the waiting shares off a public list before it goes private', async () => {
      const order = writes();
      state.mine = [collection({ is_public: true })];
      state.shares = [share('lan')];
      show();
      chooseVisibility('private');
      await said('This collection is private again');
      expect(order).toEqual(['shares + -lan', 'public false']);
    });

    it('says so when taking the shares off fails, and writes no flag', async () => {
      spies.setShares.mockRejectedValueOnce(new Error('nope'));
      state.mine = [collection({ is_public: true })];
      state.shares = [share('lan')];
      show();
      chooseVisibility('private');
      await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not make private', 'nope'));
      expect(spies.setCollectionPublic).not.toHaveBeenCalled();
      saidNothing();
    });

    // The migration's rule: a public list's shares wait.
    it('publishes a shared list and keeps its shares', async () => {
      state.shares = [share('lan')];
      show();
      chooseVisibility('public');
      await said('This collection is now public');
      expect(spies.setCollectionPublic).toHaveBeenCalledWith('old-quarter', true);
      expect(spies.setShares).not.toHaveBeenCalled();
    });
  });
});

describe('reordering', () => {
  const card = (slug: string) => cardProps.get(slug)!;
  const act11y = (slug: string, actionName: string) =>
    act(() => { card(slug).onAccessibilityAction!({ nativeEvent: { actionName } }); });
  /** One step, the way VoiceOver takes it. */
  const down = (slug: string) => act11y(slug, 'moveDown');
  const up = (slug: string) => act11y(slug, 'moveUp');
  // Where the finger is when the card lifts. Any page position: the drag
  // is measured from here.
  const Y0 = 480;
  const cfg = () => responder.config!;
  const evt = {} as never;
  const at = (dy: number) => ({ moveY: Y0 + dy }) as never;
  /** The hold completes: the card's long press. */
  const lift = (slug: string) => act(() => { card(slug).onLongPress!({ nativeEvent: { pageY: Y0 } }); });
  /** The finger's first move: the list asks for the touch and, if it wants
   *  it, is granted it, and the card's button is told it has lost it. */
  const claim = (slug: string) => {
    let wanted = false;
    act(() => {
      wanted = !!cfg().onMoveShouldSetPanResponderCapture!(evt, at(0));
      if (wanted) {
        cfg().onPanResponderGrant!(evt, at(0));
        card(slug).onPressOut!();
      }
    });
    return wanted;
  };
  const move = (dy: number) => act(() => { cfg().onPanResponderMove!(evt, at(dy)); });
  const drop = () => act(() => { cfg().onPanResponderRelease!(evt, at(0)); });
  /** A whole drag: hold, first move, the moves, let go. */
  const dragBy = (slug: string, ...dys: number[]) => {
    lift(slug);
    claim(slug);
    for (const dy of dys) move(dy);
    drop();
  };
  const el = (slug: string) => screen.getByTestId(`drag-${slug}`);
  /** The list's own props, as the screen gave them. */
  const listProps = () => {
    const root = screen.getByTestId('collection-drag-area');
    const key = Object.keys(root).find((k) => k.startsWith('__reactFiber'))!;
    const stack = [(root as unknown as Record<string, { child: unknown }>)[key]] as {
      memoizedProps?: Record<string, unknown>; child?: unknown; sibling?: unknown;
    }[];
    while (stack.length) {
      const fb = stack.pop()!;
      const p = fb.memoizedProps;
      if (p && typeof p.onContentSizeChange === 'function' && 'ListHeaderComponent' in p) {
        return p as { onContentSizeChange?: (w: number, h: number) => void; onScroll?: (e: unknown) => void };
      }
      if (fb.sibling) stack.push(fb.sibling as never);
      if (fb.child) stack.push(fb.child as never);
    }
    throw new Error('no list');
  };
  /** The card as React Native Web measures it, by hand: jsdom has no
   *  ResizeObserver, and the handler is left on the node for one. */
  const measure = (slug: string, height: number) => act(() => {
    (el(slug) as unknown as { __reactLayoutHandler: (e: unknown) => void })
      .__reactLayoutHandler({ nativeEvent: { layout: { height } } });
  });
  const cards = () => screen.getAllByText(/^card:/).map((e) => e.textContent);
  /** Past the beat the screen waits after the last move. On a fake clock:
   *  a real 700 ms wait was the flake under coverage, where the whole run
   *  slows and the beat is no longer a beat. */
  const pastTheBeat = () => act(async () => { await vi.advanceTimersByTimeAsync(700); });
  let announce: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    cardProps.clear();
    responder.config = null;
    announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  });
  afterEach(() => { vi.useRealTimers(); announce.mockRestore(); });

  it('lets the owner hold any card of the list as it is, with no mode to enter first', () => {
    show();
    expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
    for (const slug of ['pho', 'cafe', 'museum']) expect(card(slug).onLongPress).toBeTypeOf('function');
    // The rest of the screen stays what it was: the menu.
    expect(button('More')).toBeTruthy();
    for (const label of ['Done', 'Saving…', 'Saved']) expect(screen.queryByText(label)).toBeNull();
  });

  it('lifts a card only after a hold, so a tap still opens it', () => {
    const { raw } = show();
    expect(card('pho').delayLongPress).toBeGreaterThanOrEqual(300);
    fireEvent.click(screen.getByText('card:Cafe Giang'));
    expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', expect.objectContaining({ slug: 'cafe' }));
  });

  it('offers no hold on a list of one', () => {
    state.mine = [collection({}, [PHO])];
    show();
    expect(card('pho').onLongPress).toBeUndefined();
    expect(card('pho').accessibilityActions).toBeUndefined();
    expect(screen.queryByTestId('drag-pho')).toBeNull();
  });

  it('offers no hold to a visitor', () => {
    state.mine = [];
    state.cols = [collection({ owner_id: 'curator', is_public: true })];
    show();
    expect(screen.getByText('card:Pho 10')).toBeTruthy();
    expect(card('pho').onLongPress).toBeUndefined();
  });

  // The card that cannot be held is a card of its own (`StillCard`), and
  // nothing had tapped it: opening a place was only ever tried on your
  // own list, through the card that drags.
  it('still opens a place for a visitor, from the card that cannot be held', () => {
    state.mine = [];
    state.cols = [collection({ owner_id: 'curator', is_public: true })];
    const { raw } = show();
    fireEvent.click(screen.getByText('card:Cafe Giang'));
    expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', expect.objectContaining({ slug: 'cafe' }));
  });

  // The list's responder must never meet an ordinary scroll or tap: it
  // wants the touch only once a card is up.
  it('claims the touch only while a card is lifted, and then never gives it back', () => {
    show();
    expect(claim('pho')).toBe(false);
    lift('pho');
    expect(claim('pho')).toBe(true);
    expect(cfg().onPanResponderTerminationRequest!(evt, at(0))).toBe(false);
    drop();
    expect(claim('pho')).toBe(false);
  });

  it('lands a dragged card where it is let go, and saves it a beat later', async () => {
    show();
    lift('pho');
    claim('pho');
    // Past half of the next card (a 320 guess before any card has measured).
    move(170);
    expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
    drop();
    expect(cards()).toEqual(['card:Cafe Giang', 'card:Pho 10', 'card:Fine Arts Museum']);
    expect(spies.reorderCollection).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
    await pastTheBeat();
    expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['cafe', 'pho', 'museum']);
    // Said to VoiceOver, which cannot see the card land; nothing drawn
    // beside the ⋯, where it used to push the title over on every drag.
    expect(announce).toHaveBeenCalledWith('Order saved');
    for (const label of ['Saving…', 'Saved']) expect(screen.queryByText(label)).toBeNull();
    expect(spies.mineReload).toHaveBeenCalled();
    expect(spies.colsReload).toHaveBeenCalled();
    // The menu is still there beside the report.
    expect(button('More')).toBeTruthy();
  });

  // Past the edge of the screen (owner, 22 Oct 2026). On an 844 window the
  // floating bar covers the foot's 74 (64 tall, 10 up), so the list shows
  // to 770 and its foot edge begins 72 above that, at 698. A finger at 760
  // is in it; with the bar not counted the edge would begin at 772 and the
  // same finger would scroll nothing.
  it('scrolls the list under a card held near its foot, above the floating bar', () => {
    // The frames too, which the block's own fake clock leaves real.
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const win = { width: 390, height: 844, scale: 1, fontScale: 1 };
    const dims = vi.spyOn(Dimensions, 'get').mockReturnValue(win);
    const scrollTo = vi.spyOn(FlatList.prototype, 'scrollToOffset');
    show();
    const area = screen.getByTestId('collection-drag-area') as unknown as {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void;
    };
    // The list shows from 100 to the window's foot, over 2000 of content.
    area.measureInWindow = (cb) => cb(0, 100, 390, 744);
    act(() => { listProps().onContentSizeChange!(390, 2000); });
    // Scrolled down 500 already: the list carries on from there.
    act(() => { listProps().onScroll!({ nativeEvent: { contentOffset: { x: 0, y: 500 } } }); });
    lift('pho');
    claim('pho');
    act(() => { cfg().onPanResponderMove!(evt, { moveY: 760 } as never); });
    act(() => { vi.advanceTimersToNextFrame(); });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0]).toMatchObject({ animated: false });
    expect(scrollTo.mock.calls[0][0].offset).toBeGreaterThan(500);
    expect(scrollTo.mock.calls[0][0].offset).toBeLessThan(500 + 14);
    // No further than the content goes: 2000 less the 744 it shows in.
    act(() => { cfg().onPanResponderMove!(evt, { moveY: 844 } as never); });
    act(() => { for (let i = 0; i < 200; i++) vi.advanceTimersToNextFrame(); });
    expect(scrollTo.mock.calls.at(-1)![0].offset).toBe(1256);
    drop();
    dims.mockRestore();
    scrollTo.mockRestore();
  });

  it('crosses as many cards as the finger does, upward too', async () => {
    show();
    dragBy('museum', -200, -500);
    expect(cards()).toEqual(['card:Fine Arts Museum', 'card:Pho 10', 'card:Cafe Giang']);
    await pastTheBeat();
    expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['museum', 'pho', 'cafe']);
  });

  // The second drag has to start from the order the first one left. The
  // responder is made once, so this is what shows it hears the latest
  // order rather than the one the screen opened with.
  it('drags again from the order the last drag left', async () => {
    show();
    dragBy('pho', 170);
    expect(cards()).toEqual(['card:Cafe Giang', 'card:Pho 10', 'card:Fine Arts Museum']);
    dragBy('museum', -500);
    expect(cards()).toEqual(['card:Fine Arts Museum', 'card:Cafe Giang', 'card:Pho 10']);
    await pastTheBeat();
    expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['museum', 'cafe', 'pho']);
  });

  // A terminated touch (a call, the app leaving the screen) lands the
  // card where it was over, the same as letting go.
  it('lands the card when the system takes the touch away', () => {
    show();
    lift('pho');
    claim('pho');
    move(170);
    act(() => { cfg().onPanResponderTerminate!(evt, at(170)); });
    expect(cards()).toEqual(['card:Cafe Giang', 'card:Pho 10', 'card:Fine Arts Museum']);
  });

  // While the card is up: the cards it has passed step into the room it
  // left, the list stops scrolling under the drag, and the lifted card's
  // cell is raised over the ones it crosses. All of it undone on landing.
  it('steps the passed cards aside, holds the list still and raises the lifted card', () => {
    show();
    const scroller = () => {
      for (let e = el('pho').parentElement; e; e = e.parentElement) {
        if (getComputedStyle(e).overflowY) return e;
      }
      throw new Error('no scroll view');
    };
    expect(getComputedStyle(scroller()).overflowY).not.toBe('hidden');
    const before = el('pho');
    lift('pho');
    // Held still from the moment it lifts, before the finger has moved.
    expect(getComputedStyle(scroller()).overflowY).toBe('hidden');
    claim('pho');
    move(500);
    // The same card, not a new one: a remount mid-drag is a dropped touch.
    expect(el('pho')).toBe(before);
    expect(el('pho').style.transform).toContain('translateY(500px)');
    expect(el('pho').style.transform).toContain(`scale(${LIFT_SCALE})`);
    expect(el('cafe').style.transform).toBe('translateY(-320px)');
    expect(el('museum').style.transform).toBe('translateY(-320px)');
    expect(getComputedStyle(el('pho').parentElement!).zIndex).toBe('10');
    expect(getComputedStyle(el('cafe').parentElement!).zIndex).not.toBe('10');
    move(170);
    expect(el('cafe').style.transform).toBe('translateY(-320px)');
    expect(el('museum').style.transform).toBe('');
    drop();
    for (const slug of ['pho', 'cafe', 'museum']) {
      expect(el(slug).style.transform).toBe('');
      expect(getComputedStyle(el(slug).parentElement!).zIndex).not.toBe('10');
    }
    expect(getComputedStyle(scroller()).overflowY).not.toBe('hidden');
  });

  // Measured from where the finger was when the card lifted, not from
  // where the touch began or from the top of the page.
  it('follows the finger from where the card lifted', () => {
    show();
    lift('pho');
    claim('pho');
    move(0);
    expect(el('pho').style.transform).toContain('translateY(0px)');
    move(-40);
    expect(el('pho').style.transform).toContain('translateY(-40px)');
  });

  // A card with no photo, or a longer name, is a different height.
  it('measures each card, so crossing a short one takes a shorter drag', () => {
    show();
    measure('cafe', 200);
    lift('pho');
    claim('pho');
    // Passed at half of the measured 200, which the 320 guess would not be.
    move(99);
    expect(el('cafe').style.transform).toBe('');
    move(100);
    expect(el('cafe').style.transform).toBe('translateY(-320px)');
    drop();
    expect(cards()).toEqual(['card:Cafe Giang', 'card:Pho 10', 'card:Fine Arts Museum']);
  });

  it('writes nothing for a card put back where it was', async () => {
    show();
    dragBy('cafe', 400, 10);
    await pastTheBeat();
    expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
    expect(spies.reorderCollection).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });

  // Held, then let go without moving: the finger came up on the card's
  // own button, which is the only thing that hears it. The card goes back.
  it('puts a card back when it is held and let go without a move', async () => {
    show();
    const before = el('pho');
    lift('pho');
    expect(before.style.transform).toContain(`scale(${LIFT_SCALE})`);
    act(() => { card('pho').onPressOut!(); });
    expect(el('pho').style.transform).toBe('');
    // And the list does not think a card is still up.
    expect(claim('pho')).toBe(false);
    await pastTheBeat();
    expect(spies.reorderCollection).not.toHaveBeenCalled();
  });

  // An ordinary tap lets go of the button too, with nothing lifted.
  it('ignores a press that ends without a hold', () => {
    show();
    act(() => { card('pho').onPressOut!(); });
    expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
    expect(screen.queryByText('Saving…')).toBeNull();
  });

  // VoiceOver cannot drag. Each card offers the moves as actions, only
  // the ones that go somewhere, and its hint says the card can be held.
  it('offers Move up and Move down to VoiceOver, except off either end', () => {
    show();
    const names = (slug: string) => card(slug).accessibilityActions!.map((a) => a.name);
    expect(names('pho')).toEqual(['moveDown']);
    expect(names('cafe')).toEqual(['moveUp', 'moveDown']);
    expect(names('museum')).toEqual(['moveUp']);
    expect(card('cafe').accessibilityActions!.map((a) => a.label)).toEqual(['Move up', 'Move down']);
    expect(card('cafe').accessibilityHint).toBe('Hold and drag to change the order.');
  });

  it('saves a run of VoiceOver moves as one write', async () => {
    show();
    // [pho, cafe, museum] → pho down → [cafe, pho, museum] → museum up → [cafe, museum, pho]
    down('pho');
    up('museum');
    expect(cards()).toEqual(['card:Cafe Giang', 'card:Fine Arts Museum', 'card:Pho 10']);
    await pastTheBeat();
    expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['cafe', 'museum', 'pho']);
  });

  // The beat is counted from the last move, not the first. The test above
  // passes either way — two timers inside one wait are still one write —
  // and with `shuffle`'s clearTimeout taken out nothing failed.
  it('waits its beat after the last move, not the first', async () => {
    show();
    down('pho');
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    up('museum');
    // 800 ms since the first move, 400 since the last: nothing written yet.
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(spies.reorderCollection).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['cafe', 'museum', 'pho']);
  });

  it('names the actions in the reader\'s language', () => {
    state.lang = 'vi';
    show();
    expect(card('cafe').accessibilityActions!.map((a) => a.label)).toEqual(['Chuyển lên', 'Chuyển xuống']);
    expect(card('cafe').accessibilityHint).toBe('Giữ rồi kéo để đổi thứ tự.');
  });

  // One write in flight, and the latest order after it: a move made while
  // the first write is out is not lost, and not written in parallel.
  it('writes a move made during a write once that write returns', async () => {
    let land!: () => void;
    spies.reorderCollection.mockImplementationOnce(() => new Promise<void>((r) => { land = r; }));
    show();
    down('pho');
    await pastTheBeat();
    expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    down('pho');
    await pastTheBeat();
    expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    await act(async () => { land(); await vi.advanceTimersByTimeAsync(0); });
    expect(spies.reorderCollection).toHaveBeenCalledTimes(2);
    expect(spies.reorderCollection).toHaveBeenLastCalledWith('old-quarter', ['cafe', 'museum', 'pho']);
    // Once, when the last order is in, not once per write.
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('goes back to the saved order and says so when the order cannot be saved', async () => {
    spies.reorderCollection.mockRejectedValueOnce(new Error('timeout'));
    show();
    down('pho');
    await pastTheBeat();
    expect(alert).toHaveBeenCalledWith('Could not save the order', 'timeout');
    expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
    expect(announce).not.toHaveBeenCalled();
  });

  it('writes a waiting move when the screen goes', () => {
    const view = render(
      <CollectionDetailScreen
        navigation={nav().n}
        route={{ params: { slug: 'old-quarter' } } as RootRoute<'CollectionDetail'>}
      />,
    );
    down('pho');
    view.unmount();
    expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['cafe', 'pho', 'museum']);
  });

  it('back leaves the screen straight away, with no mode to leave first', () => {
    const { raw } = show();
    down('pho');
    fireEvent.click(button('Back'));
    expect(raw.goBack).toHaveBeenCalledTimes(1);
  });

  // The draft is only a bridge to the server's answer. Once the server
  // agrees it steps aside, so an order changed later elsewhere shows here.
  it('follows the server again once the server has caught up', async () => {
    const route = { params: { slug: 'old-quarter' } } as RootRoute<'CollectionDetail'>;
    const navigation = nav().n;
    const view = render(<CollectionDetailScreen navigation={navigation} route={route} />);
    down('pho');
    await pastTheBeat();
    state.mine = [collection({}, [CAFE, PHO, MUSEUM])];
    view.rerender(<CollectionDetailScreen navigation={navigation} route={route} />);
    expect(cards()).toEqual(['card:Cafe Giang', 'card:Pho 10', 'card:Fine Arts Museum']);
    state.mine = [collection({}, [MUSEUM, CAFE, PHO])];
    view.rerender(<CollectionDetailScreen navigation={navigation} route={route} />);
    expect(cards()).toEqual(['card:Fine Arts Museum', 'card:Cafe Giang', 'card:Pho 10']);
  });

  // The arranging mode (owner, 14 Dec 2026; `useListEdit`): the first hold
  // starts it, and it stays after the finger has gone — every place wears
  // a ✕ that takes it out of the list at once, a press opens nothing, and
  // the bar's tick leaves.
  describe('the arranging mode', () => {
    const settle = () => act(async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); });
    /** Hold a card and let it go where it is: the mode, and nothing moved. */
    const hold = (slug: string) => { lift(slug); act(() => { card(slug).onPressOut!(); }); };
    const badge = (at: number) => screen.getByTestId(`collection-remove-${at}`);
    const said = () => spies.say.mock.calls.at(-1)![0] as { text: string; action: string; onAction: () => void };
    beforeEach(() => {
      alert.mockClear();
      spies.say.mockReset();
      spies.note.mockClear();
      for (const k of ['mineReload', 'sharedReload', 'colsReload'] as const) spies[k].mockClear();
      spies.removePlaceFromCollection.mockReset().mockResolvedValue(undefined);
      spies.addPlaceToCollection.mockReset().mockResolvedValue(undefined);
      spies.reorderCollection.mockClear();
    });

    it('begins at the first hold and outlasts it: a ✕ on every place, a tick where the camera was', () => {
      show();
      expect(screen.queryByTestId('collection-remove-0')).toBeNull();
      expect(screen.queryByTestId('collection-bar-done')).toBeNull();
      hold('cafe');
      for (const at of [0, 1, 2]) expect(badge(at)).toBeTruthy();
      expect(badge(1).getAttribute('aria-label')).toBe('Remove Cafe Giang from the collection');
      expect(screen.getByTestId('collection-bar-done').getAttribute('aria-label')).toBe('Done');
      expect(screen.queryByTestId('collection-bar-camera')).toBeNull();
      expect(spies.reorderCollection).not.toHaveBeenCalled();
    });

    it('opens no place while it lasts, and opens them again after the tick', () => {
      const { raw } = show();
      hold('pho');
      fireEvent.click(screen.getByText('card:Cafe Giang'));
      expect(raw.navigate).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('collection-bar-done'));
      expect(screen.queryByTestId('collection-remove-0')).toBeNull();
      expect(screen.queryByTestId('collection-bar-done')).toBeNull();
      fireEvent.click(screen.getByText('card:Cafe Giang'));
      expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', expect.objectContaining({ slug: 'cafe' }));
    });

    // A list also shared with the reader is read from the shared copy: an
    // order saved and not read back there was the cover's bug of 13 Dec.
    it('reads the shared copy again too once an order is saved', async () => {
      show();
      dragBy('pho', 400);
      await pastTheBeat();
      expect(spies.sharedReload).toHaveBeenCalled();
    });

    // The way in for a reader who has not found the hold (owner, 14 Dec).
    it('begins from the ⋯ too: "Arrange & remove places" opens the mode with no hold', async () => {
      show();
      expect(screen.queryByTestId('collection-remove-0')).toBeNull();
      openMenu();
      fireEvent.click(screen.getByTestId('collection-menu-arrange'));
      // The row's press lands once the sheet has gone (`ActionSheet`).
      await pastTheBeat();
      for (const at of [0, 1, 2]) expect(badge(at)).toBeTruthy();
      expect(screen.getByTestId('collection-bar-done')).toBeTruthy();
    });

    it('has no such row on a list with one place, which has nothing to arrange', () => {
      state.places = [PHO];
      state.mine = [collection({}, [PHO])];
      show();
      openMenu();
      expect(screen.queryByTestId('collection-menu-arrange')).toBeNull();
    });

    it('still moves a place held and dragged', async () => {
      show();
      hold('pho');
      dragBy('pho', 400);
      await pastTheBeat();
      expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['cafe', 'pho', 'museum']);
      expect(badge(0)).toBeTruthy();
    });

    it('takes a place out at a press of its ✕, with no question: gone at once, written, every copy read again, and said', async () => {
      show();
      hold('pho');
      fireEvent.click(badge(1));
      // Before the write has answered.
      expect(cards()).toEqual(['card:Pho 10', 'card:Fine Arts Museum']);
      expect(alert).not.toHaveBeenCalled();
      await settle();
      expect(spies.removePlaceFromCollection).toHaveBeenCalledExactlyOnceWith('old-quarter', 'cafe', 'c1');
      for (const k of ['mineReload', 'sharedReload', 'colsReload'] as const) expect(spies[k]).toHaveBeenCalled();
      // The owner's own taking out is noted, as their Save sheet's is.
      expect(spies.note).toHaveBeenCalledExactlyOnceWith('cafe', 'unsave');
      expect(said().text).toBe('Removed Cafe Giang');
      expect(said().action).toBe('Undo');
      // Still arranging: the next ✕ is one press away.
      expect(badge(0)).toBeTruthy();
    });

    it('puts it back where it stood on "Undo": added again, then the order it was taken from', async () => {
      show();
      hold('pho');
      fireEvent.click(badge(1));
      await settle();
      const order: string[] = [];
      spies.addPlaceToCollection.mockImplementation(async () => { order.push('add'); });
      spies.reorderCollection.mockImplementation(async () => { order.push('order'); });
      act(() => { said().onAction(); });
      await settle();
      expect(spies.addPlaceToCollection).toHaveBeenCalledExactlyOnceWith('old-quarter', 'cafe', 3, 'c1');
      expect(spies.reorderCollection).toHaveBeenCalledExactlyOnceWith('old-quarter', ['pho', 'cafe', 'museum']);
      expect(order).toEqual(['add', 'order']);
      expect(spies.note).toHaveBeenLastCalledWith('cafe', 'save');
    });

    it('draws the place again and says so when it could not be taken out', async () => {
      spies.removePlaceFromCollection.mockRejectedValue(new Error('offline'));
      show();
      hold('pho');
      fireEvent.click(badge(1));
      await settle();
      expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
      expect(alert).toHaveBeenCalledExactlyOnceWith('Could not remove the place', 'offline');
      expect(spies.say).not.toHaveBeenCalled();
      expect(spies.note).not.toHaveBeenCalled();
    });

    it('says so when "Undo" could not put it back', async () => {
      show();
      hold('pho');
      fireEvent.click(badge(1));
      await settle();
      spies.addPlaceToCollection.mockRejectedValue(new Error('offline'));
      act(() => { said().onAction(); });
      await settle();
      expect(alert).toHaveBeenCalledExactlyOnceWith('Could not put the place back', 'offline');
      expect(spies.reorderCollection).not.toHaveBeenCalled();
    });

    it('forgets a place taken out once the list is read again without it, and shows it if it comes back', async () => {
      const navigation = nav();
      const route = { params: { slug: 'old-quarter' } } as RootRoute<'CollectionDetail'>;
      const drawn = render(<CollectionDetailScreen navigation={navigation.n} route={route} />);
      const page = { again: () => drawn.rerender(<CollectionDetailScreen navigation={navigation.n} route={route} />) };
      hold('pho');
      fireEvent.click(badge(1));
      await settle();
      // The reload: the list as the server has it now.
      state.mine = [collection({}, [PHO, MUSEUM])];
      page.again();
      expect(cards()).toEqual(['card:Pho 10', 'card:Fine Arts Museum']);
      // And after "Undo" has landed and been read.
      state.mine = [collection({}, [PHO, CAFE, MUSEUM])];
      page.again();
      expect(cards()).toEqual(['card:Pho 10', 'card:Cafe Giang', 'card:Fine Arts Museum']);
    });

    it('ends by itself when the list is down to one place, which has no order', async () => {
      state.places = [PHO, CAFE];
      state.mine = [collection({}, [PHO, CAFE])];
      show();
      hold('pho');
      fireEvent.click(badge(1));
      await settle();
      expect(screen.queryByTestId('collection-remove-0')).toBeNull();
      expect(screen.queryByTestId('collection-bar-done')).toBeNull();
    });

    // The line over the places that says one can be held (owner, 14 Dec
    // 2026; `useArrangeHint`): gone for good at its ✕, or the first time
    // the reader is in the mode.
    describe('the line that says a place can be held', () => {
      const TOLD = 'citycrew.collection.arrangeHint.v1:me';
      const line = () => screen.queryByTestId('collection-arrange-hint');
      beforeEach(async () => { await AsyncStorage.removeItem(TOLD); vi.mocked(AsyncStorage.setItem).mockClear(); });
      afterEach(async () => { await AsyncStorage.removeItem(TOLD); });
      const again = () => { cleanup(); show(); return settle(); };

      it('is over the places of a list that is yours, once it is known you were not told', async () => {
        show();
        // While the read is out, nothing: a reader who closed it would see it flash.
        expect(line()).toBeNull();
        await settle();
        expect(line()!.textContent).toContain('Hold a place to arrange or remove it');
        // The four arrows, then the ✕: not the ring with a dot, which read as a ticked radio button.
        expect([...line()!.querySelectorAll('[data-icon]')].map((g) => g.getAttribute('data-icon'))).toEqual(['move-outline', 'close']);
        // Not `accentInk`: that is the ink for the solid fill, and on this tint it is the ground's colour.
        expect(textStyleOf(within(line()!).getByText('Hold a place to arrange or remove it'))?.color).toBe(colors.textSecondary);
      });

      it('goes at its ✕ and does not come back', async () => {
        show();
        await settle();
        fireEvent.click(screen.getByTestId('collection-arrange-hint-close'));
        expect(line()).toBeNull();
        expect(AsyncStorage.setItem).toHaveBeenCalledWith(TOLD, 'seen');
        // The ✕ is not a way into the mode.
        expect(screen.queryByTestId('collection-remove-0')).toBeNull();
        await again();
        expect(line()).toBeNull();
      });

      it('goes at the first hold and does not come back', async () => {
        show();
        await settle();
        hold('pho');
        expect(line()).toBeNull();
        expect(AsyncStorage.setItem).toHaveBeenCalledWith(TOLD, 'seen');
        await again();
        expect(line()).toBeNull();
      });

      it('goes when the mode is opened from the menu', async () => {
        show();
        await settle();
        openMenu();
        fireEvent.click(screen.getByTestId('collection-menu-arrange'));
        await pastTheBeat();
        expect(line()).toBeNull();
        expect(AsyncStorage.setItem).toHaveBeenCalledWith(TOLD, 'seen');
      });

      it('is not said on a list with one place, which has nothing to hold', async () => {
        state.places = [PHO];
        state.mine = [collection({}, [PHO])];
        show();
        await settle();
        expect(line()).toBeNull();
      });

      it('is not said to a reader who cannot arrange the list', async () => {
        state.mine = [];
        state.cols = [collection({ slug: 'theirs', owner_id: 'curator', is_public: true, curator_handle: 'curator' })];
        show('theirs');
        await settle();
        expect(line()).toBeNull();
      });

      it('is said to the desk on somebody else’s public list', async () => {
        guideGrant.prime(state.uid, { cities: [], editor: true });
        state.mine = [];
        state.cols = [collection({ slug: 'theirs', owner_id: 'curator', is_public: true, curator_handle: 'curator' })];
        show('theirs');
        await settle();
        expect(line()).not.toBeNull();
        guideGrant.reset();
      });
    });

    // The desk's hand on somebody else's public list (`deskMayEdit`).
    describe('for the desk', () => {
      beforeEach(() => guideGrant.prime(state.uid, { cities: [], editor: true }));
      afterEach(() => guideGrant.reset());
      const theirs = (over: Partial<Collection> = {}) => {
        state.mine = [];
        state.cols = [collection({ slug: 'theirs', owner_id: 'curator', is_public: true, curator_handle: 'curator', ...over })];
      };

      it('arranges and takes out as the owner does, and notes nothing of its own taste', async () => {
        theirs();
        show('theirs');
        hold('pho');
        fireEvent.click(badge(1));
        await settle();
        expect(spies.removePlaceFromCollection).toHaveBeenCalledExactlyOnceWith('theirs', 'cafe', 'c1');
        expect(spies.note).not.toHaveBeenCalled();
        expect(said().text).toBe('Removed Cafe Giang');
        act(() => { said().onAction(); });
        await settle();
        expect(spies.reorderCollection).toHaveBeenCalledExactlyOnceWith('theirs', ['pho', 'cafe', 'museum']);
        expect(spies.note).not.toHaveBeenCalled();
        // No "Add place" on a list that is not its own.
        expect(screen.queryByTestId('collection-add-place')).toBeNull();
      });

      it('finds the way in on the ⋯ of a list that is not its own', async () => {
        theirs();
        show('theirs');
        openMenu();
        fireEvent.click(screen.getByTestId('collection-menu-arrange'));
        await pastTheBeat();
        expect(badge(0)).toBeTruthy();
      });

      it('has nothing to hold on a list that is not public', () => {
        theirs({ is_public: false });
        state.shared = state.cols;
        state.cols = [];
        show('theirs');
        expect(card('pho').onLongPress).toBeUndefined();
      });
    });

    it('gives a reader who is neither nothing to hold', () => {
      state.mine = [];
      state.cols = [collection({ slug: 'theirs', owner_id: 'curator', is_public: true, curator_handle: 'curator' })];
      show('theirs');
      expect(card('pho').onLongPress).toBeUndefined();
      openMenu();
      expect(screen.queryByTestId('collection-menu-arrange')).toBeNull();
    });
  });
});

it('does not show instructional tip boxes in collections', () => {
  show();
  expect(document.querySelector('[data-testid^="tip-"]')).toBeNull();
});

// The screen draws again on a save anywhere, on every slot a held card
// passes and on a chip; a card draws again only when something it shows
// has moved (owner, 30 Oct 2026). Before, each of those drew every card.
describe('drawing the cards', () => {
  const STALL = place('stall', 'Banh Mi Stall');
  const route = { params: { slug: 'old-quarter' } } as RootRoute<'CollectionDetail'>;
  const Y0 = 480;
  const evt = {} as never;
  const at = (dy: number) => ({ moveY: Y0 + dy }) as never;
  beforeEach(() => {
    state.places = [PHO, CAFE, MUSEUM, STALL];
    state.mine = [collection({}, [PHO, CAFE, MUSEUM, STALL])];
    responder.config = null;
  });
  const drawn = () => Object.fromEntries(draws);

  // What a bookmark tapped anywhere hands the screen: your lists again,
  // fetched afresh, this one unchanged.
  it('draws no card again when your lists come back with this one unchanged', () => {
    const { n } = nav();
    const r = render(<CollectionDetailScreen navigation={n} route={route} />);
    draws.clear();
    state.mine = [collection({}, [PHO, CAFE, MUSEUM, STALL])];
    r.rerender(<CollectionDetailScreen navigation={n} route={route} />);
    expect(screen.getAllByText(/^card:/)).toHaveLength(4);
    expect(drawn()).toEqual({});
  });

  it('draws no tile again either, on the grid', () => {
    const { n } = nav();
    views.fallback = null;
    const r = render(<CollectionDetailScreen navigation={n} route={route} />);
    expect(screen.getAllByText(/^tile:/)).toHaveLength(4);
    draws.clear();
    state.mine = [collection({}, [PHO, CAFE, MUSEUM, STALL])];
    r.rerender(<CollectionDetailScreen navigation={n} route={route} />);
    expect(drawn()).toEqual({});
  });

  it('draws again, for a slot the held card passes, only the card that stepped aside', () => {
    show();
    act(() => { cardProps.get('pho')!.onLongPress!({ nativeEvent: { pageY: Y0 } }); });
    act(() => {
      responder.config!.onMoveShouldSetPanResponderCapture!(evt, at(0));
      responder.config!.onPanResponderGrant!(evt, at(0));
      cardProps.get('pho')!.onPressOut!();
    });
    draws.clear();
    // Past half of the next card: Cafe Giang steps up into the room.
    act(() => { responder.config!.onPanResponderMove!(evt, at(170)); });
    expect(screen.getByTestId('drag-cafe').style.transform).not.toBe('');
    expect(drawn()).toEqual({ cafe: 1 });
    // On past the museum too: the cafe stays as far aside as it was, so
    // only the museum moves.
    draws.clear();
    act(() => { responder.config!.onPanResponderMove!(evt, at(500)); });
    expect(drawn()).toEqual({ museum: 1 });
  });

  // Somebody else's list: cards that only open, and tiles the same.
  it('draws no card or tile of somebody else’s list again when the catalog comes back unchanged', () => {
    const { n } = nav();
    state.mine = [];
    state.cols = [theirs({}, [PHO, CAFE, MUSEUM, STALL])];
    const r = render(<CollectionDetailScreen navigation={n} route={route} />);
    expect(screen.getAllByText(/^card:/)).toHaveLength(4);
    draws.clear();
    state.cols = [theirs({}, [PHO, CAFE, MUSEUM, STALL])];
    r.rerender(<CollectionDetailScreen navigation={n} route={route} />);
    expect(drawn()).toEqual({});
    cleanup();
    views.fallback = null;
    const g = render(<CollectionDetailScreen navigation={n} route={route} />);
    expect(screen.getAllByText(/^tile:/)).toHaveLength(4);
    draws.clear();
    state.cols = [theirs({}, [PHO, CAFE, MUSEUM, STALL])];
    g.rerender(<CollectionDetailScreen navigation={n} route={route} />);
    expect(drawn()).toEqual({});
  });

  // A card not drawn since the last move still moves the place from where
  // it stands now, not from where it stood when it was last drawn.
  it('steps a card the last move left alone from the order as it is now', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      show();
      draws.clear();
      act(() => { cardProps.get('pho')!.onAccessibilityAction!({ nativeEvent: { actionName: 'moveDown' } }); });
      // The two that changed places drew again; the stall, still fourth, did not.
      expect(drawn()).toEqual({ cafe: 1, pho: 1 });
      act(() => { cardProps.get('stall')!.onAccessibilityAction!({ nativeEvent: { actionName: 'moveUp' } }); });
      expect(screen.getAllByText(/^card:/).map((e) => e.textContent)).toEqual([
        'card:Cafe Giang', 'card:Pho 10', 'card:Banh Mi Stall', 'card:Fine Arts Museum',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

// iOS 26 goes back on a swipe to the right from anywhere, and that swipe
// took a dragged tile's screen with it (owner, 30 Oct 2026). While the
// list can be arranged, back is the left edge's alone.
describe('the swipe back', () => {
  /** The last word the screen gave on the swipe from anywhere. */
  const swipeFromAnywhere = (raw: { setOptions: ReturnType<typeof vi.fn> }) =>
    (raw.setOptions.mock.calls.at(-1)?.[0] as { fullScreenGestureEnabled?: boolean } | undefined)
      ?.fullScreenGestureEnabled;

  it('is the left edge’s alone on a list of yours that can be arranged', () => {
    const { raw } = show();
    expect(swipeFromAnywhere(raw)).toBe(false);
  });

  it('is anywhere again on a list of yours with one place, which has no order to change', () => {
    state.mine = [collection({}, [PHO])];
    const { raw } = show();
    expect(swipeFromAnywhere(raw)).toBe(true);
  });

  it('is anywhere on somebody else’s list', () => {
    state.mine = [];
    state.cols = [theirs()];
    const { raw } = show();
    expect(swipeFromAnywhere(raw)).toBe(true);
  });

  // Narrowed by a chip, the cards do not lift; cleared, they do again.
  it('follows the chips: anywhere while they narrow the list, the edge once they let it go', () => {
    state.places = [
      place('pho', 'Pho 10', { categories: ['eats'] } as Partial<Place>),
      place('cafe', 'Cafe Giang', { categories: ['cafes'] } as Partial<Place>),
    ];
    state.mine = [collection({}, state.places as Place[])];
    const { raw } = show();
    expect(swipeFromAnywhere(raw)).toBe(false);
    fireEvent.click(screen.getByTestId('collection-kinds-cafes'));
    expect(swipeFromAnywhere(raw)).toBe(true);
    fireEvent.click(screen.getByTestId('collection-kinds-cafes'));
    expect(swipeFromAnywhere(raw)).toBe(false);
  });
});

describe('deleting', () => {
  it('asks first, naming the list, and Cancel does nothing', () => {
    show();
    openMenu();
    pick('Delete collection');
    expect(alert.mock.calls.at(-1)![0]).toBe('Delete this collection?');
    expect(alert.mock.calls.at(-1)![1]).toBe('"Old Quarter eats" will be gone for good.');
    pressInAlert('Cancel');
    expect(spies.deleteCollection).not.toHaveBeenCalled();
  });

  it('deletes, un-saves every member in the taste profile, and leaves', async () => {
    const { raw } = show();
    openMenu();
    pick('Delete collection');
    pressInAlert('Delete');
    expect(spies.deleteCollection).toHaveBeenCalledWith('old-quarter');
    await waitFor(() => expect(raw.goBack).toHaveBeenCalled());
    expect(spies.note.mock.calls).toEqual([['pho', 'unsave'], ['cafe', 'unsave'], ['museum', 'unsave']]);
    expect(spies.mineReload).toHaveBeenCalled();
    // The public catalog too, or a deleted public list stays on the shelf.
    expect(spies.colsReload).toHaveBeenCalled();
  });

  it('records nothing and stays put when the delete fails', async () => {
    spies.deleteCollection.mockRejectedValueOnce(new Error('denied'));
    const { raw } = show();
    openMenu();
    pick('Delete collection');
    pressInAlert('Delete');
    await waitFor(() => expect(alert).toHaveBeenLastCalledWith('Could not delete', 'denied'));
    expect(spies.note).not.toHaveBeenCalled();
    expect(raw.goBack).not.toHaveBeenCalled();
  });
});

describe("somebody else's list", () => {
  beforeEach(() => {
    state.mine = [];
    state.cols = [theirs()];
  });

  it('credits the curator, hides owner-only marks and says "No places" when empty', () => {
    state.cols = [theirs({}, [])];
    show();
    expect(screen.getByTestId('collection-curator').textContent).toBe('hanoicrew');
    // No places, no count: the line below says so in words.
    expect(screen.queryByTestId('collection-count')).toBeNull();
    expect(screen.getByTestId('collection-desc').querySelector('[data-icon="location-outline"]')).toBeNull();
    expect(screen.getByText('No places in this collection yet.')).toBeTruthy();
    expect(screen.queryByText('Nothing here yet.')).toBeNull();
    expect(screen.queryByText('Public')).toBeNull();
    expect(screen.queryByText(/Private/)).toBeNull();
    expect(screen.queryByText('From search or your bookmarks')).toBeNull();
  });

  it('offers a visitor no Add place over the places', () => {
    show();
    expect(screen.getByText('card:Pho 10')).toBeTruthy();
    expect(screen.queryByTestId('collection-add-cell')).toBeNull();
  });

  // No Share row since 17 Nov 2026: it was an alert saying there was no
  // link to send, and a visitor has nothing else to share.
  it('offers Save a copy and Report — never Edit, Reorder, Publish, Share or Delete', () => {
    show();
    openMenu();
    expect(menuTitles()).toEqual(['Plan a trip', 'Save a copy', 'Activity', 'Grid', 'List', 'Report this list']);
    expect(screen.queryByTestId('collection-menu-share')).toBeNull();
    expect(screen.queryByTestId('collection-share')).toBeNull();
    expect(menuRow('Report this list').textContent).toBe('Report this list');
    // Report alone in the warning red: the row about a person. And alone
    // in its card, under the views, as Delete is on your own list; Save
    // a copy is with the other things you do with a list, above them.
    const red = menuRows().filter((r) => r.querySelector(`[data-color="${String(colors.bad)}"]`));
    expect(red.map((r) => r.getAttribute('aria-label'))).toEqual(['Report this list']);
    expect(menuRow('Report this list').parentElement!.childElementCount).toBe(1);
    expect(menuRow('Save a copy').parentElement).toBe(menuRow('Plan a trip').parentElement);
    for (const label of ['Edit collection', 'Reorder places', 'Make public', 'Make private', 'Delete collection', 'Add place']) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });

  it('leaves Report out when the report flow says this cannot be reported', () => {
    spies.canReport.mockImplementation(() => false);
    show();
    openMenu();
    expect(spies.canReport).toHaveBeenCalledWith({ kind: 'collection', id: 'c1', ownerId: 'curator' });
    expect(screen.queryByText('Report this list')).toBeNull();
  });

  it('reports the list with its id, owner and title', () => {
    show();
    openMenu();
    pick('Report this list');
    expect(spies.report).toHaveBeenCalledWith({
      kind: 'collection', id: 'c1', ownerId: 'curator', name: 'Old Quarter eats',
    });
  });

  it('Save a copy opens the form with the source, its description untouched and the order', () => {
    const { raw } = show();
    openMenu();
    // The promise, on the row, before the tap.
    expect(menuRow('Save a copy').textContent).toBe('Save a copy');
    expect(menuRow('Save a copy').querySelector('[data-icon="copy-outline"]')).toBeTruthy();
    pick('Save a copy');
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      copyFrom: {
        sourceId: 'c1',
        cityId: 'hanoi',
        title: 'Old Quarter eats',
        // No "Copied from" line: where a copy came from is `copied_from`
        // on the row and the curator's Activity, not the copy's text.
        desc: 'Where we eat.',
        placeSlugs: ['pho', 'cafe', 'museum'],
        // And nothing about kinds: a copy's are its places'.
      },
    });
  });

  it('falls back to the city on screen, and omits an absent description', () => {
    state.cols = [theirs({ city_id: null, desc_en: null, curator_handle: null })];
    state.city = { id: 'saigon' };
    const { raw } = show();
    openMenu();
    pick('Save a copy');
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      copyFrom: expect.objectContaining({ cityId: 'saigon', desc: '' }),
    });
  });

  it('leaves Save a copy out when no city is known at all', () => {
    state.cols = [theirs({ city_id: null })];
    state.city = null;
    const { raw } = show();
    openMenu();
    // A row that could only close the menu is not offered.
    expect(menuTitles()).toEqual(['Plan a trip', 'Activity', 'Grid', 'List', 'Report this list']);
    expect(screen.queryByText('Save a copy')).toBeNull();
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  it('likes the list from the heart, with its id and slug', () => {
    state.likes = { 'old-quarter': 3 };
    show();
    const heart = button('Like');
    // react-native-web drops `accessibilityState`, so the state is read
    // off the label and the glyph — which is what a reader gets anyway.
    expect(heart.querySelector('[data-icon="heart-outline"]')).toBeTruthy();
    // In the heart: the place count beside the pin is a bare figure too.
    expect(within(heart).getByText('3')).toBeTruthy();
    fireEvent.click(heart);
    expect(spies.toggleLike).toHaveBeenCalledWith({ id: 'c1', slug: 'old-quarter' });
    expect(spies.askToSignIn).not.toHaveBeenCalled();
  });

  it('draws a liked list as Unlike, and hides a zero tally', () => {
    state.myLikes = ['c1'];
    state.likes = { 'old-quarter': 0 };
    show();
    const heart = button('Unlike');
    expect(heart.querySelector('[data-icon="heart"]')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
    fireEvent.click(heart);
    expect(spies.toggleLike).toHaveBeenCalledWith({ id: 'c1', slug: 'old-quarter' });
  });

  it('shows no heart on a list without an id', () => {
    state.cols = [theirs({ id: undefined } as Partial<Collection>)];
    show();
    expect(screen.queryByRole('button', { name: /like/i })).toBeNull();
  });
});

describe('the curator face', () => {
  beforeEach(() => {
    state.mine = [];
    state.cols = [theirs()];
  });

  it('uses the cached avatar and skips the lookup', () => {
    state.cachedAvatar = 'https://img/face.jpg';
    show();
    expect(document.querySelector('img[src="https://img/face.jpg"]')).toBeTruthy();
    expect(spies.profileLookup).toHaveBeenCalledWith(null);
  });

  it('looks the handle up normalised, without the stored "@"', () => {
    spies.profileLookup.mockImplementation(() => ({ data: { avatar_url: 'https://img/looked.jpg' }, loading: false }));
    show();
    expect(spies.profileLookup).toHaveBeenCalledWith('hanoicrew');
    expect(document.querySelector('img[src="https://img/looked.jpg"]')).toBeTruthy();
  });

  it('draws no face for a handle with no profile behind it', () => {
    show();
    expect(document.querySelector('img')).toBeNull();
    expect(document.querySelector('[data-icon="person-outline"]')).toBeNull();
  });

  it('holds a blank slot while the lookup is still out', () => {
    spies.profileLookup.mockImplementation(() => ({ data: null, loading: true }));
    show();
    expect(document.querySelector('[data-icon="person-outline"]')).toBeTruthy();
  });

  it('never looks anybody up for your own list', () => {
    state.cols = [];
    state.mine = [collection({ curator_handle: '@me' })];
    show();
    expect(spies.profileLookup).toHaveBeenCalledWith(null);
    expect(screen.queryByText(/@me/)).toBeNull();
  });
});

describe('signed out', () => {
  beforeEach(() => {
    state.uid = null;
    state.mine = [];
    state.cols = [theirs()];
  });

  it('the heart opens the sign-in sheet instead of liking', () => {
    show();
    fireEvent.click(button('Like'));
    expect(spies.askToSignIn).toHaveBeenCalledWith('like');
    expect(spies.toggleLike).not.toHaveBeenCalled();
  });

  it('Save a copy opens the sign-in sheet instead of the form', () => {
    const { raw } = show();
    openMenu();
    pick('Save a copy');
    // The sheet names what was reached for: a copy, not a place.
    expect(spies.askToSignIn).toHaveBeenCalledWith('copy', expect.any(Function));
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  // Finished on the reader's return, as the render that knows they are
  // signed in — and finished as far as the form only: nothing is written
  // until they press its button. See `lib/resume`.
  it('opens the copy form once the guest who asked has signed in', () => {
    const navigation = nav();
    const route = { params: { slug: 'old-quarter' } } as RootRoute<'CollectionDetail'>;
    const { rerender } = render(<CollectionDetailScreen navigation={navigation.n} route={route} />);
    openMenu();
    pick('Save a copy');
    const resume = spies.askToSignIn.mock.calls.at(-1)![1] as () => void;
    state.uid = 'u2';
    rerender(<CollectionDetailScreen navigation={navigation.n} route={route} />);
    act(() => { resume(); });
    expect(spies.askToSignIn).toHaveBeenCalledOnce();
    expect(navigation.raw.navigate).toHaveBeenCalledWith('CollectionForm', expect.objectContaining({
      copyFrom: expect.objectContaining({ cityId: expect.any(String) }),
    }));
  });

  it('a list with no owner is never treated as yours', () => {
    state.cols = [theirs({ owner_id: null })];
    show();
    openMenu();
    expect(screen.queryByText('Delete collection')).toBeNull();
    expect(menuRow('Save a copy')).toBeTruthy();
  });
});

// ── the door to a day ──
//
// The planner has seeded plans from collections since 12 Oct 2026; the
// owner's review asked for the step to be on the list itself, at its foot
// where the Add place slot stood, wearing the planner's own paw. The
// planner decides the city, so this button only sends the slug.
describe('Plan a trip', () => {
  // Never on the card (owner, 16 Oct 2026): the menu always, the dock once
  // scrolled — see "the actions and the dock".
  it('is not on the card', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Plan a trip' })).toBeNull();
    expect(screen.queryByTestId('collection-add')).toBeNull();
  });

  it('is in the owner’s menu, under Add place, wearing the paw, and sends the list as a fresh ask each time', () => {
    show();
    openMenu();
    const row = screen.getByTestId('collection-menu-plan');
    expect(row.querySelector('[data-icon="paw-outline"]')).toBeTruthy();
    // The dock's own sentence for the same act.
    expect(row.textContent).toBe('Plan a trip');
    expect(menuTitles().slice(0, 2)).toEqual(['Add place', 'Plan a trip']);
    pick('Plan a trip');
    expect(spies.goTo).toHaveBeenCalledWith('Ideas', { screen: 'IdeasHome', params: { from: 'old-quarter', at: expect.any(Number) } });
    const first = spies.goTo.mock.calls[0][1].params.at;
    openMenu();
    pick('Plan a trip');
    expect(spies.goTo.mock.calls[1][1].params.at).toBeGreaterThanOrEqual(first);
  });

  it('is not offered on a list with nothing to plan from', () => {
    state.mine = [collection({}, [])];
    show();
    openMenu();
    expect(screen.queryByTestId('collection-menu-plan')).toBeNull();
    expect(menuRow('Add place')).toBeTruthy();
  });

  it('leads a visitor’s menu, above Save a copy', () => {
    state.mine = [];
    state.cols = [theirs()];
    show();
    openMenu();
    expect(menuTitles().slice(0, 2)).toEqual(['Plan a trip', 'Save a copy']);
  });

  it('is not in a visitor’s menu for an empty list', () => {
    state.mine = [];
    state.cols = [theirs({}, [])];
    show();
    openMenu();
    expect(screen.queryByTestId('collection-menu-plan')).toBeNull();
    expect(menuRow('Save a copy')).toBeTruthy();
  });
});

// A friend's list shared with you (12 Nov 2026): private, so in neither
// the public catalog nor yours, and read-only by the owner's call — no
// heart, no copy, no Report (moderation never reaches a private list) and
// no Share (its sentence is about a switch only the owner has).
describe('a friend’s list, shared with you', () => {
  /** Lan's private list, as `fetchSharedWithMe` names it. */
  const lent = (over: Partial<Collection> = {}, members?: Place[]) => collection({
    owner_id: 'lan-id', is_public: false, curator_handle: 'lan', ...over,
  }, members);

  beforeEach(() => {
    state.mine = [];
    state.shared = [lent()];
  });

  it('opens from the lists shared with the reader, asked for as the reader', () => {
    show();
    expect(screen.getByText('Old Quarter eats')).toBeTruthy();
    expect(screen.getByText('card:Pho 10')).toBeTruthy();
    expect(spies.sharedFor).toHaveBeenCalledWith('me');
    expect(screen.queryByText('Collection not found.')).toBeNull();
  });

  it('holds a spinner, not "not found", while the shared lists load', () => {
    state.shared = [];
    state.sharedLoading = true;
    show();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByText('Collection not found.')).toBeNull();
  });

  // A list shared with a group is liked by the group (owner, 17 Nov 2026).
  it('credits the friend whose list it is, says it is shared with you, and offers its heart', () => {
    show();
    expect(screen.getByTestId('collection-handle').textContent).toBe('lan');
    expect(screen.getByTestId('collection-meta').textContent).toBe('Shared with you');
    // The activity row holds the heart.
    const row = screen.getByTestId('collection-activity');
    expect(row.textContent).toBe('');
    expect(row.contains(screen.getByRole('button', { name: 'Like' }))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Like' }));
    expect(spies.toggleLike).toHaveBeenCalledTimes(1);
    // Nor the owner's word for who can see it.
    expect(screen.queryByTestId('collection-visibility')).toBeNull();
  });

  it('gives the card’s corner the ⋯ alone, and no copy', () => {
    show();
    const card = screen.getByTestId('collection-desc');
    expect(card.contains(screen.getByTestId('collection-more'))).toBe(true);
    // Two buttons on the card: the ⋯ and the heart.
    expect(card.querySelectorAll('[role="button"]')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Save a copy' })).toBeNull();
  });

  it('keeps the menu to planning, the activity and the two views: no copy, Share or Report', () => {
    show();
    openMenu();
    expect(menuTitles()).toEqual(['Plan a trip', 'Activity', 'Grid', 'List']);
    expect(screen.queryByText('Save a copy')).toBeNull();
    expect(screen.queryByTestId('collection-menu-share')).toBeNull();
    expect(screen.queryByText('Report this list')).toBeNull();
  });

  // With nothing to plan from, the card of acts above the views holds
  // the way to the list's activity alone (it held nothing, and was not
  // drawn, until that row came in on 10 Dec 2026).
  it('heads the menu with the activity alone when there is nothing to plan from', () => {
    state.shared = [lent({}, [])];
    show();
    openMenu();
    expect(menuTitles()).toEqual(['Activity', 'Grid', 'List']);
    const heading = screen.getByRole('heading', { name: 'View' });
    expect(heading.closest('[aria-modal]')).toBeTruthy();
    // The list's name, the one act, then the views under their own name.
    const title = screen.getByRole('heading', { name: 'Old Quarter eats' });
    expect(title.nextElementSibling!.contains(menuRow('Activity'))).toBe(true);
    expect(title.nextElementSibling!.nextElementSibling).toBe(heading);
  });

  // The friend's face opens the friend's page (16 Nov 2026); the block
  // that used to be offered in a sheet here is on that page's ⋯.
  it('opens the friend’s page from the head, by the friend’s handle', () => {
    spies.profileLookup.mockImplementation(() => ({ data: { id: 'lan-id', full_name: 'Lan', avatar_url: '' }, loading: false }));
    const { raw } = show();
    fireEvent.click(screen.getByTestId('collection-curator'));
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Person', { handle: 'lan' });
    expect(screen.queryByRole('button', { name: /Block @lan/ })).toBeNull();
  });

  it('offers no copy in the dock either', () => {
    vi.useFakeTimers();
    try {
      state.ducked = true;
      show();
      act(() => {
        const p = propsWhere((q) => q.testID === 'collection-intro');
        (p.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: 8, height: 300 } } });
      });
      act(() => {
        const p = propsWhere((q) => typeof q.onScroll === 'function' && 'ListHeaderComponent' in q);
        (p.onScroll as (e: unknown) => void)({ nativeEvent: {
          contentOffset: { x: 0, y: 400 }, contentSize: { width: 390, height: 2000 }, layoutMeasurement: { width: 390, height: 844 },
        } });
      });
      act(() => { vi.advanceTimersByTime(400); });
      expect(screen.getByTestId('collection-dock').textContent).toBe('Plan a tripUse it for a trip');
      expect(screen.queryByTestId('collection-dock-copy')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  // Shared and public is simply public: the migration's own rule.
  it('offers everything a public list offers once the friend publishes it', () => {
    state.shared = [lent({ is_public: true })];
    show();
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    openMenu();
    expect(menuTitles()).toEqual(['Plan a trip', 'Save a copy', 'Activity', 'Grid', 'List', 'Report this list']);
  });

  it('is never the reader’s own list, even where both catalogs hold it', () => {
    state.mine = [collection()];
    state.shared = [lent()];
    show();
    // `mine` answers first: the owner's sheet, not the friend's byline.
    expect(screen.getByTestId('collection-handle').textContent).toBe('andy');
    expect(screen.queryByTestId('collection-shared')).toBeNull();
    openMenu();
    expect(menuRow('Edit collection')).toBeTruthy();
  });
});

// A visitor reads the description in the same card, with no pencil,
// led by the curator rather than the note glyph; with no description the
// card still carries the curator and the count (owner, 16 Oct 2026).
describe('the description, for a visitor', () => {
  it('is the same card, without the pencil', () => {
    state.mine = [];
    state.cols = [theirs()];
    show();
    expect(screen.getByTestId('collection-desc').textContent).toContain('Where we eat.');
    // The face says whose words, so the note glyph gives way to it.
    expect(screen.getByTestId('collection-desc').querySelector('[data-icon="document-text-outline"]')).toBeNull();
    expect(screen.getByTestId('collection-desc').textContent).toMatch(/^hanoicrewWhere we eat\./);
    expect(screen.queryByRole('button', { name: 'Edit description' })).toBeNull();
  });

  it('is the curator and the count when there is none, and never an invitation', () => {
    state.mine = [];
    state.cols = [theirs({ desc_en: null })];
    show();
    expect(screen.getByTestId('collection-desc').textContent).toMatch(/^hanoicrew/);
    expect(screen.queryByTestId('collection-desc-empty')).toBeNull();
    expect(screen.queryByText('Write a few lines about this collection')).toBeNull();
  });
});

// The list's chips, inside the description card (owner, 15 Oct 2026):
// every kind its places carry, most places first, less what the owner
// hid, in the pill a place's card wears — and the list's filter: any
// number chosen, a place kept if it carries any of them, nothing chosen
// the whole list, no "All" chip and no second row of chips.
describe('the chips', () => {
  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
  };
  const cats = (...categories: string[]) => ({ categories } as Partial<Place>);
  // Eats on three, Cafés and Culture on one each, Nightlife on one.
  const eatery = () => {
    state.places = [
      place('pho', 'Pho 10', cats('eats')),
      place('cafe', 'Cafe Giang', cats('cafes', 'eats', 'nightlife')),
      place('museum', 'Fine Arts Museum', cats('heritage')),
      place('bun', 'Bun Cha', cats('eats')),
    ];
  };
  const four = ['pho', 'cafe', 'museum', 'bun'].map((sl) => place(sl, sl));
  const cards = () => screen.getAllByText(/^card:/).map((e) => e.textContent);
  const chip = (k: string) => screen.getByTestId(`collection-kinds-${k}`);
  const on = (k: string) => chip(k).getAttribute('aria-selected') === 'true';
  // A theme colour as the browser reports it: rgba() kept, hex converted.
  const rgba = (c: string) => (c.startsWith('#') ? rgb(c) : c.replace(/,(?=\S)/g, ', '));
  // The pill inside the button: `PressableScale`'s animated view, then it.
  const pillOf = (k: string) => chip(k).firstElementChild!.firstElementChild as HTMLElement;

  it('shows every kind the places carry, most places first, under the words, in the card’s pill', () => {
    eatery();
    state.mine = [collection({}, four)];
    show();
    const card = screen.getByTestId('collection-desc');
    const row = screen.getByTestId('collection-kinds');
    expect(card.contains(row)).toBe(true);
    // Eats leads on three of four; the ones-each follow in the filter
    // row's order. No threshold and no count beside the words.
    expect(row.textContent).toBe('EatsCafésCultureNightlife');
    // The pill a place's card wears: a dot in the category's colour, no glyph.
    const dot = pillOf('eats').firstElementChild as HTMLElement;
    expect(getComputedStyle(dot).backgroundColor).toBe(rgb(CATEGORIES.eats.color));
    expect(row.querySelector('[data-icon]')).toBeNull();
    // One row of chips: none under the card.
    expect(screen.queryByTestId('collection-filter')).toBeNull();
    expect(screen.queryByText('All')).toBeNull();
  });

  // An owner could hide a kind from 15 Oct to 16 Nov 2026, and a row may
  // still say so (as it may still say one was "put on", retired earlier).
  // Neither is read: the row shows what the places carry.
  it('shows every kind the places carry, whatever an older build left on the row', () => {
    eatery();
    state.mine = [collection({ kinds_hidden: ['eats'], kinds_added: ['nature'] } as Partial<Collection>, four)];
    show();
    expect(screen.getByTestId('collection-kinds').textContent).toBe('EatsCafésCultureNightlife');
  });

  it('speaks the reader’s language', () => {
    eatery();
    state.lang = 'vi';
    state.mine = [collection({}, four)];
    show();
    expect(screen.getByTestId('collection-kinds').textContent).toBe('Ăn uốngCà phêVăn hóaVề đêm');
  });

  it('draws no row where the places carry nothing', () => {
    state.mine = [collection()];
    show();
    expect(screen.getByTestId('collection-desc')).toBeTruthy();
    expect(screen.queryByTestId('collection-kinds')).toBeNull();
  });

  // "Map" at the end of the kinds' row (owner, 8 Dec 2026), where the
  // count stood: fixed to the right, the kinds wrapping in the column to
  // its left.
  describe('the way to the list’s map', () => {
    const AT = [{ lat: 21.0292532, lng: 105.8502676 }, { lat: 21.0229327, lng: 105.855407 }];
    const pinned = () => ['pho', 'cafe', 'museum', 'bun'].map((sl, i) => place(sl, sl, (AT[i] ?? {}) as Partial<Place>));
    // The catalog's own rows are what the page draws: two of the four stand somewhere.
    const stand = () => { state.places = (state.places as Place[]).map((p, i) => ({ ...p, ...(AT[i] ?? {}) }) as Place); };
    const door = () => screen.queryByTestId('collection-map-door');
    afterEach(() => { mapState.canDrawMap = true; });

    // At the start of the card's last row, bare (owner, 10 Dec 2026);
    // Explore's pill at the end of the kinds' row for two days before.
    it('is a glyph and its word at the start of the card’s last row, and opens the map of this list', () => {
      eatery(); stand();
      state.mine = [collection({ is_public: true }, pinned())];
      const { raw } = show();
      const map = door()!;
      expect(map.getAttribute('role')).toBe('button');
      expect(map.getAttribute('aria-label')).toBe('Map');
      expect(map.textContent).toBe('Map');
      const glyph = map.querySelector('[data-icon="map-outline"]')!;
      expect([glyph.getAttribute('data-size'), glyph.getAttribute('data-color')]).toEqual(['18', String(colors.textSecondary)]);
      // First in the row, and everything else in a group pushed to its end.
      const row = screen.getByTestId('collection-activity').firstElementChild as HTMLElement;
      expect(row.firstElementChild!.contains(map)).toBe(true);
      const end = screen.getByTestId('collection-activity-end');
      expect(row.lastElementChild).toBe(end);
      expect(row.children).toHaveLength(2);
      expect(viewStyleOf(end)).toMatchObject({ flexDirection: 'row', marginLeft: 'auto', gap: 20 });
      expect(end.contains(screen.getByRole('button', { name: 'Like' }))).toBe(true);
      expect(end.contains(map)).toBe(false);
      // No pill under it: the row's height, no ground, no edge; 44 to the thumb.
      const drawn = propsWhere((p) => p.testID === 'collection-map-door');
      expect(drawn.contentStyle).toEqual({ flexDirection: 'row', alignItems: 'center', gap: 5, height: CHIP_H });
      expect(drawn.hitSlop).toEqual(CHIP_SLOP);
      // One style with the acts beside it (owner, 11 Dec 2026): their grey and their tallies' face, regular, not semibold.
      const word = textStyleOf(within(map).getByText('Map'));
      expect(word).toMatchObject({ color: colors.textSecondary, ...type.meta });
      // The kinds have their row to themselves.
      expect(screen.getByTestId('collection-kinds').parentElement!.contains(map)).toBe(false);
      fireEvent.click(map);
      expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('CollectionMap', { slug: 'old-quarter' });
    });

    it('is there for a visitor too, and says its word in the reader’s language', () => {
      eatery(); stand();
      state.mine = [];
      state.cols = [theirs({}, pinned())];
      state.lang = 'vi';
      show();
      expect(door()!.textContent).toBe('Bản đồ');
    });

    it('stands alone where the places carry no kind', () => {
      const plain = place('plain', 'Plain', AT[0] as Partial<Place>);
      state.places = [plain];
      state.mine = [collection({}, [plain])];
      show();
      expect(screen.queryByTestId('collection-kinds')).toBeNull();
      expect(door()).toBeTruthy();
    });

    it('is not offered with no place to put on a map', () => {
      eatery();
      state.mine = [collection({}, four)];
      show();
      expect(door()).toBeNull();
      // The kinds are still a row.
      expect(screen.getByTestId('collection-kinds')).toBeTruthy();
    });

    it('is not offered where this binary draws no map', () => {
      mapState.canDrawMap = false;
      eatery(); stand();
      state.mine = [collection({}, pinned())];
      show();
      expect(door()).toBeNull();
    });
  });

  // The count is not on this page (owner, 8 Dec 2026). It stood at the
  // end of the kinds' row, then for an afternoon beside the globe; the
  // shelf's card that leads here already says it.
  it('does not count the places anywhere on the page', () => {
    eatery();
    state.mine = [collection({}, four)];
    show();
    expect(screen.queryByTestId('collection-count')).toBeNull();
    expect(screen.queryByTestId('collection-count-rule')).toBeNull();
    expect(screen.queryByLabelText('4 places')).toBeNull();
    // "1 of 4" is still said while a chip narrows the list.
    fireEvent.click(chip('heritage'));
    expect(screen.getByTestId('collection-filter-count').textContent).toBe('1 of 4 places');
  });

  it('narrows to one chosen kind, says how many, and clears in one tap', () => {
    eatery();
    state.mine = [collection({}, four)];
    const { raw } = show();
    expect(chip('eats').getAttribute('role')).toBe('button');
    expect(['eats', 'cafes', 'heritage', 'nightlife'].some(on)).toBe(false);
    expect(cards()).toHaveLength(4);
    fireEvent.click(chip('nightlife'));
    expect(on('nightlife')).toBe(true);
    expect(cards()).toEqual(['card:Cafe Giang']);
    expect(screen.getByTestId('collection-filter-count').textContent).toBe('1 of 4 places');
    // A place opened now is opened with the list as narrowed: the one.
    fireEvent.click(screen.getByText('card:Cafe Giang'));
    const opened = raw.navigate.mock.calls.at(-1)![1] as { trail: { places: { slug: string }[] } };
    expect(opened.trail.places.map((x) => x.slug)).toEqual(['cafe']);
    // No pill (owner, 12 Nov 2026): the dot and the word, and the chosen
    // one says so as Explore's filter row does — the accent rule under the
    // word, drawn clear on the rest so nothing moves — on no fill at all.
    const lit = getComputedStyle(pillOf('nightlife'));
    const unlit = getComputedStyle(pillOf('eats'));
    expect(lit.borderBottomColor).toBe(rgba(String(colors.accent)));
    expect(unlit.borderBottomColor).toBe('rgba(0, 0, 0, 0)');
    expect(lit.borderBottomWidth).toBe('2px');
    expect(unlit.borderBottomWidth).toBe('2px');
    for (const st of [lit, unlit]) expect(st.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    // One kind at a time (owner, 24 Oct 2026): a second chip moves to its
    // kind rather than widening.
    fireEvent.click(chip('heritage'));
    expect(on('heritage')).toBe(true);
    expect(on('nightlife')).toBe(false);
    expect(cards()).toEqual(['card:Fine Arts Museum']);
    expect(screen.getByTestId('collection-filter-count').textContent).toBe('1 of 4 places');
    // Tapped again, a chip lets go of its kind: the whole list.
    fireEvent.click(chip('heritage'));
    expect(cards()).toHaveLength(4);
    expect(screen.queryByTestId('collection-filter-count')).toBeNull();
    fireEvent.click(chip('nightlife'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(['eats', 'cafes', 'heritage', 'nightlife'].some(on)).toBe(false);
    expect(cards()).toHaveLength(4);
    expect(screen.queryByTestId('collection-filter-count')).toBeNull();
  });

  it('counts in the reader’s language', () => {
    eatery();
    state.lang = 'vi';
    state.mine = [collection({}, four)];
    show();
    fireEvent.click(chip('eats'));
    expect(screen.getByTestId('collection-filter-count').textContent).toBe('3 trên 4 địa điểm');
    expect(screen.getByRole('button', { name: 'Bỏ lọc' })).toBeTruthy();
  });

  // A filter of one kind narrows nothing, so its pill is a label.
  it('makes no button of the one chip on a list of one kind', () => {
    state.places = [place('pho', 'Pho 10', cats('eats')), place('bun', 'Bun Cha', cats('eats'))];
    state.mine = [collection({}, [place('pho', 'p'), place('bun', 'b')])];
    show();
    const row = screen.getByTestId('collection-kinds');
    expect(row.textContent).toBe('Eats');
    expect(row.querySelector('[role="button"]')).toBeNull();
  });

  // Narrowed, a card names the chosen kind it answers to — the first in
  // the card's order — as a card under a chip does on Explore.
  it('has each card name the chosen kind it answers to', () => {
    eatery();
    state.mine = [collection({}, four)];
    show();
    expect(cardProps.get('cafe')!.chip ?? null).toBeNull();
    fireEvent.click(chip('nightlife'));
    expect(cardProps.get('cafe')!.chip).toBe('nightlife');
    // Eats leads the card, so it answers before Nightlife.
    fireEvent.click(chip('eats'));
    expect(cardProps.get('cafe')!.chip).toBe('eats');
  });

  // No order to change among places the reader cannot all see.
  it('stops the owner reordering while narrowed', () => {
    eatery();
    state.mine = [collection({}, four)];
    show();
    expect(cardProps.get('pho')!.onLongPress).toBeTruthy();
    fireEvent.click(chip('eats'));
    expect(cardProps.get('pho')!.onLongPress).toBeUndefined();
    fireEvent.click(chip('eats'));
    expect(cardProps.get('pho')!.onLongPress).toBeTruthy();
  });

  it('plans from the whole list while narrowed', () => {
    eatery();
    state.mine = [collection({}, four)];
    show();
    fireEvent.click(chip('eats'));
    openMenu();
    expect(screen.getByTestId('collection-menu-plan')).toBeTruthy();
  });

  // A chosen kind the list no longer carries is let go, not kept as a
  // filter nothing can match.
  it('lets go of a chosen kind the places stop carrying', () => {
    eatery();
    state.mine = [collection({}, four)];
    show();
    fireEvent.click(chip('nightlife'));
    state.places = [
      place('pho', 'Pho 10', cats('eats')),
      place('cafe', 'Cafe Giang', cats('cafes', 'eats')),
      place('museum', 'Fine Arts Museum', cats('heritage')),
      place('bun', 'Bun Cha', cats('eats')),
    ];
    fireEvent.click(chip('heritage'));
    expect(screen.queryByTestId('collection-kinds-nightlife')).toBeNull();
    expect(cards()).toEqual(['card:Fine Arts Museum']);
    // With the one kind left let go, nothing is chosen: the whole list.
    fireEvent.click(chip('heritage'));
    expect(cards()).toHaveLength(4);
    expect(screen.queryByTestId('collection-filter-count')).toBeNull();
  });

  // The owner with no words yet: the line opens the form; the chips under
  // the line filter, not open it.
  it('rides under the owner’s invitation, which no longer takes the chips’ taps', () => {
    eatery();
    const { raw } = (() => { state.mine = [collection({ desc_en: null }, four)]; return show(); })();
    const invite = screen.getByTestId('collection-desc-empty');
    expect(invite.contains(screen.getByTestId('collection-kinds'))).toBe(true);
    expect(screen.queryByTestId('collection-desc')).toBeNull();
    fireEvent.click(chip('eats'));
    expect(raw.navigate).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Write a few lines about this collection' }));
    expect(raw.navigate).toHaveBeenCalledTimes(1);
  });

  // A visitor's list with chips and no words still gets the card, but no
  // note glyph — there is no note.
  it('gives a visitor the card for chips alone, without the note glyph', () => {
    eatery();
    state.mine = [];
    state.cols = [theirs({ desc_en: null }, four)];
    show();
    const card = screen.getByTestId('collection-desc');
    expect(card.textContent).toBe('hanoicrewEatsCafésCultureNightlife');
    expect(card.querySelector('[data-icon="document-text-outline"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit description' })).toBeNull();
  });

  // A copy took the original's hidden kinds with it until 16 Nov 2026;
  // its kinds are its places' now, like every list's.
  it('hands a copy nothing about kinds, on a list that still holds one hidden', async () => {
    eatery();
    state.mine = [];
    state.cols = [theirs({ kinds_hidden: ['eats'] } as Partial<Collection>, four)];
    const { raw } = show();
    openMenu();
    pick('Save a copy');
    endModalFade();
    await waitFor(() => expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      copyFrom: {
        sourceId: expect.any(String), cityId: expect.any(String), title: expect.any(String),
        desc: expect.any(String), placeSlugs: expect.any(Array),
      },
    }));
  });
});

// The card's head and foot (owner, 16 Oct 2026): the curator leads a
// visitor's card, the activity row with the heart ends every card, and the
// handle opens a sheet to report the list or block the person behind it.
describe('the introduction card', () => {
  beforeEach(() => {
    state.mine = [];
    state.cols = [theirs()];
  });
  const sheetRow = (name: string | RegExp) => screen.queryByRole('button', { name });

  // The heart and its fellows stand at the activity row's end, the
  // heart last of them, at the card's edge (owner, 10 Dec 2026). They
  // led the row from 12 Nov, as a like leads on Instagram or Threads.
  it('keeps the heart in the activity row, last of the group at its end, on a visitor\u2019s', () => {
    show();
    const foot = screen.getByTestId('collection-activity-end');
    // The copy before it (`CopyDoor`, 20 Nov 2026).
    expect([...foot.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon')))
      .toEqual(['copy-outline', 'heart-outline']);
    expect(foot.parentElement).toBe(screen.getByTestId('collection-activity').firstElementChild);
    // In that order on screen too, and pushed to the row's end.
    expect(getComputedStyle(foot).flexDirection).toBe('row');
    expect(viewStyleOf(foot).marginLeft).toBe('auto');
    // The spacing measured in ink (owner, 12 Nov 2026): 6.5 from each
    // glyph to its count, 24 between the pairs. Those are made of these
    // gaps and the glyphs' own bearings; see `activityRow`.
    const gapOf = (el: Element | null | undefined) => viewStyleOf(el as Element)?.gap;
    // The glyph stands in the view that swells when it is liked (`LikeHeart`);
    // the row is the one around that.
    const heart = screen.getByRole('button', { name: 'Like' }).querySelector('[data-icon]')?.parentElement?.parentElement;
    expect([gapOf(foot), gapOf(heart)]).toEqual([20, 5]);
  });

  // The words run across the card (owner, 13 Nov 2026): out of the
  // face's row, where the pencil's column held them 48pt short of the
  // right edge against 16 on the left.
  it('runs the words across the card, under the face and the corner\u2019s action', () => {
    show();
    const words = screen.getByTestId('collection-desc-text');
    const corner = screen.getByTestId('collection-more');
    let topRow: HTMLElement | null = corner;
    while (topRow && viewStyleOf(topRow).flexDirection !== 'row') topRow = topRow.parentElement;
    expect(topRow).toBeTruthy();
    // The face's row holds the handle and the ⋯, and not the words.
    expect(topRow!.contains(screen.getByTestId('collection-curator'))).toBe(true);
    expect(topRow!.contains(words)).toBe(false);
    // The words are the card's own child, as the kinds' row is.
    expect(words.parentElement).toBe(topRow!.parentElement);
  });

  // A list lent to you whose owner has no handle to show: the face's row
  // used to be skipped, holding nothing; it holds the ⋯ now, so it is
  // drawn on every card there is, and the words come under it.
  // Since 13 Nov 2026 it holds the line that would be under the handle,
  // too: "Shared with you" stands alone.
  it('draws the face row for the ⋯ and the line alone where there is no face', () => {
    state.cols = [theirs({ is_public: false, curator_handle: null })];
    show();
    const words = screen.getByTestId('collection-desc-text');
    expect(screen.queryByTestId('collection-curator')).toBeNull();
    const row = words.parentElement!.firstElementChild as HTMLElement;
    expect(row).not.toBe(words);
    expect(row.contains(screen.getByTestId('collection-more'))).toBe(true);
    expect(row.contains(screen.getByTestId('collection-meta'))).toBe(true);
    expect(screen.getByTestId('collection-meta').textContent).toBe('Shared with you');
    expect(row.nextElementSibling).toBe(words);
  });

  // One rhythm of about 20, measured in ink: 20 above the face, 20.5 from
  // the hairline to the heart, 20 from the heart to the card's bottom, and
  // the card's 14 between blocks. The activity row is `CHIP_H` with the
  // heart centred, 7 lower than in the 18pt foot it was, so the hairline's
  // padding and the card's bottom are 16 − 7. See `descCard`.
  it('keeps the card\u2019s rhythm', () => {
    show();
    const activity = screen.getByTestId('collection-activity');
    const card = activity.parentElement!;
    expect(card.lastElementChild).toBe(activity);
    expect(viewStyleOf(card).paddingTop).toBe(20);
    expect(viewStyleOf(card).gap).toBe(14);
    expect(viewStyleOf(card).paddingBottom).toBe(9);
    expect(viewStyleOf(activity).paddingTop).toBe(9);
    expect(viewStyleOf(activity).borderTopWidth).toBe(StyleSheet.hairlineWidth);
    expect(viewStyleOf(activity.firstElementChild as HTMLElement).height).toBe(CHIP_H);
  });

  // Reserved for the list's activity (owner, 13 Nov 2026): drawn on every
  // card, the same height with or without the heart in it.
  // A list of your own shared with nobody has its heart since 10 Dec
  // 2026; a list from the launch cache with no id has none.
  it('draws the activity row at one height, with the heart in it or not', () => {
    state.cols = [];
    state.mine = [theirs({ is_public: false, owner_id: 'me' })];
    show();
    const activity = screen.getByTestId('collection-activity');
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    expect(viewStyleOf(activity.firstElementChild as HTMLElement).height).toBe(CHIP_H);
    cleanup();
    state.mine = [];
    state.cols = [theirs({ id: undefined } as Partial<Collection>)];
    show();
    expect(screen.queryByRole('button', { name: /^(Like|Unlike)$/ })).toBeNull();
    expect(viewStyleOf(screen.getByTestId('collection-activity').firstElementChild as HTMLElement).height).toBe(CHIP_H);
  });

  it('leaves a visitor\u2019s header with the title alone', () => {
    show();
    expect(screen.queryByText(/·/)).toBeNull();
    expect(screen.getAllByText('hanoicrew')).toHaveLength(1);
  });

  // ── the head is the way to the author's page (owner, 16 Nov 2026) ──
  // Until that day a press here opened a sheet with "Report this list"
  // and "Block". The report is a row in the ⋯ (tested there); the block
  // is on the author's own page (`PersonMenu`).
  it('opens the author’s page from the head, where a person stands behind the handle', () => {
    spies.profileLookup.mockImplementation(() => ({ data: { id: 'curator', full_name: 'Thai Ba Son', avatar_url: '' }, loading: false }));
    const { raw } = show();
    const head = screen.getByTestId('collection-curator');
    expect(head.getAttribute('role')).toBe('button');
    fireEvent.click(head);
    // By the handle, its `@` off, as the page is addressed.
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Person', { handle: 'hanoicrew' });
    // And no sheet about them here any more.
    expect(sheetRow(/Block/)).toBeNull();
    expect(sheetRow(/Report this list/)).toBeNull();
    expect(spies.blockUser).not.toHaveBeenCalled();
  });

  it('knows a person by a face the shelf holds, before any lookup answers', () => {
    state.cachedAvatar = 'https://img/face.jpg';
    const { raw } = show();
    fireEvent.click(screen.getByTestId('collection-curator'));
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Person', { handle: 'hanoicrew' });
  });

  // Nobody behind the handle: no page, so no press — a press that opens
  // "Nobody here" is a dead control. It could be reported from here
  // before; it still can, from the ⋯.
  it('is not a button for an editorial handle with nobody behind it', () => {
    const { raw } = show();
    const head = screen.getByTestId('collection-curator');
    expect(head.getAttribute('role')).not.toBe('button');
    fireEvent.click(head);
    expect(raw.navigate).not.toHaveBeenCalled();
    openMenu();
    expect(sheetRow(/Report this list/)).toBeTruthy();
  });

  // A guest can read a profile — profiles are public — so a guest's
  // press opens the page too.
  it('opens the author’s page for a guest as well', () => {
    state.uid = null;
    spies.canReport.mockImplementation(() => false);
    spies.profileLookup.mockImplementation(() => ({ data: { id: 'curator', full_name: '', avatar_url: '' }, loading: false }));
    const { raw } = show();
    fireEvent.click(screen.getByTestId('collection-curator'));
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Person', { handle: 'hanoicrew' });
  });

  // Your own page, from your own list (owner, 16 Nov 2026). The head was
  // no press on your own list for a morning after it became the way to a
  // person's page: the owner, signed in as the author, pressed their own
  // face and nothing happened.
  it('opens your own page from your own face, and from your own handle', () => {
    state.cols = [];
    state.profile = { handle: 'andy', avatar_url: 'https://img/me.jpg' };
    state.mine = [collection({ curator_handle: '@old-handle' })];
    const { raw } = show();
    const face = screen.getByTestId('collection-own-face');
    expect(face.querySelector('img[src="https://img/me.jpg"]')).toBeTruthy();
    expect(face.getAttribute('aria-label')).toBe('Your page');
    fireEvent.click(face);
    // By the handle the profile holds, not the stale stamp on the row.
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Person', { handle: 'andy' });
    raw.navigate.mockClear();
    fireEvent.click(screen.getByTestId('collection-handle'));
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Person', { handle: 'andy' });
  });

  // The line under your handle holds a control — who sees the list — so
  // the head is not one press around it, as a visitor's is: the control
  // is a button of its own, outside the face's press.
  it('leaves the visibility control its own press, outside the face’s', () => {
    state.cols = [];
    state.profile = { handle: 'andy', avatar_url: 'https://img/me.jpg' };
    state.mine = [collection({ is_public: false })];
    const { raw } = show();
    const control = screen.getByTestId('collection-visibility');
    expect(screen.getByTestId('collection-own-face').contains(control)).toBe(false);
    fireEvent.click(control);
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  // Somebody else's face is not your page's door, and neither is their handle.
  it('has no door to your own page on somebody else’s list', () => {
    state.mine = [];
    state.cols = [theirs()];
    state.profile = { handle: 'andy', avatar_url: 'https://img/me.jpg' };
    const { raw } = show();
    expect(screen.queryByTestId('collection-own-face')).toBeNull();
    fireEvent.click(screen.getByTestId('collection-handle'));
    // An editorial handle, nobody behind it: the press goes nowhere at all.
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  it('leads your own list with your own face and handle, from your profile, as no button', () => {
    state.cols = [];
    state.profile = { handle: 'andy', avatar_url: 'https://img/me.jpg' };
    state.mine = [collection({ curator_handle: '@old-handle' })];
    show();
    const row = screen.getByTestId('collection-curator');
    expect(row.textContent).toBe('andy');
    expect(row.getAttribute('role')).not.toBe('button');
    expect(row.querySelector('img[src="https://img/me.jpg"]')).toBeTruthy();
    const card = screen.getByTestId('collection-desc');
    expect(card.querySelector('[data-icon="document-text-outline"]')).toBeNull();
    expect(screen.getByTestId('collection-activity')).toBeTruthy();
    // Still nobody looked up, and still no credit in the header.
    expect(spies.profileLookup).toHaveBeenCalledWith(null);
    expect(screen.getAllByText('andy')).toHaveLength(1);
  });

  it('draws a face slot for your own list with no photo, and the note glyph only with no handle', () => {
    state.cols = [];
    state.mine = [collection()];
    show();
    expect(screen.getByTestId('collection-curator').querySelector('[data-icon="person-outline"]')).toBeTruthy();
    cleanup();
    state.profile = { handle: '', avatar_url: '' };
    show();
    expect(screen.queryByTestId('collection-curator')).toBeNull();
    expect(screen.getByTestId('collection-desc').querySelector('[data-icon="document-text-outline"]')).toBeTruthy();
    // And who can see it, still: the line stands beside the glyph.
    expect(screen.getByTestId('collection-meta').contains(screen.getByTestId('collection-visibility'))).toBe(true);
  });
});

// ── the head, as a post's (owner, 13 Nov 2026) ──
//
// A 40pt face, and two lines beside it: the handle, and under it how old
// the list is and — on your own — who can see it, the control that was at
// the foot. Somebody else's public list says its age alone; a friend's
// lent to you says its age and "Shared with you"; an editorial list, with
// no owner and so no true age, says nothing, and the line is not drawn.
// The likes a list kept (owner, 13 Nov 2026). A list that gathered
// likes while public and went to Friends or Private keeps them; the server
// counts them for its owner and the friends it is shared with, and the
// card shows that count as a figure in the heart's place — the same
// outline, the same grey, no button, since a like there would be refused.
// A list keeps the likes it gathered while public, and they are its
// heart's own count whatever it is now. Until 10 Dec 2026 a private
// list showed them as a grey figure that could not be pressed, and a
// private list with none had no heart at all; its owner may like it now
// (`20261210110000_owner_likes_own_list`), so every list has the heart.
describe('the likes a list kept', () => {
  const kept = () => screen.queryByTestId('collection-likes-kept');

  it('gives the owner of a Private list its heart, on the likes it kept', () => {
    state.mine = [collection({ is_public: false })];
    state.likes = { 'old-quarter': 12 };
    show();
    expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Private');
    expect(kept()).toBeNull();
    const h = button('Like');
    expect(h.textContent).toBe('12');
    // The live heart's ink, not the figure's quieter grey.
    expect(h.querySelector('[data-icon]')!.getAttribute('data-color')).toBe(String(colors.textSecondary));
    // The last mark of the row, as on a public list.
    expect(screen.getByTestId('collection-activity-end').lastElementChild!.contains(h)).toBe(true);
    fireEvent.click(h);
    expect(spies.toggleLike).toHaveBeenCalledExactlyOnceWith({ id: 'c1', slug: 'old-quarter' });
    // And the way to who they were, in the ⋯.
    openMenu();
    expect(menuTitles()).toContain('Activity');
  });

  it('gives a Private list with no likes its heart too, filled once its owner has liked it', () => {
    state.mine = [collection({ is_public: false })];
    state.likes = {};
    show();
    const h = button('Like');
    expect(h.querySelector('[data-icon]')!.getAttribute('data-icon')).toBe('heart-outline');
    cleanup();
    state.myLikes = ['c1'];
    state.likes = { 'old-quarter': 1 };
    show();
    const mine = button('Unlike');
    expect(mine.querySelector('[data-icon]')!.getAttribute('data-icon')).toBe('heart');
    expect(mine.textContent).toBe('1');
  });

  // Since 17 Nov 2026 a list shared with friends is liked by them and by
  // its owner.
  it('gives the owner of a Friends list its heart, on the likes it kept', () => {
    state.mine = [collection({ is_public: false })];
    state.shares = [{ collection_id: 'c1', user_id: 'lan', created_at: '2026-11-13T10:00:00Z' }];
    state.likes = { 'old-quarter': 12 };
    show();
    expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Friends');
    const h = button('Like');
    expect(h.textContent).toBe('12');
    fireEvent.click(h);
    expect(spies.toggleLike).toHaveBeenCalledExactlyOnceWith({ id: 'c1', slug: 'old-quarter' });
  });

  it('gives a friend the heart of the list lent to them, filled when they have liked it', () => {
    state.mine = [];
    state.shared = [collection({ owner_id: 'lan-id', is_public: false, curator_handle: 'lan' })];
    state.myLikes = ['c1'];
    state.likes = { 'old-quarter': 12 };
    show();
    expect(screen.getByTestId('collection-meta').textContent).toBe('Shared with you');
    const h = button('Unlike');
    expect(h.querySelector('[data-icon]')!.getAttribute('data-icon')).toBe('heart');
    fireEvent.click(h);
    expect(spies.toggleLike).toHaveBeenCalledExactlyOnceWith({ id: 'c1', slug: 'old-quarter' });
    expect(screen.getByTestId('collection-activity').textContent).toBe('12');
  });

  it('leaves a public list its heart, and a list with no id none', () => {
    state.mine = [collection({ is_public: true })];
    state.likes = { 'old-quarter': 12 };
    show();
    const heart = button('Like');
    expect(within(heart).getByText('12')).toBeTruthy();
    fireEvent.click(heart);
    expect(spies.toggleLike).toHaveBeenCalledExactlyOnceWith({ id: 'c1', slug: 'old-quarter' });
    cleanup();
    state.mine = [];
    state.cols = [theirs()];
    show();
    expect(within(button('Like')).getByText('12')).toBeTruthy();
    // A public list from the launch cache with no id has no heart, as before.
    cleanup();
    state.cols = [theirs({ id: undefined } as Partial<Collection>)];
    show();
    expect(kept()).toBeNull();
    expect(screen.getByTestId('collection-activity').textContent).toBe('');
  });
});

// Who liked and copied the list, on a page of its own. A link at the
// activity row's right end from 13 Nov 2026; a row of the ⋯'s sheet
// since 10 Dec (owner), for whoever is signed in and can open the list.
describe('the way to the list’s activity', () => {
  const link = () => screen.queryByTestId('collection-activity-link');
  const row = () => document.querySelector<HTMLElement>('[aria-modal] [data-testid="collection-menu-activity"]');

  it('is a row of the ⋯ on your own list, public or private, and no longer on the card', () => {
    state.mine = [collection({ is_public: true })];
    show();
    expect(link()).toBeNull();
    expect(screen.queryByText('Activity')).toBeNull();
    openMenu();
    expect(row()).toBeTruthy();
    cleanup();
    state.mine = [collection({ is_public: false })];
    show();
    openMenu();
    expect(row()).toBeTruthy();
  });

  it('says Activity, and in Vietnamese', () => {
    state.mine = [collection()];
    show();
    openMenu();
    expect(row()!.getAttribute('aria-label')).toBe('Activity');
    expect(row()!.querySelector('[data-icon]')!.getAttribute('data-icon')).toBe('pulse-outline');
    cleanup();
    state.lang = 'vi';
    show();
    fireEvent.click(screen.getByTestId('collection-more'));
    expect(row()!.getAttribute('aria-label')).toBe('Hoạt động');
  });

  it('opens the list’s activity, by its slug', () => {
    state.mine = [collection()];
    const { raw } = show();
    openMenu();
    pick('Activity');
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('CollectionActivity', { slug: 'old-quarter' });
  });

  it('fills the heart in the like’s own red once you have liked the list', () => {
    state.mine = [collection({ is_public: true })];
    state.myLikes = ['c1'];
    show();
    const g = button('Unlike').querySelector('[data-icon]')!;
    expect([g.getAttribute('data-icon'), g.getAttribute('data-size'), g.getAttribute('data-color')]).toEqual(['heart', '18', String(colors.like)]);
  });

  it('leaves the heart its own press, in a row that is not a button', () => {
    state.mine = [collection({ is_public: true })];
    const { raw } = show();
    fireEvent.click(button('Like'));
    expect(spies.toggleLike).toHaveBeenCalledExactlyOnceWith({ id: 'c1', slug: 'old-quarter' });
    expect(raw.navigate).not.toHaveBeenCalled();
    expect(screen.getByTestId('collection-activity').getAttribute('role')).toBeNull();
    expect((screen.getByTestId('collection-activity').firstElementChild as HTMLElement).getAttribute('role')).toBeNull();
    expect(viewStyleOf(screen.getByTestId('collection-activity').firstElementChild as HTMLElement).height).toBe(CHIP_H);
  });

  // A reader's too (owner, 15 Nov 2026): whoever is signed in and can
  // open the list opens its activity.
  it('is in the ⋯ on somebody else’s list, and opens that list’s activity', () => {
    state.mine = [];
    state.cols = [theirs()];
    const { raw } = show();
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    openMenu();
    pick('Activity');
    expect(raw.navigate).toHaveBeenCalledWith('CollectionActivity', { slug: 'old-quarter' });
  });

  it('is in the ⋯ on a friend’s list lent to you, and not for a guest', () => {
    state.mine = [];
    state.shared = [collection({ owner_id: 'lan', is_public: false })];
    show();
    expect(screen.getByText('Old Quarter eats')).toBeTruthy();
    openMenu();
    expect(row()).toBeTruthy();
    cleanup();
    // Signed out: the page behind it is people with a friend button, and
    // answers signed-in callers only.
    state.uid = null;
    state.shared = [];
    state.cols = [collection({ is_public: true })];
    show();
    expect(screen.getByRole('button', { name: 'Like' })).toBeTruthy();
    openMenu();
    expect(row()).toBeNull();
    expect(menuTitles()).not.toContain('Activity');
  });

  // What the link opens is asked for when the page opens, not when the
  // link is pressed (owner, 13 Nov 2026), so the activity page draws it
  // at once. The page hands over who is reading and the list it shows;
  // that only an owner's ask is made is the hook's rule, and its test's
  // (`usePrefetchOwnListActivity`, 15 Nov 2026).
  it('hands the reader and the list to the ask made ahead', () => {
    state.mine = [collection({ is_public: true })];
    show();
    expect(spies.prefetchActivity).toHaveBeenLastCalledWith('me', expect.objectContaining({ id: 'c1', owner_id: 'me' }));
    cleanup();
    spies.prefetchActivity.mockClear();
    state.mine = [];
    state.cols = [theirs()];
    show();
    const [reader, list] = spies.prefetchActivity.mock.lastCall!;
    expect(reader).toBe('me');
    expect(list).toEqual(expect.objectContaining({ slug: theirs().slug }));
  });
});

describe('the head of the card', () => {
  // Noon on the phone's own calendar, so the ages hold in either zone the
  // suite runs in.
  const NOW = new Date(2026, 10, 13, 12);
  const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });
  afterEach(() => { vi.useRealTimers(); });
  const meta = () => screen.getByTestId('collection-meta');

  it('draws the face 40pt, the size Facebook and X give a post’s', () => {
    show();
    expect(propsWhere((p) => 'url' in p && 'size' in p).size).toBe(40);
    // The blank face, a disc of that size with the person in it.
    const disc = screen.getByTestId('collection-curator').querySelector('[data-icon="person-outline"]')!.parentElement!;
    expect([viewStyleOf(disc).width, viewStyleOf(disc).height]).toEqual([40, 40]);
  });

  it('stands the two lines the face’s height, beside it', () => {
    state.mine = [collection({ created_at: ago(2 * HOUR) })];
    show();
    const handle = screen.getByTestId('collection-handle');
    const lines = handle.parentElement!;
    expect([...lines.children]).toEqual([handle, meta()]);
    expect(textStyleOf(handle)?.lineHeight).toBe(20);
    expect(viewStyleOf(meta()).height).toBe(20);
    expect(viewStyleOf(meta()).flexDirection).toBe('row');
  });

  // Flush, the line under the handle sat against it on the phone (owner,
  // 16 Nov 2026). 3 between them, given back above and below, so the two
  // lines with their air still take the face's 40 in the row and the
  // card under the head does not move.
  it('keeps 3 of air between the two lines, and the head the face’s height', () => {
    state.mine = [collection({ created_at: ago(2 * HOUR) })];
    show();
    const lines = viewStyleOf(screen.getByTestId('collection-handle').parentElement!);
    expect(lines.gap).toBe(3);
    expect(lines.marginVertical).toBe(-1.5);
    expect(20 + Number(lines.gap) + 20 + 2 * Number(lines.marginVertical)).toBe(40);
  });

  it('says your list’s age, then who can see it, on your own', () => {
    state.mine = [collection({ created_at: ago(2 * HOUR) })];
    show();
    expect(meta().textContent).toBe('2h·');
    expect(screen.getByTestId('collection-visibility').getAttribute('aria-label')).toBe('Private');
    const order = [...meta().children].map((c) => c.getAttribute('data-testid') ?? c.textContent);
    expect(order).toEqual(['2h', '·', 'collection-visibility']);
    expect(screen.getByTestId('collection-curator').contains(meta())).toBe(true);
  });

  it('gives the age the meta size and the visibility’s grey', () => {
    state.mine = [collection({ created_at: ago(2 * HOUR) })];
    show();
    const age = within(meta()).getByText('2h');
    const mark = screen.getByTestId('collection-visibility').querySelector('[data-icon]')!;
    expect(fontSizeOf(age)).toBe(15);
    expect(mark.getAttribute('data-color')).toBe(String(colors.textTertiary));
    const n = parseInt(String(colors.textTertiary).slice(1), 16);
    expect(getComputedStyle(age).color).toBe(`rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`);
  });

  // The control as it was at the foot, on the byline's scale: 20 drawn, the
  // line's height, and 12 above and below to make the 44 of the button
  // scale — `CHIP_H` would have made the two lines 52, past the face.
  it('keeps the visibility a 44pt target in a 20pt line, and it still opens the sheet', () => {
    state.mine = [collection({ created_at: ago(2 * HOUR) })];
    show();
    const control = screen.getByTestId('collection-visibility');
    expect(viewStyleOf(control.firstElementChild as HTMLElement).height).toBe(20);
    const slop = propsWhere((p) => p.testID === 'collection-visibility').hitSlop as { top: number; bottom: number };
    expect(slop).toEqual({ top: 12, bottom: 12 });
    expect(20 + slop.top + slop.bottom).toBe(CHIP_H + CHIP_SLOP.top + CHIP_SLOP.bottom);
    fireEvent.click(control);
    expect(screen.getByText('Who can see your list?')).toBeTruthy();
    expect(screen.getByTestId('sheet-action-private').getAttribute('aria-selected')).toBe('true');
  });

  // The globe for every reader (owner, 18 Nov 2026), as a public post
  // wears one: until then it was the owner's alone, and the reader it
  // tells most — a like here is in front of everybody — did not see it.
  // A mark and not a control: the owner's, in the same place, is the one
  // that opens the sheet.
  it('says the age and wears the globe on somebody else’s public list, as a mark and not a control', () => {
    state.mine = [];
    state.cols = [theirs({ created_at: ago(5 * MIN) })];
    show();
    expect(meta().textContent).toBe('5m·');
    expect(screen.queryByText('Public')).toBeNull();
    expect(screen.queryByTestId('collection-visibility')).toBeNull();
    const mark = screen.getByTestId('collection-public');
    expect(meta().lastElementChild).toBe(mark);
    expect(mark.getAttribute('aria-label')).toBe('Public');
    expect(mark.getAttribute('role')).toBeNull();
    const g = mark.querySelector('[data-icon]')!;
    expect([g.getAttribute('data-icon'), g.getAttribute('data-size'), g.getAttribute('data-color')])
      .toEqual(['globe-outline', '15', String(colors.textTertiary)]);
    expect(screen.queryByTestId('collection-shared')).toBeNull();
    // Pressing it is pressing the line it is on, not opening the sheet.
    expect(screen.queryByText('Who can see your list?')).toBeNull();
    // Both lines are the press, and VoiceOver hears both.
    spies.profileLookup.mockImplementation(() => ({ data: { id: 'curator', full_name: '', avatar_url: '' }, loading: false }));
    cleanup();
    show();
    const press = screen.getByTestId('collection-curator');
    expect(press.getAttribute('role')).toBe('button');
    expect(press.contains(meta())).toBe(true);
    expect(press.getAttribute('aria-label')).toBe('hanoicrew, 5m, Public');
  });

  it('says the age and "Shared with you", with two heads and no control, on a friend’s list', () => {
    state.mine = [];
    state.shared = [collection({ owner_id: 'lan-id', curator_handle: 'lan', created_at: new Date(2026, 10, 12, 9).toISOString() })];
    show();
    expect(meta().textContent).toBe('12 Nov·Shared with you');
    const mark = screen.getByTestId('collection-shared');
    expect([...mark.querySelectorAll('[data-icon]')].map((i) => i.getAttribute('data-icon'))).toEqual(['people-outline']);
    expect(mark.querySelector('[data-icon]')?.getAttribute('data-color')).toBe(String(colors.textTertiary));
    expect(mark.getAttribute('role')).not.toBe('button');
    expect(mark.closest('[role="button"]')).toBeNull();
    cleanup();
    // Where a person stands behind the handle the head is the press to
    // block them, and VoiceOver hears the whole of it.
    spies.profileLookup.mockImplementation(() => ({ data: { id: 'lan-id', full_name: 'Lan', avatar_url: '' }, loading: false }));
    show();
    expect(screen.getByTestId('collection-shared').closest('[role="button"]')).toBe(screen.getByTestId('collection-curator'));
    expect(screen.getByTestId('collection-curator').getAttribute('aria-label')).toBe('lan, 12 Nov, Shared with you');
  });

  it('says it in the reader’s language', () => {
    state.lang = 'vi';
    state.mine = [];
    state.shared = [collection({ owner_id: 'lan-id', curator_handle: 'lan', created_at: ago(5 * MIN) })];
    show();
    expect(meta().textContent).toBe('5p·Được chia sẻ với bạn');
  });

  // The editorial lists share one `created_at`, the instant the column was
  // added: no owner, no age, and with nothing else to say no line at all.
  it('draws no line on a list with no owner, whatever its stamp', () => {
    state.mine = [];
    state.cols = [theirs({ owner_id: null, created_at: ago(400 * 24 * HOUR) })];
    show();
    expect(screen.queryByTestId('collection-meta')).toBeNull();
    expect(screen.getByTestId('collection-curator').textContent).toBe('hanoicrew');
    // Nobody behind an editorial handle: words to read, not a press.
    expect(screen.getByTestId('collection-curator').getAttribute('role')).not.toBe('button');
  });

  it('keeps who can see it on a list of yours with no age', () => {
    state.mine = [collection({ created_at: null })];
    show();
    expect(meta().textContent).toBe('');
    expect([...meta().children]).toEqual([screen.getByTestId('collection-visibility')]);
    expect(within(meta()).queryByText('·')).toBeNull();
  });

  // The owner's table, as the line prints it.
  it('says New, then minutes, then hours, then the date, then the date with its year', () => {
    const line = (created_at: string, lang: 'en' | 'vi' | 'ja' = 'en') => {
      state.lang = lang;
      state.mine = [];
      state.cols = [theirs({ created_at })];
      show();
      // The age: the line's first words, before the dot and the globe.
      const out = meta().firstElementChild!.textContent;
      cleanup();
      return out;
    };
    expect(line(ago(59_000))).toBe('New');
    expect(line(ago(59_000), 'vi')).toBe('Mới tạo');
    expect(line(ago(59_000), 'ja')).toBe('作成したばかり');
    // A phone a little behind the one that made it: still New.
    expect(line(new Date(NOW.getTime() + 3 * MIN).toISOString())).toBe('New');
    expect(line(ago(60_000))).toBe('1m');
    expect(line(ago(59 * MIN), 'ja')).toBe('59分');
    expect(line(ago(60 * MIN))).toBe('1h');
    expect(line(ago(3 * HOUR), 'vi')).toBe('3h');
    expect(line(ago(3 * HOUR), 'ja')).toBe('3時間');
    expect(line(ago(24 * HOUR))).toBe('12 Nov');
    expect(line(ago(24 * HOUR), 'vi')).toBe('12/11');
    expect(line(ago(24 * HOUR), 'ja')).toBe('11/12');
    const lastYear = new Date(2025, 10, 12, 9).toISOString();
    expect(line(lastYear)).toBe('12 Nov 2025');
    expect(line(lastYear, 'vi')).toBe('12/11/25');
    expect(line(lastYear, 'ja')).toBe('2025/11/12');
  });
});

// The list's two actions (owner, 16 Oct 2026): at the end of the card at
// the top, and in the tab bar's dock once the card has scrolled away and
// the bar has ducked — never both at once.
describe('the actions and the dock', () => {
  // The list's own `onScroll`, as the FlatList would call it: where it is,
  // and the content and window it is scrolled within.
  const listScroll = (y: number) => act(() => {
    const p = propsWhere((q) => typeof q.onScroll === 'function' && 'ListHeaderComponent' in q);
    (p.onScroll as (e: unknown) => void)({ nativeEvent: {
      contentOffset: { x: 0, y }, contentSize: { width: 390, height: 2000 }, layoutMeasurement: { width: 390, height: 844 },
    } });
  });
  /** Lay the card out 300 tall at the top, then scroll the list to `y`. */
  const pastTheCard = (y = 400) => {
    act(() => {
      const p = propsWhere((q) => q.testID === 'collection-intro');
      (p.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: 8, height: 300 } } });
    });
    listScroll(y);
  };
  const settle = () => act(() => { vi.advanceTimersByTime(400); });

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });


  it('keeps Add place in the ⋯ menu as well', () => {
    show();
    openMenu();
    expect(menuRow('Add place')).toBeTruthy();
  });


  // The whole island is the press, as Explore's is.
  const island = () => screen.getByTestId('collection-dock').firstElementChild as HTMLElement;

  it('rises into the dock once the card has gone and the bar has ducked', () => {
    state.ducked = true;
    const { raw } = show();
    settle();
    expect(screen.queryByTestId('collection-dock')).toBeNull();
    pastTheCard();
    settle();
    // Explore's shape (owner, 17 Oct 2026): the plan said in two lines,
    // then the gradient "+ Địa điểm" — the very pill Explore's dock ends in.
    expect(screen.getByTestId('collection-dock').textContent)
      .toBe('Plan a tripUse it for a tripPlace');
    expect(island().querySelector('[data-icon="paw"]')).toBeTruthy();
    fireEvent.click(island());
    expect(spies.goTo).toHaveBeenCalledWith('Ideas', expect.objectContaining({ params: expect.objectContaining({ from: 'old-quarter' }) }));
    spies.goTo.mockClear();
    const add = screen.getByTestId('collection-dock-add');
    expect(add.querySelector('[data-icon="add"]')).toBeTruthy();
    // The noun on screen, the whole act for VoiceOver.
    expect(add.getAttribute('aria-label')).toBe('Add place');
    fireEvent.click(add);
    expect(raw.navigate).toHaveBeenCalledWith('Search', { addTo: 'old-quarter' });
    // The pill is its own press, not the island's.
    expect(spies.goTo).not.toHaveBeenCalled();
  });

  it('says it in the owner\u2019s chosen words, in Vietnamese', () => {
    state.lang = 'vi';
    state.ducked = true;
    show();
    pastTheCard();
    settle();
    expect(screen.getByTestId('collection-dock').textContent)
      .toBe('Lên kế hoạchDùng cho chuyến điĐịa điểm');
  });

  it('offers a visitor the copy as the gradient pill', () => {
    state.ducked = true;
    state.mine = [];
    state.cols = [theirs()];
    const { raw } = show();
    pastTheCard();
    settle();
    expect(screen.getByTestId('collection-dock').textContent)
      .toBe('Plan a tripUse it for a tripSave a copy');
    expect(screen.queryByTestId('collection-dock-add')).toBeNull();
    const pill = screen.getByTestId('collection-dock-copy');
    // The ⋯ menu's copy glyph, not a plus.
    expect(pill.querySelector('[data-icon="copy-outline"]')).toBeTruthy();
    expect(pill.querySelector('[data-icon="add"]')).toBeNull();
    // The same copy the ⋯ menu makes: the form, waiting, nothing written.
    fireEvent.click(pill);
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      copyFrom: expect.objectContaining({ sourceId: 'c1', cityId: 'hanoi' }),
    });
    expect(spies.goTo).not.toHaveBeenCalled();
  });

  it('asks a signed-out visitor to sign in before the copy', () => {
    state.ducked = true;
    state.uid = null;
    state.mine = [];
    state.cols = [theirs()];
    const { raw } = show();
    pastTheCard();
    settle();
    fireEvent.click(screen.getByTestId('collection-dock-copy'));
    expect(spies.askToSignIn).toHaveBeenCalledWith('copy', expect.any(Function));
    expect(raw.navigate).not.toHaveBeenCalledWith('CollectionForm', expect.anything());
  });

  it('is the plan alone where there is no city to file a copy under', () => {
    state.ducked = true;
    state.mine = [];
    state.cols = [theirs({ city_id: null } as Partial<Collection>)];
    state.city = null;
    show();
    pastTheCard();
    settle();
    expect(screen.getByTestId('collection-dock').textContent).toBe('Plan a tripUse it for a trip');
    expect(screen.queryByTestId('collection-dock-copy')).toBeNull();
    fireEvent.click(island());
    expect(spies.goTo).toHaveBeenCalledWith('Ideas', expect.anything());
  });

  it('stays away while the card is still on screen, or while the bar holds the dock', () => {
    state.ducked = true;
    show();
    pastTheCard(200);
    settle();
    expect(screen.queryByTestId('collection-dock')).toBeNull();
    cleanup();
    state.ducked = false;
    show();
    pastTheCard();
    settle();
    expect(screen.queryByTestId('collection-dock')).toBeNull();
  });

  it('goes when the reader scrolls back to the card', () => {
    state.ducked = true;
    show();
    pastTheCard();
    settle();
    expect(screen.getByTestId('collection-dock')).toBeTruthy();
    listScroll(100);
    settle();
    expect(screen.queryByTestId('collection-dock')).toBeNull();
  });

  it('never rises on a list with nothing to plan from', () => {
    state.ducked = true;
    state.mine = [collection({}, [])];
    show();
    pastTheCard();
    settle();
    expect(screen.queryByTestId('collection-dock')).toBeNull();
  });

  // Coming back to the screen hands the slot back to the bar, which
  // reappears on arrival; the dock waits for the bar to leave again.
  it('hands the dock back to the bar when the screen is focused again', () => {
    state.ducked = true;
    show();
    pastTheCard();
    settle();
    expect(screen.getByTestId('collection-dock')).toBeTruthy();
    act(() => focusListeners.forEach((cb) => cb()));
    settle();
    expect(screen.queryByTestId('collection-dock')).toBeNull();
  });
});

// Two ways to look at a list (owner, 22 Oct 2026): the cards, or a grid of
// three to a row. One choice for every list, kept on the phone; the two are
// a choice of two in either menu, the one in force ticked. On the owner's
// own list a tile is held and dragged as a card is.
describe('the grid', () => {
  // Kept per reader: the default reader is 'me'.
  const VIEW = 'citycrew.collection.view:me';
  beforeEach(async () => { await AsyncStorage.removeItem(VIEW); });
  afterEach(async () => { await AsyncStorage.removeItem(VIEW); });
  const toGrid = () => { openMenu(); pick('Grid'); endModalFade(); };
  const tiles = () => [0, 1, 2].map((i) => screen.getByTestId(`collection-tile-${i}`).textContent);
  /** The view's stored read in. */
  const reads = () => act(async () => {});

  // The owner's grid gives its first cell to Add place (owner's mockup,
  // 22 Oct 2026): a tile the tiles' size, then the places in their order.
  it('gives the first cell of your own grid to Add place, a tile like the rest', () => {
    // A window with a width, so the tile has a side: jsdom's has none.
    const dims = vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    const { raw } = show();
    toGrid();
    const add = screen.getByTestId('collection-add-cell');
    const follows = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(add, screen.getByTestId('collection-tile-0'))).toBe(true);
    expect(tiles()).toEqual(['tile:Pho 10', 'tile:Cafe Giang', 'tile:Fine Arts Museum']);
    const side = Math.floor((390 - space.page * 2 - 16) / 3);
    const box = add.firstElementChild as HTMLElement;
    expect([box.style.width, box.style.height]).toEqual([`${side}px`, `${side}px`]);
    fireEvent.click(add);
    expect(raw.navigate).toHaveBeenCalledWith('Search', { addTo: 'old-quarter' });
    dims.mockRestore();
  });

  it('gives a visitor’s grid no Add place, and an empty list of yours none either', () => {
    state.mine = [];
    state.cols = [theirs()];
    show();
    toGrid();
    expect(screen.getByTestId('collection-tile-0')).toBeTruthy();
    expect(screen.queryByTestId('collection-add-cell')).toBeNull();
    cleanup();
    state.mine = [collection({}, [])];
    state.cols = [];
    show();
    toGrid();
    expect(screen.queryByTestId('collection-add-cell')).toBeNull();
  });

  it('names the two views under one heading in the menu, ticking the one in force', async () => {
    show();
    openMenu();
    expect(screen.getByRole('heading', { name: 'View' }).closest('[aria-modal]')).toBeTruthy();
    const grid = screen.getByTestId('collection-menu-grid');
    const list = screen.getByTestId('collection-menu-list');
    expect(list.getAttribute('aria-selected')).toBe('true');
    expect(grid.getAttribute('aria-selected')).toBe('false');
    expect(list.querySelector('[data-icon="checkmark"]')).toBeTruthy();
    expect(grid.querySelector('[data-icon="checkmark"]')).toBeNull();
  });

  it('draws the places as tiles in the list’s order, and remembers the choice', () => {
    show();
    toGrid();
    expect(tiles()).toEqual([
      expect.stringContaining('Pho 10'), expect.stringContaining('Cafe Giang'), expect.stringContaining('Fine Arts Museum'),
    ]);
    expect(screen.queryByText('card:Pho 10')).toBeNull();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(VIEW, 'grid');
  });

  it('ticks the grid once in it, and goes back to the cards from the same place', () => {
    show();
    toGrid();
    openMenu();
    const tick = (id: string) => screen.getByTestId(id).querySelector('[data-icon="checkmark"]');
    expect(tick('collection-menu-grid')).toBeTruthy();
    expect(tick('collection-menu-list')).toBeNull();
    expect(screen.getByTestId('collection-menu-grid').getAttribute('aria-selected')).toBe('true');
    pick('List');
    expect(screen.getByText('card:Pho 10')).toBeTruthy();
    expect(screen.queryByTestId('collection-tile-0')).toBeNull();
    expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(VIEW, 'list');
  });

  it('opens on the grid when that was the last choice, on any list', async () => {
    await AsyncStorage.setItem(VIEW, 'grid');
    state.mine = [];
    state.cols = [theirs()];
    show();
    await waitFor(() => expect(screen.getByTestId('collection-tile-0')).toBeTruthy());
  });

  // And the tile that cannot be held (`StillTile`), for the same reason.
  it('opens a place from a tile on somebody else’s list', async () => {
    await AsyncStorage.setItem(VIEW, 'grid');
    state.mine = [];
    state.cols = [theirs()];
    const { raw } = show();
    await waitFor(() => expect(screen.getByTestId('collection-tile-1')).toBeTruthy());
    fireEvent.click(screen.getByTestId('collection-tile-1'));
    expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', expect.objectContaining({ slug: 'cafe' }));
  });

  it('opens a place from its tile', () => {
    const { raw } = show();
    toGrid();
    fireEvent.click(screen.getByTestId('collection-tile-1'));
    expect(raw.navigate).toHaveBeenCalledWith('PlaceDetail', expect.objectContaining({ slug: 'cafe' }));
  });

  it('lifts nothing on somebody else’s list', async () => {
    await AsyncStorage.setItem(VIEW, 'grid');
    state.mine = [];
    state.cols = [theirs()];
    show();
    await waitFor(() => expect(screen.getByTestId('collection-tile-0')).toBeTruthy());
    expect(document.querySelector('[data-testid^="drag-"]')).toBeNull();
    expect(tileProps.get('pho')!.onLongPress).toBeUndefined();
  });

  // Dragging in the grid (owner, 22 Oct 2026): the card's hold, the
  // card's save, the grid's arithmetic. Four places, and the owner's "Add
  // place" in the first cell, so there is a second row to drag into:
  // + pho cafe / museum bar.
  describe('dragging', () => {
    const BAR = place('bar', 'Bar Bar');
    // A cell is a tile and the gap after it, the way the screen works the
    // tile out of the window: three to a row, 8 between.
    const PITCH = Math.floor((Dimensions.get('window').width - space.page * 2 - 16) / 3) + 8;
    const X0 = 200;
    const Y0 = 480;
    const tile = (slug: string) => tileProps.get(slug)!;
    const cfg = () => responder.config!;
    const evt = {} as never;
    const at = (dx: number, dy: number) => ({ moveX: X0 + dx, moveY: Y0 + dy }) as never;
    const lift = (slug: string) => act(() => { tile(slug).onLongPress!({ nativeEvent: { pageX: X0, pageY: Y0 } }); });
    const claim = (slug: string) => act(() => {
      cfg().onMoveShouldSetPanResponderCapture!(evt, at(0, 0));
      cfg().onPanResponderGrant!(evt, at(0, 0));
      tile(slug).onPressOut!();
    });
    const move = (dx: number, dy: number) => act(() => { cfg().onPanResponderMove!(evt, at(dx, dy)); });
    const drop = () => act(() => { cfg().onPanResponderRelease!(evt, at(0, 0)); });
    const el = (slug: string) => screen.getByTestId(`drag-${slug}`);
    const order = () => screen.getAllByText(/^tile:/).map((e) => e.textContent!.slice(5));
    const pastTheBeat = () => act(async () => { await vi.advanceTimersByTimeAsync(700); });
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      tileProps.clear();
      responder.config = null;
      state.places = [PHO, CAFE, MUSEUM, BAR];
      state.mine = [collection({}, [PHO, CAFE, MUSEUM, BAR])];
      vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    });
    afterEach(() => { vi.useRealTimers(); });

    // The arranging mode on the grid (owner, 14 Dec 2026): a tile wears the
    // ✕ the card does, and on a list with a cover the tick stands on the
    // cover where the camera was.
    it('puts a ✕ on every tile after a hold, opens none of them, and swaps the cover’s camera for a tick', () => {
      const PICTURED = place('pho', 'Pho 10', {
        place_photos: [{ id: 'ph1', photo_uri: 'https://x/pho.jpg', sort_order: 0, is_cover: true, is_hidden: false }],
      } as unknown as Partial<Place>);
      state.places = [PICTURED, CAFE, MUSEUM];
      state.mine = [collection({}, [PICTURED, CAFE, MUSEUM])];
      const { raw } = show();
      toGrid();
      expect(screen.getByTestId('collection-bar-camera')).toBeTruthy();
      lift(PICTURED.slug);
      act(() => { tile(PICTURED.slug).onPressOut!(); });
      for (const at of [0, 1, 2]) expect(screen.getByTestId(`collection-remove-${at}`)).toBeTruthy();
      // No ✕ on "Add place", which is not a place.
      expect(screen.getAllByTestId(/^collection-remove-/)).toHaveLength(3);
      expect(screen.queryByTestId('collection-bar-camera')).toBeNull();
      const tick = screen.getByTestId('collection-bar-done');
      fireEvent.click(screen.getByTestId('collection-tile-1'));
      expect(raw.navigate).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('collection-remove-1'));
      expect(order()).toEqual([PICTURED.name_en, 'Fine Arts Museum']);
      fireEvent.click(tick);
      expect(screen.queryByTestId('collection-remove-0')).toBeNull();
      expect(screen.getByTestId('collection-bar-camera')).toBeTruthy();
    });

    it('lands a tile on the cell it is let go over, across a row, and saves it', async () => {
      show();
      toGrid();
      expect(tile('pho').delayLongPress).toBeGreaterThanOrEqual(300);
      lift('pho');
      claim('pho');
      // Measured from where the finger was when the tile lifted, across as
      // well as down: one cell right is cafe's.
      move(PITCH, 0);
      drop();
      expect(order()).toEqual(['Cafe Giang', 'Pho 10', 'Fine Arts Museum', 'Bar Bar']);
      await pastTheBeat();
      expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['cafe', 'pho', 'museum', 'bar']);
    });

    // Down a row is three places on: the tile under the finger is bar's,
    // and the three before it each shuffle one cell back, museum round the
    // row's end to the end of the row above. Counted in cells, the Add
    // cell's among them: without it museum would step back along its own
    // row.
    it('drags down a row, stepping the passed tiles aside a cell each', () => {
      show();
      toGrid();
      lift('pho');
      claim('pho');
      move(0, PITCH);
      expect(el('pho').style.transform).toContain(`translateX(0px) translateY(${PITCH}px)`);
      expect(el('cafe').style.transform).toBe(`translateX(${-PITCH}px) translateY(0px)`);
      expect(el('museum').style.transform).toBe(`translateX(${2 * PITCH}px) translateY(${-PITCH}px)`);
      expect(el('bar').style.transform).toBe(`translateX(${-PITCH}px) translateY(0px)`);
      drop();
      expect(order()).toEqual(['Cafe Giang', 'Fine Arts Museum', 'Bar Bar', 'Pho 10']);
      for (const slug of ['pho', 'cafe', 'museum', 'bar']) expect(el(slug).style.transform).toBe('');
    });

    // Up a row from museum is the Add cell, which takes no tile: one
    // dropped there lands first. Without the cell counted, museum would be
    // the first row's last tile and have no row above it to go to.
    it('lands a tile let go over the Add cell first', async () => {
      show();
      toGrid();
      lift('museum');
      claim('museum');
      move(0, -PITCH);
      drop();
      expect(order()).toEqual(['Fine Arts Museum', 'Pho 10', 'Cafe Giang', 'Bar Bar']);
      await pastTheBeat();
      expect(spies.reorderCollection).toHaveBeenCalledWith('old-quarter', ['museum', 'pho', 'cafe', 'bar']);
    });

    // A list's cell is a row of tiles here, so it is the held tile's row
    // that goes over the others, not the cell at the tile's own index —
    // museum's is the second, behind the Add cell and two places.
    it('raises the held tile’s row over the rest', () => {
      show();
      toGrid();
      const cell = (slug: string) => el(slug).parentElement!.parentElement!;
      lift('museum');
      expect(getComputedStyle(cell('museum')).zIndex).toBe('10');
      expect(getComputedStyle(cell('pho')).zIndex).not.toBe('10');
      drop();
      expect(getComputedStyle(cell('museum')).zIndex).not.toBe('10');
    });

    it('offers VoiceOver a step earlier and later, in the reader’s language', async () => {
      show();
      toGrid();
      const labels = (slug: string) => tile(slug).accessibilityActions!.map((a) => a.label);
      expect(labels('pho')).toEqual(['Move later']);
      expect(labels('cafe')).toEqual(['Move earlier', 'Move later']);
      expect(labels('bar')).toEqual(['Move earlier']);
      expect(tile('cafe').accessibilityHint).toBe('Hold and drag to change the order.');
      act(() => { tile('bar').onAccessibilityAction!({ nativeEvent: { actionName: 'moveUp' } }); });
      act(() => { tile('pho').onAccessibilityAction!({ nativeEvent: { actionName: 'moveDown' } }); });
      expect(order()).toEqual(['Cafe Giang', 'Pho 10', 'Bar Bar', 'Fine Arts Museum']);
      await pastTheBeat();
      expect(spies.reorderCollection).toHaveBeenCalledTimes(1);
    });

    it('names those steps in the reader’s language', async () => {
      await AsyncStorage.setItem(VIEW, 'grid');
      state.lang = 'vi';
      show();
      await act(async () => {});
      expect(tile('cafe').accessibilityActions!.map((a) => a.label)).toEqual(['Đưa lên trước', 'Đưa ra sau']);
    });
  });

  // How a list is looked at is the reader's, whoever made the list.
  // With nothing to plan from and nowhere to file a copy, a visitor's
  // first card is Share alone (it stood under the views until 16 Nov
  // 2026, and the views led the sheet then).
  it('is in a visitor’s menu too, under whatever they can still do with the list', () => {
    state.mine = [];
    state.city = null;
    state.cols = [theirs({ city_id: null } as Partial<Collection>, [])];
    show();
    openMenu();
    // Nothing left to do with it here but look and report: the card of
    // acts holds the way to its activity alone (10 Dec 2026).
    expect(menuTitles()).toEqual(['Activity', 'Grid', 'List', 'Report this list']);
    const heading = screen.getByRole('heading', { name: 'View' });
    expect(heading.nextElementSibling).toBe(menuRow('Grid').parentElement);
    expect(heading.compareDocumentPosition(menuRow('Report this list')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // A card of their own, under their name, between the acts above and
  // the red row below: a tick among verbs would read as one more thing
  // done.
  it('puts the views in a card of their own, under their name, between the acts and Delete', () => {
    show();
    openMenu();
    const cardOf = (title: string) => menuRow(title).parentElement!;
    const views = cardOf('Grid');
    expect(cardOf('List')).toBe(views);
    expect([...views.children].map((r) => r.getAttribute('aria-label'))).toEqual(['Grid', 'List']);
    const heading = screen.getByRole('heading', { name: 'View' });
    expect(heading.previousElementSibling).toBe(cardOf('Add place'));
    expect(heading.nextElementSibling).toBe(views);
    expect(views.nextElementSibling).toBe(cardOf('Delete collection'));
    for (const act of ['Plan a trip', 'Edit collection']) expect(cardOf(act)).toBe(cardOf('Add place'));
    expect(cardOf('Delete collection')).not.toBe(cardOf('Add place'));
  });

  // The grid as the default (owner, 22 Oct 2026), for a reader who has
  // chosen no view.
  describe('as the default', () => {
    beforeEach(() => { views.fallback = null; });

    // Kept per reader, not per phone (owner, 22 Oct 2026): a second account
    // on the owner's phone opened on the first one's cards.
    describe('per reader', () => {
      const PHONE_VIEW = 'citycrew.collection.view';
      afterEach(async () => {
        for (const k of [PHONE_VIEW, 'citycrew.collection.view:u2']) await AsyncStorage.removeItem(k);
      });

      it('opens a second reader on the same phone on the grid, whatever the first chose', async () => {
        await AsyncStorage.setItem(VIEW, 'list');
        await AsyncStorage.setItem(PHONE_VIEW, 'list');
        state.uid = 'u2';
        show();
        await reads();
        expect(screen.getByTestId('collection-tile-0')).toBeTruthy();
      });

      it('keeps the phone’s own choice for nobody signed in', async () => {
        await AsyncStorage.setItem(PHONE_VIEW, 'list');
        state.uid = null;
        show();
        await reads();
        expect(screen.queryByTestId('collection-tile-0')).toBeNull();
      });
    });

    it('opens a list nobody has chosen a view for as a grid', async () => {
      show();
      await reads();
      expect(screen.getByTestId('collection-tile-0')).toBeTruthy();
      expect(screen.queryByText('card:Pho 10')).toBeNull();
    });

    it('keeps the cards for a reader who chose them', async () => {
      await AsyncStorage.setItem(VIEW, 'list');
      show();
      await reads();
      expect(screen.getByText('card:Pho 10')).toBeTruthy();
    });

    // The grid notice is gone (owner, 12 Nov 2026): no banner under the
    // card and no ring round ⋯, on a reader who never closed it either.
    it('says nothing about being a grid, and rings nothing', async () => {
      show();
      await reads();
      expect(screen.getByTestId('collection-tile-0')).toBeTruthy();
      expect(screen.queryByText('Now in grid view')).toBeNull();
      expect(screen.queryByTestId('collection-more-ring')).toBeNull();
      expect(screen.getByTestId('collection-intro').nextElementSibling).toBeNull();
    });

    // The way back is the ⋯ menu, named as it was: "Tùy chọn khác", not
    // "Thêm", which heard alone is "add".
    it('leaves the way back in the ⋯ menu, under the name it had', async () => {
      state.lang = 'vi';
      show();
      await reads();
      expect(screen.getByRole('button', { name: 'Tùy chọn khác' })).toBeTruthy();
    });
  });
});

// Every open of the page counts one view for the list's statistics
// (owner, 13 Nov 2026): the owner's own, anybody's, a guest's. Once per
// mount — a pull is not an open — and only for a list there is.
describe('an open, counted', () => {
  const list = () => propsWhere((q) => 'onRefresh' in q && 'renderItem' in q) as { onRefresh: () => void };

  it('counts the owner’s own open of their list', () => {
    state.mine = [collection()];
    show();
    expect(spies.countView).toHaveBeenCalledExactlyOnceWith('c1');
  });

  it('counts a reader’s open of somebody else’s list, and a guest’s', () => {
    state.mine = [];
    state.cols = [theirs({ id: 'c9' })];
    show();
    expect(spies.countView).toHaveBeenCalledExactlyOnceWith('c9');
    cleanup();
    spies.countView.mockClear();
    state.uid = null;
    show();
    expect(spies.countView).toHaveBeenCalledExactlyOnceWith('c9');
  });

  it('counts a friend’s open of a list shared with them', () => {
    state.mine = [];
    state.shared = [collection({ id: 'c7', owner_id: 'lan', is_public: false })];
    show();
    expect(spies.countView).toHaveBeenCalledExactlyOnceWith('c7');
  });

  it('does not count again on a pull, and counts nothing for a list not found', () => {
    show();
    act(() => { list().onRefresh(); });
    expect(spies.countView).toHaveBeenCalledTimes(1);
    cleanup();
    spies.countView.mockClear();
    show('gone');
    expect(spies.countView).not.toHaveBeenCalled();
  });

  // A list arriving a render after the mount — the catalog still loading
  // — is counted when it lands, not lost.
  it('counts a list that arrives after the page opened', () => {
    state.mine = [];
    state.colsLoading = true;
    const { n } = nav();
    const page = () => <CollectionDetailScreen navigation={n} route={{ params: { slug: 'old-quarter' } } as RootRoute<'CollectionDetail'>} />;
    const view = render(page());
    expect(spies.countView).not.toHaveBeenCalled();
    state.colsLoading = false;
    state.cols = [theirs({ id: 'c9' })];
    view.rerender(page());
    view.rerender(page());
    expect(spies.countView).toHaveBeenCalledExactlyOnceWith('c9');
  });
});

// Pull to reload (owner, 23 Oct 2026): the screen used to reload only
// after a write of its own, so a place approved by the desk waited for a
// trip back to the Collections tab.
describe('pulling the list down', () => {
  const list = () => propsWhere((q) => 'onRefresh' in q && 'renderItem' in q) as { onRefresh: () => void; refreshing: boolean };

  beforeEach(() => {
    state.mine = [];
    state.cols = [theirs()];
  });

  it('reloads the list and the places drawn in it', () => {
    show();
    spies.colsReload.mockClear();
    spies.mineReload.mockClear();
    spies.placesReload.mockClear();
    spies.sharedReload.mockClear();
    spies.sharesReload.mockClear();
    act(() => { list().onRefresh(); });
    expect(spies.colsReload).toHaveBeenCalledTimes(1);
    expect(spies.mineReload).toHaveBeenCalledTimes(1);
    expect(spies.sharedReload).toHaveBeenCalledTimes(1);
    expect(spies.placesReload).toHaveBeenCalledTimes(1);
    // The list of who it is shared with, which another hook holds.
    expect(spies.sharesReload).toHaveBeenCalledTimes(1);
    // Nothing is loading, so the spinner disarms as soon as it is armed.
    expect(list().refreshing).toBe(false);
  });

  // The figures under the card too (owner, 21 Nov 2026): the hearts, the
  // comments' count and the copies'.
  it('asks again for the hearts, the comments and the copies', async () => {
    show();
    await act(async () => {});
    spies.reloadLikes.mockClear();
    spies.copyCounts.mockClear();
    const said = changes();
    await act(async () => { list().onRefresh(); });
    expect(spies.reloadLikes).toHaveBeenCalledTimes(1);
    expect(changes()).toBe(said + 1);
    expect(spies.copyCounts).toHaveBeenCalledTimes(1);
  });

  // The spinner is the pull's: a background revalidate does not light it,
  // and one the pull started keeps it lit until it settles.
  it('spins for the pull, not for a load nobody asked to watch', () => {
    state.placesLoading = true;
    show();
    expect(list().refreshing).toBe(false);
    act(() => { list().onRefresh(); });
    expect(list().refreshing).toBe(true);
  });
});

// The door to a list's comments (C3 of `docs/comments-plan.md`), at the
// card's foot. It decides for itself whether it is drawn
// (`collectionDetail/CommentsDoor`); what is pinned here is where it
// stands on this page and what it opens.
describe('the way into the comments', () => {
  afterEach(() => appFlags.reset());
  const door = () => screen.queryByTestId('collection-comments');

  it('is not on the card as the app ships', () => {
    show();
    expect(door()).toBeNull();
  });

  // Heart, comments, Share, as a feed card has heart then comments: the
  // two tallies together, and the plane not between them, where its own
  // figure read as a third (owner, 19 Nov 2026).
  it('stands before Share and the heart on a public list, and opens the list\'s thread', async () => {
    appFlags.set('comments', true);
    state.mine = [collection({ is_public: true })];
    const { raw } = show();
    // The count lands: the thread has comments, so the door opens it.
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const row = screen.getByTestId('collection-activity-end');
    // Where each stands among the group's own children, wherever it sits
    // in its wrapper. The heart has no id of its own on this page: it is
    // the one that is none of the other two, and it is last.
    const cells = [...row.children];
    const at = (id: string) => cells.findIndex((c) => c.matches(`[data-testid="${id}"]`) || !!c.querySelector(`[data-testid="${id}"]`));
    expect(cells).toHaveLength(3);
    expect(['collection-comments', 'collection-share'].map(at)).toEqual([0, 1]);
    expect(cells[2].contains(screen.getByRole('button', { name: 'Like' }))).toBe(true);
    fireEvent.click(door()!);
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Comments', { subject: { kind: 'collection', id: 'c1' } });
  });

  it('is not on a list that is not public, which has no thread', () => {
    appFlags.set('comments', true);
    // The bench's own list is private unless a test says otherwise.
    show();
    expect(door()).toBeNull();
  });

  // The switch in your own list's ⋯ menu as well as on its thread
  // (owner, 22 Nov 2026) — `collectionDetail/CommentsSetting`.
  it('offers the owner of a public list the comments switch in the list\'s own menu', async () => {
    appFlags.set('comments', true);
    state.mine = [collection({ is_public: true })];
    show();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    openMenu();
    expect(menuTitles()).toEqual([
      'Add place', 'Plan a trip', 'Edit collection', 'Arrange & remove places', 'Comments', 'Activity', 'Grid', 'List', 'Delete collection',
    ]);
    expect(menuRow('Comments').textContent).toContain('On');
    // It opens the thread's own sheet, the two states with a tick.
    pick('Comments');
    expect(screen.getByText('Who can comment on your collection?')).toBeTruthy();
    expect(screen.getByText('Comments off')).toBeTruthy();
  });

  it('keeps it off a private list, off the menu with the flag off, and off somebody else\'s', () => {
    for (const set of [
      () => { appFlags.set('comments', true); state.mine = [collection({ is_public: false })]; },
      () => { appFlags.reset(); state.mine = [collection({ is_public: true })]; },
      () => { appFlags.set('comments', true); state.mine = []; state.cols = [theirs({ is_public: true })]; },
    ]) {
      set();
      show();
      openMenu();
      expect(menuTitles()).not.toContain('Comments');
      cleanup();
    }
  });
});

// The copy button in the activity row, with how many people copied the
// list (owner, 20 Nov 2026) — `collectionDetail/CopyDoor`.
describe('the copy button', () => {
  const copyBtn = () => screen.queryByTestId('collection-copy');
  const count = () => screen.queryByTestId('collection-copy-count')?.textContent ?? null;
  beforeEach(() => {
    state.mine = [];
    state.cols = [theirs()];
    copyRows.rows = [];
  });
  afterEach(() => { copyRows.rows = []; });

  it('sits after the comments, and draws no figure while nobody has copied the list', async () => {
    show();
    await act(async () => {});
    expect(copyBtn()).toBeTruthy();
    expect(count()).toBeNull();
    expect(copyBtn()!.getAttribute('aria-label')).toBe('Save a copy');
  });

  it('says how many people copied it, and starts a copy as the ⋯ row does', async () => {
    copyRows.rows = [{ slug: 'old-quarter', copies: 10 }, { slug: 'elsewhere', copies: 3 }];
    const { raw } = show();
    await act(async () => {});
    expect(count()).toBe('10');
    // Other people's copies: the plain sheets, grey, figure and all.
    expect(copyBtn()!.querySelector('[data-icon="copy-outline"]')!.getAttribute('data-color')).toBe(String(colors.textSecondary));
    expect(within(copyBtn()!).queryByTestId('copy-glyph-tick')).toBeNull();
    expect(textStyleOf(screen.getByTestId('collection-copy-count'))?.color).toBe(colors.textSecondary);
    expect(copyBtn()!.getAttribute('aria-label')).toBe('Save a copy, 10');
    fireEvent.click(copyBtn()!);
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', {
      copyFrom: expect.objectContaining({ sourceId: 'c1', cityId: 'hanoi', placeSlugs: ['pho', 'cafe', 'museum'] }),
    });
  });

  // The picture on the page is the picture on the copy (owner, 30 Nov
  // 2026) — while it is of a place the list still holds.
  it('sends the curator’s chosen cover with the copy, and not one whose place has left the list', async () => {
    const cover = (slug: string) => ({ id: 'ph-9', photo_uri: 'https://covers/9.jpg', place: { slug } }) as Collection['cover'];
    state.cols = [theirs({ cover: cover('cafe') })];
    let { raw } = show();
    await act(async () => {});
    fireEvent.click(copyBtn()!);
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', { copyFrom: expect.objectContaining({ coverPhotoId: 'ph-9' }) });
    cleanup();
    state.cols = [theirs({ cover: cover('gone') })];
    ({ raw } = show());
    await act(async () => {});
    fireEvent.click(copyBtn()!);
    expect(raw.navigate).toHaveBeenCalledWith('CollectionForm', { copyFrom: expect.not.objectContaining({ coverPhotoId: 'ph-9' }) });
  });

  it('opens the copy the reader already has, ticked, and makes no second', async () => {
    copyRows.rows = [{ slug: 'old-quarter', copies: 11 }];
    state.mine = [collection({ id: 'mine-1', slug: 'my-old-quarter', copied_from: 'c1' })];
    const { raw } = show();
    await act(async () => {});
    // A tick in the front sheet; the grey and the figure as anybody's
    // (owner, 21 Nov 2026).
    expect(copyBtn()!.querySelector('[data-icon]')).toBeNull();
    expect(within(copyBtn()!).getByTestId('copy-glyph-tick')).toBeTruthy();
    expect(within(copyBtn()!).getByTestId('copy-glyph-yours').getAttribute('stroke')).toBe(String(colors.textSecondary));
    expect(textStyleOf(screen.getByTestId('collection-copy-count'))?.color).toBe(colors.textSecondary);
    expect(copyBtn()!.getAttribute('aria-label')).toBe('Open your copy, 11');
    fireEvent.click(copyBtn()!);
    expect(raw.push).toHaveBeenCalledWith('CollectionDetail', { slug: 'my-old-quarter' });
    expect(raw.navigate).not.toHaveBeenCalledWith('CollectionForm', expect.anything());
  });

  it('is on the owner’s list once somebody copied it, and opens who did', async () => {
    state.cols = [];
    state.mine = [collection({ is_public: true })];
    show();
    await act(async () => {});
    expect(copyBtn()).toBeNull();
    cleanup();
    copyRows.rows = [{ slug: 'old-quarter', copies: 2 }];
    const { raw } = show();
    await act(async () => {});
    expect(count()).toBe('2');
    expect(copyBtn()!.getAttribute('aria-label')).toBe('Who saved a copy, 2');
    fireEvent.click(copyBtn()!);
    expect(raw.navigate).toHaveBeenCalledWith('CollectionActivity', { slug: 'old-quarter' });
  });
});

// A cover chosen on the card is a write to the list's row: your shelf
// reads it again, and the public shelf too when the list is on it, where
// the old cover would otherwise stand until the next pull.
describe('a new cover', () => {
  const changed = () => (propsWhere((q) => 'onChanged' in q && 'list' in q) as { onChanged: () => void }).onChanged;

  it('asks for your lists again, and the public ones only for a public list', () => {
    state.mine = [collection()];
    show();
    spies.mineReload.mockClear();
    spies.colsReload.mockClear();
    act(() => { changed()(); });
    expect(spies.mineReload).toHaveBeenCalledTimes(1);
    expect(spies.colsReload).not.toHaveBeenCalled();
    cleanup();

    state.mine = [collection({ is_public: true })];
    show();
    spies.mineReload.mockClear();
    spies.colsReload.mockClear();
    act(() => { changed()(); });
    expect(spies.mineReload).toHaveBeenCalledTimes(1);
    expect(spies.colsReload).toHaveBeenCalledTimes(1);
  });
});

// ── the cover over the page (owner, 29 Nov 2026) ──
// A list with a picture: the cover from edge to edge and under the clock,
// the card over its foot with the list's name its first line, and the
// bar a person's page draws over its cover. `ListHead` has the reference.
describe('a list with a cover', () => {
  const SHOT = { id: 'ph1', photo_uri: 'https://x/pho.jpg', sort_order: 0, is_cover: true, is_hidden: false };
  const PICTURED = place('pho', 'Pho 10', { place_photos: [SHOT] } as unknown as Partial<Place>);
  const pictured = (over: Partial<Collection> = {}) => {
    state.places = [PICTURED, CAFE, MUSEUM];
    return collection(over, [PICTURED, CAFE, MUSEUM]);
  };
  // A phone's window: with none the cover has no height, and the bar is
  // past it before the list has moved.
  beforeEach(() => { vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 393, height: 852, scale: 2, fontScale: 1 }); });
  afterEach(() => { cleanup(); vi.mocked(Dimensions.get).mockRestore(); });
  const scrollTo = (y: number) => {
    const p = propsWhere((q) => typeof q.onScroll === 'function' && 'ListHeaderComponent' in q);
    act(() => { (p.onScroll as (e: unknown) => void)({ nativeEvent: { contentOffset: { x: 0, y }, contentSize: { height: 4000 }, layoutMeasurement: { height: 800 } } }); });
  };

  it('draws the cover from edge to edge, outside the card, with the picture’s lower corners rounded', () => {
    state.mine = [pictured()];
    show();
    const hero = screen.getByTestId('collection-hero');
    expect(screen.getByTestId('collection-desc').contains(hero)).toBe(false);
    // Not inside the page's margins: its box has none, and the card's has.
    expect(viewStyleOf(hero.parentElement!).paddingHorizontal).toBeUndefined();
    const picture = StyleSheet.flatten(propsWhere((q) => q.testID === 'collection-hero-image').style as never) as Record<string, unknown>;
    expect(picture).toMatchObject({ borderBottomLeftRadius: 22, borderBottomRightRadius: 22 });
    expect(picture.borderTopLeftRadius).toBeUndefined();
    // No header over it and nothing above it in the list.
    const list = propsWhere((q) => typeof q.onScroll === 'function' && 'ListHeaderComponent' in q);
    expect(list.contentContainerStyle).toMatchObject({ paddingTop: 0 });
  });

  // 2:1 of the window's width under the clock: the crop it had in the card.
  it('is half the window’s width tall', () => {
    state.mine = [pictured()];
    show();
    expect(viewStyleOf(screen.getByTestId('collection-hero')).height).toBe(197);
  });

  it('stands the card over the cover’s foot, the list’s name its first line', () => {
    state.mine = [pictured()];
    show();
    const card = screen.getByTestId('collection-desc');
    expect(viewStyleOf(card.parentElement!)).toMatchObject({ marginTop: -30, paddingHorizontal: 22 });
    const name = screen.getByTestId('collection-name');
    expect(card.contains(name)).toBe(true);
    expect(name.textContent).toBe('Old Quarter eats');
    expect(name.getAttribute('role')).toBe('heading');
    // A place's name and a person's on their covers: 22 on 28, two lines.
    expect(viewStyleOf(name)).toMatchObject({ fontSize: 22, lineHeight: 28, letterSpacing: 0.2, WebkitLineClamp: 2, color: colors.text });
    // Before the face and the ⋯, and said once: the page has no header.
    expect(name.compareDocumentPosition(screen.getByTestId('collection-more')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.parentElement!.firstElementChild).toBe(name);
    expect(screen.getAllByText('Old Quarter eats')).toHaveLength(1);
  });

  it('goes back from the bar over the cover', () => {
    state.mine = [pictured()];
    const { raw } = show();
    expect(screen.getByTestId('collection-bar')).toBeTruthy();
    fireEvent.click(screen.getByTestId('collection-back'));
    expect(raw.goBack).toHaveBeenCalledTimes(1);
  });

  // It stood in the cover's lower corner, where the card is now.
  it('carries your own list’s camera in the bar, and it opens the cover’s sheet', () => {
    state.mine = [pictured()];
    show();
    expect(screen.queryByTestId('collection-hero-camera')).toBeNull();
    const sheetOpen = () => (propsWhere((q) => 'onSave' in q && 'choices' in q) as { visible: boolean }).visible;
    expect(sheetOpen()).toBe(false);
    fireEvent.click(screen.getByTestId('collection-bar-camera'));
    expect(sheetOpen()).toBe(true);
    // The camera's glass is the back control's: 36 round, on the
    // photograph's ground, inside the control so it sinks with the glyph,
    // in a box hung 4.
    const glass = screen.getByTestId('collection-bar-camera-glass');
    expect(viewStyleOf(glass)).toMatchObject({ width: 36, height: 36, borderRadius: 18, backgroundColor: PHOTO_GROUND });
    expect(screen.getByTestId('collection-bar-camera').contains(glass)).toBe(true);
    expect(viewStyleOf(screen.getByTestId('collection-bar-camera').parentElement!).marginRight).toBe(-4);
  });

  it('gives a visitor no camera, and nothing in its place', () => {
    state.mine = [];
    state.places = [PICTURED, CAFE, MUSEUM];
    state.cols = [theirs({}, [PICTURED, CAFE, MUSEUM])];
    show();
    expect(screen.getByTestId('collection-hero')).toBeTruthy();
    expect(screen.queryByTestId('collection-bar-camera')).toBeNull();
    expect(screen.queryByTestId('collection-bar-more')).toBeNull();
  });

  // The desk's hand (owner, 13 Dec 2026): the owner's camera, in the
  // owner's corner, on any public list.
  describe('the desk on somebody else’s list', () => {
    const asEditor = () => guideGrant.prime(state.uid, { cities: [], editor: true });
    afterEach(() => guideGrant.reset());
    const visit = (over: Partial<Collection> = {}) => {
      state.mine = [];
      state.places = [PICTURED, CAFE, MUSEUM];
      state.cols = [theirs(over, [PICTURED, CAFE, MUSEUM])];
      show();
    };
    const sheetOpen = () => (propsWhere((q) => 'onSave' in q && 'choices' in q) as { visible: boolean }).visible;
    const opens = () => {
      expect(sheetOpen()).toBe(false);
      fireEvent.click(screen.getByTestId('collection-bar-camera'));
      expect(sheetOpen()).toBe(true);
    };

    it('has the camera where no cover was chosen, and it opens the same sheet', () => {
      asEditor();
      visit();
      opens();
    });

    // The first rule stopped here, and with it the desk's second try at
    // a cover it had saved itself.
    it('has it on a list that already wears a chosen cover', () => {
      asEditor();
      visit({ cover: { id: 'ph', photo_uri: 'chosen.jpg', place: { slug: CAFE.slug } } });
      opens();
    });

    // Seen on a phone the day it shipped: a list tuananh had also shared
    // with the desk is read from the shared copy, which the save did not
    // ask for again, so the old cover stayed on the page.
    it('asks again for every copy of the list once a cover is saved', () => {
      asEditor();
      visit();
      state.shared = state.cols;
      (propsWhere((q) => 'onChanged' in q && 'list' in q) as { onChanged: () => void }).onChanged();
      expect(spies.sharedReload).toHaveBeenCalled();
      expect(spies.colsReload).toHaveBeenCalled();
      expect(spies.mineReload).toHaveBeenCalled();
    });

    it('has none on a list that is not public', () => {
      asEditor();
      visit({ is_public: false });
      expect(screen.queryByTestId('collection-bar-camera')).toBeNull();
    });
  });

  // The card that holds the ⋯ has gone under the bar by then.
  it('names the list in the bar once the cover has gone, with the ⋯ at its end', () => {
    state.mine = [pictured()];
    show();
    expect(screen.queryByTestId('collection-bar-title')).toBeNull();
    scrollTo(900);
    expect(screen.getByTestId('collection-bar-title').textContent).toBe('Old Quarter eats');
    expect(screen.queryByTestId('collection-bar-camera')).toBeNull();
    fireEvent.click(screen.getByTestId('collection-bar-more'));
    expect(screen.getByText('Edit collection')).toBeTruthy();
    // And back on the cover, the camera again.
    scrollTo(0);
    expect(screen.queryByTestId('collection-bar-more')).toBeNull();
    expect(screen.getByTestId('collection-bar-camera')).toBeTruthy();
  });

  // The dock still learns where the list is: the bar's reading of the
  // scroll is beside the page's own, not in place of it.
  it('still tells the page’s own scroll', () => {
    vi.useFakeTimers();
    state.ducked = true;
    state.mine = [pictured()];
    show();
    act(() => {
      const p = propsWhere((q) => q.testID === 'collection-intro');
      (p.onLayout as (e: unknown) => void)({ nativeEvent: { layout: { y: 0, height: 500 } } });
    });
    expect(screen.queryByTestId('collection-dock')).toBeNull();
    scrollTo(900);
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.getByTestId('collection-dock')).toBeTruthy();
    vi.useRealTimers();
  });

  it('keeps its header, and its card as it was, for a list with no picture', () => {
    state.mine = [collection()];
    show();
    expect(screen.queryByTestId('collection-bar')).toBeNull();
    expect(screen.queryByTestId('collection-name')).toBeNull();
    expect(screen.getByText('Old Quarter eats')).toBeTruthy();
    expect(viewStyleOf(screen.getByTestId('collection-desc').parentElement!).marginTop).toBeUndefined();
    const list = propsWhere((q) => typeof q.onScroll === 'function' && 'ListHeaderComponent' in q);
    expect(list.contentContainerStyle).toMatchObject({ paddingTop: 8 });
  });
});
