// @vitest-environment jsdom
//
// The map's card pulled up into a sheet: what is drawn at each height,
// what is asked and when, and what the pull counts as. The pill and the
// check-in button are the place page's and tested there; here they are
// stood in for, to see what they are handed.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LayoutAnimation, PanResponder, type PanResponderCallbacks, type PanResponderGestureState } from 'react-native';
import { act, fireEvent, render, renderHook, screen } from '../../uitest/render';
import type { Place, PlaceGlance } from '../../lib/data';

const state = vi.hoisted(() => ({
  flags: { map_sheet: true, place_checkin: true } as Record<string, boolean>,
  still: false,
  uid: 'u1' as string | null,
  asked: [] as (string | null)[],
  glance: {} as Record<string, unknown>,
  held: {} as Record<string, unknown>,
  save: null as unknown as ReturnType<typeof vi.fn>,
  askToSignIn: null as unknown as ReturnType<typeof vi.fn>,
  prefetch: null as unknown as ReturnType<typeof vi.fn>,
  actions: null as Record<string, unknown> | null,
  pill: null as Record<string, unknown> | null,
}));

vi.mock('react-native', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useWindowDimensions: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }) }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));
vi.mock('../../lib/useFlag', () => ({ useFlag: (k: string) => state.flags[k] }));
vi.mock('../../lib/auth', () => ({ useSession: () => ({ session: state.uid ? { user: { id: state.uid } } : null }) }));
vi.mock('../../lib/city', () => ({ useCity: () => ({ city: { id: 'hanoi' } }) }));
vi.mock('../../lib/save', () => ({ useSaveActions: () => ({ save: state.save, askToSignIn: state.askToSignIn }) }));
vi.mock('../../lib/ago', () => ({ dayLabel: (day: string) => `on ${day}` }));
vi.mock('../../lib/localized', () => ({ localized: (p: Record<string, string>, field: string) => p[`${field}_en`] ?? '' }));
vi.mock('../../lib/data', () => ({
  coverOf: (p: { cover?: string }) => (p.cover ? { photo_uri: p.cover } : null),
  // Asked (the default), it sends the question and answers with what
  // comes back; told not to ask, it answers with what is already held.
  usePlaceGlance: (slug: string | null, reader: string | null, ask = true) => {
    if (slug && ask) state.asked.push(`${slug}@${reader}`);
    return { data: slug ? ((ask ? state.glance[slug] : state.held[slug]) ?? null) : null };
  },
}));
vi.mock('expo-image', async () => {
  const R = await import('react');
  const Image = (p: { source: { uri: string } }) => R.createElement('img', { src: p.source.uri, alt: '' });
  Image.prefetch = (...a: unknown[]) => state.prefetch(...a);
  return { Image };
});
vi.mock('../../components/ui', async () => {
  const R = await import('react');
  return {
    useReducedMotion: () => state.still,
    PressableScale: (p: { onPress: () => void; accessibilityLabel?: string; accessibilityState?: { expanded?: boolean }; testID?: string; children?: React.ReactNode }) =>
      R.createElement('button', { type: 'button', onClick: p.onPress, 'aria-label': p.accessibilityLabel, 'aria-expanded': p.accessibilityState?.expanded, 'data-testid': p.testID }, p.children),
  };
});
vi.mock('../../components/ui/glyph', async () => {
  const R = await import('react');
  return { ICON: { text: 15, meta: 13 }, Glyph: (p: { name: string }) => R.createElement('i', { 'data-glyph': p.name }) };
});
vi.mock('../../components/ui/surfaces', async () => {
  const R = await import('react');
  return { Avatar: (p: { url?: string | null }) => R.createElement('i', { 'data-testid': 'avatar', 'data-url': p.url ?? '' }) };
});
vi.mock('../placeDetail/Actions', async () => {
  const R = await import('react');
  return {
    PlaceActions: (p: { onSave: () => void; checkin?: React.ReactNode }) => {
      state.actions = p as unknown as Record<string, unknown>;
      return R.createElement('div', { 'data-testid': 'pill' }, p.checkin, R.createElement('button', { type: 'button', 'data-testid': 'pill-save', onClick: p.onSave }));
    },
  };
});
vi.mock('../placeDetail/CheckinPill', async () => {
  const R = await import('react');
  return { CheckinPill: (p: Record<string, unknown>) => { state.pill = p; return R.createElement('span', { 'data-testid': 'pill-checkin' }); } };
});

import { MapSheetCard, pullOf, SETTLE_MS, SHEET_SHARE, useMapSheet, wantsPull, type MapSheetState } from './MapSheet';

const DOM = { slug: 'dom', name_en: 'Đôm', desc_en: 'A small café in a courtyard.', city_id: 'hanoi', cover: 'https://x/cover.jpg' } as unknown as Place;
const photo = (n: number) => ({ id: `p${n}`, photo_uri: `https://x/${n}.jpg` });
const visit = (id: string, handle: string, note: string) => ({ id, user_id: `u-${handle}`, handle, full_name: handle, avatar_url: `https://x/${handle}.jpg`, day: '2026-12-02', note });
const glanceOf = (over: Partial<PlaceGlance> = {}): PlaceGlance => ({ photos: [photo(2), photo(3), photo(4)], photoCount: 10, visits: [], count: 0, ...over });

const sheetOf = (over: Partial<MapSheetState> = {}): MapSheetState => ({ on: true, up: false, setUp: vi.fn(), height: 440, rise: 0, ...over });
const show = (sheet: MapSheetState, props: Partial<React.ComponentProps<typeof MapSheetCard>> = {}) => {
  const onOpen = vi.fn();
  const view = render(
    <MapSheetCard sheet={sheet} place={DOM} active onOpen={onOpen} {...props}>
      <span data-testid="card">the card</span>
    </MapSheetCard>,
  );
  return { onOpen, ...view };
};
const rest = () => act(async () => { vi.advanceTimersByTime(SETTLE_MS); });
const asked = () => state.asked;

beforeEach(() => {
  vi.useFakeTimers();
  state.flags = { map_sheet: true, place_checkin: true };
  state.still = false; state.uid = 'u1';
  state.asked = []; state.glance = {}; state.held = {}; state.actions = null; state.pill = null;
  state.save = vi.fn(); state.askToSignIn = vi.fn(); state.prefetch = vi.fn(() => Promise.resolve(true));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('what counts as a pull', () => {
  it('is up or down past the jitter, and not the deck’s sideways swipe', () => {
    expect(wantsPull({ dx: 0, dy: -20 })).toBe(true);
    expect(wantsPull({ dx: 0, dy: 20 })).toBe(true);
    expect(wantsPull({ dx: 0, dy: -6 })).toBe(false);       // a press that wobbled
    expect(wantsPull({ dx: 0, dy: -7 })).toBe(true);
    expect(wantsPull({ dx: 20, dy: -20 })).toBe(false);     // diagonal
    expect(wantsPull({ dx: 10, dy: -16 })).toBe(true);
    expect(wantsPull({ dx: 60, dy: 4 })).toBe(false);       // the deck's
  });

  it('lets go up, down, or nowhere', () => {
    // Twelve points, from 24: the owner's first try of it (10 Dec 2026).
    expect([pullOf({ dy: -12 }), pullOf({ dy: -11 }), pullOf({ dy: 12 }), pullOf({ dy: 11 }), pullOf({ dy: 0 })])
      .toEqual(['up', null, 'down', null, null]);
  });
});

describe('one sheet a map', () => {
  it('is down to begin with, rises to its share of the window, and says what the map must clear', () => {
    const ease = vi.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => {});
    const { result } = renderHook(() => useMapSheet());
    const height = Math.round(844 * SHEET_SHARE);
    expect(result.current).toMatchObject({ on: true, up: false, height, rise: 0 });
    act(() => result.current.setUp(true));
    // What the sheet adds to the card, and 24 of clear map over it for the pin.
    expect(result.current).toMatchObject({ up: true, rise: height - 108 + 24 });
    expect(ease).toHaveBeenCalledTimes(1);
    act(() => result.current.setUp(false));
    expect(result.current).toMatchObject({ up: false, rise: 0 });
  });

  it('moves without easing for a reader who asked for less motion', () => {
    state.still = true;
    const ease = vi.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => {});
    const { result } = renderHook(() => useMapSheet());
    act(() => result.current.setUp(true));
    expect(result.current.up).toBe(true);
    expect(ease).not.toHaveBeenCalled();
  });

  it('is never up while the switch is off', () => {
    state.flags.map_sheet = false;
    vi.spyOn(LayoutAnimation, 'configureNext').mockImplementation(() => {});
    const { result } = renderHook(() => useMapSheet());
    act(() => result.current.setUp(true));
    expect(result.current).toMatchObject({ on: false, up: false, rise: 0 });
  });
});

describe('down: the card in its shell', () => {
  it('is the card under a handle that offers more, and asks about nothing', async () => {
    show(sheetOf());
    await rest();
    expect(screen.getByTestId('card')).toBeTruthy();
    const handle = screen.getByTestId('map-sheet-handle');
    expect(handle.getAttribute('aria-label')).toBe('Show more about this place');
    expect(handle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('map-sheet-body')).toBeNull();
    expect(screen.queryByTestId('pill')).toBeNull();
    expect(state.asked).toEqual([]);
    expect(screen.getByTestId('map-sheet').style.height).toBe('');
  });

  it('goes up on a press of the handle, and down on another', () => {
    const down = sheetOf();
    const first = show(down);
    fireEvent.click(screen.getByTestId('map-sheet-handle'));
    expect(down.setUp).toHaveBeenCalledExactlyOnceWith(true);
    first.unmount();
    const up = sheetOf({ up: true });
    show(up);
    expect(screen.getByTestId('map-sheet-handle').getAttribute('aria-label')).toBe('Show less');
    fireEvent.click(screen.getByTestId('map-sheet-handle'));
    expect(up.setUp).toHaveBeenCalledExactlyOnceWith(false);
  });

  // A bump on the card's top edge (owner, 10 Dec 2026): only the half
  // above the edge shows, and the chevron says which way a press goes.
  it('wears a chevron that points where a press would take it — up to open, down to close', () => {
    const first = show(sheetOf());
    const tab = () => screen.getByTestId('map-sheet-handle');
    expect(tab().querySelector('[data-glyph]')!.getAttribute('data-glyph')).toBe('chevron-up');
    first.unmount();
    show(sheetOf({ up: true }));
    expect(tab().querySelector('[data-glyph]')!.getAttribute('data-glyph')).toBe('chevron-down');
  });

  it('draws the bump under the card, so its lower half is the card’s, and takes the card’s edge out from under it', () => {
    show(sheetOf());
    const room = screen.getByTestId('map-sheet').parentElement!;
    expect(getComputedStyle(room).paddingTop).toBe('14px');
    const order = [...room.querySelectorAll('[data-testid]')].map((el) => el.getAttribute('data-testid'))
      .filter((id) => ['map-sheet-bump', 'map-sheet', 'map-sheet-patch', 'map-sheet-handle'].includes(id!));
    // Later is drawn over earlier: the shell over the bump, the patch and the press over the shell.
    expect(order).toEqual(['map-sheet-bump', 'map-sheet', 'map-sheet-patch', 'map-sheet-handle']);
    const bump = getComputedStyle(screen.getByTestId('map-sheet-bump'));
    expect([bump.width, bump.height, bump.borderTopLeftRadius]).toEqual(['56px', '28px', '14px']);
    // The patch stands on the shell's top edge, inside the bump's sides.
    const patch = getComputedStyle(screen.getByTestId('map-sheet-patch'));
    expect([patch.marginTop, patch.width]).toEqual(['13.5px', '54px']);
    expect(patch.backgroundColor).toBe(bump.backgroundColor);
  });
});

describe('the pull on the head', () => {
  const g = (dy: number, dx = 0) => ({ dx, dy }) as PanResponderGestureState;
  const ev = {} as Parameters<NonNullable<PanResponderCallbacks['onPanResponderRelease']>>[0];
  const pulls = () => {
    const create = vi.spyOn(PanResponder, 'create');
    return () => create.mock.calls.at(-1)![0];
  };

  it('takes a vertical drag and leaves a sideways one to the deck', () => {
    const cb = pulls();
    show(sheetOf());
    // Asked for first, before the card's press and the deck's scroll.
    expect(cb().onMoveShouldSetPanResponderCapture!(ev, g(-30))).toBe(true);
    expect(cb().onMoveShouldSetPanResponderCapture!(ev, g(-4, 40))).toBe(false);
    expect(cb().onMoveShouldSetPanResponder).toBeUndefined();
  });

  it('pulls a card up and not down, a sheet down and not up, and a short pull nowhere', () => {
    const cb = pulls();
    const down = sheetOf();
    const first = show(down);
    cb().onPanResponderRelease!(ev, g(40));
    cb().onPanResponderRelease!(ev, g(-10));
    cb().onPanResponderRelease!(ev, g(-11));
    expect(down.setUp).not.toHaveBeenCalled();
    cb().onPanResponderRelease!(ev, g(-40));
    expect(down.setUp).toHaveBeenCalledExactlyOnceWith(true);
    // The same responder, on the render that is up: it reads what is so now.
    const up = sheetOf({ up: true });
    first.rerender(<MapSheetCard sheet={up} place={DOM} active onOpen={() => {}}><span>the card</span></MapSheetCard>);
    cb().onPanResponderRelease!(ev, g(-40));
    expect(up.setUp).not.toHaveBeenCalled();
    cb().onPanResponderRelease!(ev, g(40));
    expect(up.setUp).toHaveBeenCalledExactlyOnceWith(false);
  });
});

describe('up: the sheet', () => {
  const up = () => sheetOf({ up: true });

  it('stands at the sheet’s height, with blank tiles and the pill at once — and asks only once the deck has rested', async () => {
    show(up(), { beside: ['pho', 'omu'] });
    expect(screen.getByTestId('map-sheet').style.height).toBe('440px');
    expect(screen.queryByTestId('map-sheet-none')).toBeNull();
    expect(screen.getByTestId('map-sheet-tiles').querySelectorAll('img')).toHaveLength(0);
    expect(screen.getByTestId('map-sheet-desc').textContent).toBe('A small café in a courtyard.');
    expect(screen.getByTestId('pill')).toBeTruthy();
    expect(asked()).toEqual([]);
    await rest();
    // The place, and the places a swipe either way would land on.
    expect([...new Set(asked())]).toEqual(['dom@u1', 'pho@u1', 'omu@u1']);
  });

  // The owner's recording, 10 Dec 2026: most of a second of white sheet
  // after each swipe, a quarter of it waiting to read what was held.
  it('draws what is already held for the place at once, before it has rested or asked', () => {
    state.held.dom = glanceOf({ visits: [visit('k1', 'trang', 'Cửa chớp xanh.')], count: 1 });
    show(up());
    expect(screen.getByTestId('map-sheet-tiles').querySelectorAll('img')).toHaveLength(3);
    expect(screen.getByTestId('map-sheet-guests').textContent).toContain('Cửa chớp xanh.');
    expect(asked()).toEqual([]);
  });

  it('asks about nobody for a reader who flicked past before it rested', async () => {
    const view = show(up());
    await act(async () => { vi.advanceTimersByTime(SETTLE_MS - 1); });
    view.unmount();
    await rest();
    expect(asked()).toEqual([]);
  });

  it('asks as a guest for a guest', async () => {
    state.uid = null;
    show(up());
    await rest();
    expect(asked()).toContain('dom@null');
  });

  it('draws the three after the cover and says how many more — the cover and the three not among them', async () => {
    state.glance.dom = glanceOf();
    const { onOpen } = show(up());
    await rest();
    expect([...screen.getByTestId('map-sheet-tiles').querySelectorAll('img')].map((i) => i.getAttribute('src')))
      .toEqual(['https://x/2.jpg', 'https://x/3.jpg', 'https://x/4.jpg']);
    expect(screen.getByTestId('map-sheet-more').textContent).toBe('+6');
    expect(screen.getByTestId('map-sheet-tile-2').getAttribute('aria-label')).toBe('Photo, and 6 more');
    expect(screen.getByTestId('map-sheet-tile-0').getAttribute('aria-label')).toBe('Photo');
    fireEvent.click(screen.getByTestId('map-sheet-tile-1'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('says no more when there are none, and leaves a tile blank for a place with two', async () => {
    state.glance.dom = glanceOf({ photos: [photo(2), photo(3)], photoCount: 3 });
    show(up());
    await rest();
    expect(screen.getByTestId('map-sheet-tiles').querySelectorAll('img')).toHaveLength(2);
    expect(screen.queryByTestId('map-sheet-more')).toBeNull();
    expect(screen.queryByTestId('map-sheet-tile-2')).toBeNull();
  });

  it('has no row of tiles for a place with only its cover', async () => {
    state.glance.dom = glanceOf({ photos: [], photoCount: 1 });
    show(up());
    await rest();
    expect(screen.queryByTestId('map-sheet-tiles')).toBeNull();
  });

  it('gives a place nobody has written about taller tiles and four lines of its own words', async () => {
    state.glance.dom = glanceOf();
    show(up());
    await rest();
    const tile = screen.getByTestId('map-sheet-tile-0').parentElement!;
    expect(getComputedStyle(tile).aspectRatio).toBe('0.82');
    expect(screen.queryByTestId('map-sheet-guests')).toBeNull();
    expect(screen.getByTestId('map-sheet-none').textContent).toBe('No check-ins here yet.');
    expect(getComputedStyle(screen.getByTestId('map-sheet-desc')).getPropertyValue('-webkit-line-clamp')).toBe('4');
  });

  it('draws the newest guests’ words under how many have been, and gives the place’s own words two lines', async () => {
    state.glance.dom = glanceOf({ visits: [visit('k1', 'trang', 'Cửa chớp xanh.'), visit('k2', 'phuong', 'Nên thử đôm ú.')], count: 5 });
    show(up());
    await rest();
    const guests = screen.getByTestId('map-sheet-guests');
    expect(guests.textContent).toBe('Check-ins · 5trang  on 2026-12-02Cửa chớp xanh.phuong  on 2026-12-02Nên thử đôm ú.');
    expect([...guests.querySelectorAll('[data-testid="avatar"]')].map((a) => a.getAttribute('data-url'))).toEqual(['https://x/trang.jpg', 'https://x/phuong.jpg']);
    expect(getComputedStyle(screen.getByTestId('map-sheet-tile-0').parentElement!).aspectRatio).toBe('1');
    expect(getComputedStyle(screen.getByTestId('map-sheet-desc')).getPropertyValue('-webkit-line-clamp')).toBe('2');
  });

  it('keeps the count and says nothing more where people have been and this reader may read none of it', async () => {
    state.glance.dom = glanceOf({ count: 3 });
    show(up());
    await rest();
    expect(screen.getByTestId('map-sheet-guests').textContent).toBe('Check-ins · 3');
    expect(screen.queryByTestId('map-sheet-none')).toBeNull();
  });

  it('has no line for words a place does not have', async () => {
    state.glance.dom = glanceOf();
    show(up(), { place: { ...DOM, desc_en: '' } as unknown as Place });
    await rest();
    expect(screen.queryByTestId('map-sheet-desc')).toBeNull();
  });

  it('fetches the photographs of the places either side ahead, and nothing when there is nobody beside', async () => {
    state.glance.pho = glanceOf({ photos: [photo(5)] });
    state.glance.omu = glanceOf({ photos: [photo(7), photo(8)] });
    const first = show(up(), { beside: ['pho', 'omu'] });
    await rest();
    expect(state.prefetch).toHaveBeenLastCalledWith(['https://x/5.jpg', 'https://x/7.jpg', 'https://x/8.jpg'], 'memory-disk');
    first.unmount();
    state.prefetch.mockClear(); state.asked = [];
    show(up());
    await rest();
    expect([...new Set(asked())]).toEqual(['dom@u1']);
    expect(state.prefetch).not.toHaveBeenCalled();
  });

  it('does not mind a photograph that will not fetch ahead', async () => {
    state.prefetch = vi.fn(() => Promise.reject(new Error('offline')));
    state.glance.omu = glanceOf();
    show(up(), { beside: [null, 'omu'] });
    await rest();
    expect(state.prefetch).toHaveBeenCalled();
  });

  it('hands the place page’s pill the place, its save, and its own check-in button', async () => {
    show(up());
    expect(state.actions).toMatchObject({ place: DOM });
    expect(state.pill).toMatchObject({ place: DOM, name: 'Đôm', cover: 'https://x/cover.jpg', cityId: 'hanoi', askToSignIn: state.askToSignIn });
    fireEvent.click(screen.getByTestId('pill-save'));
    expect(state.save).toHaveBeenCalledExactlyOnceWith(DOM);
  });

  it('files a visit under the city on screen for a place that names none, and has no cover to hand over where there is none', () => {
    show(up(), { place: { slug: 'bare', name_en: 'Bare' } as unknown as Place });
    expect(state.pill).toMatchObject({ cover: null, cityId: 'hanoi' });
  });

  it('has no check-in in the pill while check-in is switched off', () => {
    state.flags.place_checkin = false;
    show(up());
    expect(screen.queryByTestId('pill-checkin')).toBeNull();
    expect(screen.getByTestId('pill')).toBeTruthy();
  });

  it('gives a place beside the one at rest its words, its pill and what is held for it — and has it ask nothing', async () => {
    state.held.dom = glanceOf();
    show(up(), { active: false, beside: ['pho', 'omu'] });
    await rest();
    expect(screen.getByTestId('map-sheet').style.height).toBe('440px');
    expect(screen.getByTestId('map-sheet-desc').textContent).toBe('A small café in a courtyard.');
    expect(screen.getByTestId('pill')).toBeTruthy();
    expect(screen.getByTestId('map-sheet-tiles').querySelectorAll('img')).toHaveLength(3);
    expect(asked()).toEqual([]);
    expect(state.prefetch).not.toHaveBeenCalled();
  });

  it('starts its rest when the deck comes to it, and stops asking when the deck leaves', async () => {
    const sheet = up();
    const card = (active: boolean) => <MapSheetCard sheet={sheet} place={DOM} active={active} onOpen={() => {}}><span>the card</span></MapSheetCard>;
    const view = render(card(false));
    await rest();
    expect(asked()).toEqual([]);
    view.rerender(card(true));
    expect(asked()).toEqual([]);
    await rest();
    expect(asked()).toContain('dom@u1');
    state.asked = [];
    view.rerender(card(false));
    await rest();
    expect(asked()).toEqual([]);
  });

  it('starts again for the next place: its own rest, its own answer', async () => {
    state.glance.dom = glanceOf();
    const view = show(up());
    await rest();
    expect(screen.getByTestId('map-sheet-tiles').querySelectorAll('img')).toHaveLength(3);
    state.asked = [];
    view.rerender(
      <MapSheetCard sheet={up()} place={{ ...DOM, slug: 'omu' } as unknown as Place} active onOpen={() => {}}><span>the card</span></MapSheetCard>,
    );
    expect(asked()).toEqual([]);
    await rest();
    expect(asked()).toContain('omu@u1');
  });
});
