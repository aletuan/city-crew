// @vitest-environment jsdom
//
// The sheet your own page's Check in opens (owner, 1 Dec 2026 —
// docs/profile-create-plan.md, N2): where you have been and what you
// saved before a word is typed, the catalog's hits after, and one press
// on a row is the answer.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '../../uitest/render';
import type { Place } from '../../lib/data';
import { CheckinPicker } from './CheckinPicker';

// A phone's height, which the test's window does not have.
vi.mock('react-native', async (orig) => ({
  ...(await orig<typeof import('react-native')>()),
  useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
}));

const lang = vi.hoisted(() => ({ now: 'en' as 'en' | 'vi' }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: lang.now, t: (en: string, viText: string) => (lang.now === 'vi' ? viText : en) }) }));
vi.mock('../../lib/theme', () => ({ useScheme: () => ({ scheme: 'light' }) }));
const state = vi.hoisted(() => ({
  places: [] as unknown[],
  visits: [] as { place_slug: string; at: string }[],
  saved: new Set<string>(),
  savedAsked: [] as boolean[],
  // Another city's catalog, by its id, and whether it has arrived; the
  // ids the sheet asked a catalog for, and the city it asked Google in.
  elsewhere: {} as Record<string, unknown[]>,
  loaded: true,
  catalogs: [] as (string | null)[],
  googleIn: [] as (string | null)[],
}));
vi.mock('../../lib/catalog', () => ({
  useCatalogIn: (id: string | null) => { state.catalogs.push(id); return { places: { data: id && state.elsewhere[id] ? state.elsewhere[id] : state.places, loaded: state.loaded } }; },
  useSearchTerms: () => ({}),
}));
vi.mock('../../lib/checkins', () => ({ useMyCheckins: () => ({ data: state.visits }) }));
vi.mock('../../lib/save', () => ({ useSavedSlugs: (on: boolean) => { state.savedAsked.push(on); return on ? state.saved : new Set(); } }));
// Explore is on Sài Gòn throughout; Hà Nội is the other city the phone
// can be found in. Centres and radii as the desk has them.
const CITIES = vi.hoisted(() => [
  { id: 'hcmc', tz: 'Asia/Ho_Chi_Minh', center_lat: 10.7769, center_lng: 106.7009, radius_km: 25 },
  { id: 'hanoi', tz: 'Asia/Ho_Chi_Minh', center_lat: 21.0285, center_lng: 105.8542, radius_km: 25 },
]);
vi.mock('../../lib/city', () => ({ useCity: () => ({ city: CITIES[0], cities: CITIES }) }));
// The keyboard's height over the screen's foot — `useRide`'s number.
const keys = vi.hoisted(() => ({ lift: 0 }));
vi.mock('../../components/keyboard', () => ({ useRide: () => ({ lift: keys.lift }) }));
// Google Maps, for a place not here: Search's hook, with its own tests.
type Cand = { place_id: string; name: string; address: string; lat: null; lng: null; rating: null; rating_count: null };
const google = vi.hoisted(() => ({
  results: null as null | Cand[],
  known: {} as Record<string, { state: 'none' } | { state: 'live' | 'mine'; slug?: string }>,
  searching: false,
  adding: null as string | null,
  batch: { running: false, total: 0, done: 0, state: {} as Record<string, string> },
  run: vi.fn((_q: string) => {}),
  addMany: vi.fn(async (_list: Cand[]) => ({ done: 0, skipped: 0, failed: 0, held: 0, made: [] as unknown[] })),
  awayFrom: (_c: Cand) => '',
  clear: vi.fn(),
}));
vi.mock('../../lib/candidates', () => ({ useCandidates: (at?: { id: string } | null) => { state.googleIn.push(at?.id ?? null); return google; } }));
// Where the phone is — `useNearFix` has its own tests; here, what the
// sheet draws for each answer.
const near = vi.hoisted(() => ({
  state: 'none' as 'idle' | 'ask' | 'finding' | 'found' | 'none',
  at: null as { lat: number; lng: number } | null,
  allow: vi.fn(),
  asked: [] as boolean[],
}));
vi.mock('./useNearFix', () => ({ useNearFix: (on: boolean) => { near.asked.push(on); return { state: near.state, at: near.at, allow: near.allow }; } }));

const place = (slug: string, name: string) => ({
  slug, name_en: name, name_vi: name, categories: ['cafes'], place_photos: [], opening_hours: null, rating: null,
}) as unknown as Place;
const OKKIO = place('okkio', 'OKKIO Caffe');
const SLOW = place('slow', 'Café Slow');
const PHO = place('pho', 'Phở Thìn');

const show = (over: Partial<Parameters<typeof CheckinPicker>[0]> = {}) =>
  render(<CheckinPicker visible onClose={() => {}} onPick={() => {}} {...over} />);
const rowsIn = (el: HTMLElement) => [...el.querySelectorAll('[data-testid^="checkin-pick-"]')].map((r) => r.getAttribute('data-testid'));
const type = (text: string) => fireEvent.change(screen.getByTestId('checkin-picker-input'), { target: { value: text } });

beforeEach(() => {
  lang.now = 'en';
  state.places = [OKKIO, SLOW, PHO];
  state.visits = [];
  state.saved = new Set();
  state.elsewhere = {}; state.loaded = true; state.catalogs = []; state.googleIn = [];
  state.savedAsked = [];
  near.state = 'none'; near.at = null; near.allow.mockClear(); near.asked = [];
  keys.lift = 0;
  google.results = null; google.known = {}; google.searching = false; google.adding = null;
  google.batch = { running: false, total: 0, done: 0, state: {} };
  google.run.mockClear(); google.addMany.mockReset().mockResolvedValue({ done: 0, skipped: 0, failed: 0, held: 0, made: [] }); google.clear.mockClear();
});

describe('CheckinPicker', () => {
  it('is not drawn until it is opened, and asks for nothing saved until then', () => {
    show({ visible: false });
    expect(screen.queryByTestId('checkin-picker-input')).toBeNull();
    expect(state.savedAsked.every((on) => on === false)).toBe(true);
  });

  it('opens on where you have been, then what you saved', () => {
    state.visits = [{ place_slug: 'pho', at: '2026-11-20T10:00:00Z' }];
    state.saved = new Set(['okkio', 'pho']);
    show();
    expect(screen.getByText('Check in')).toBeTruthy();
    expect(rowsIn(screen.getByTestId('checkin-picker-been'))).toEqual(['checkin-pick-pho']);
    expect(screen.getByTestId('checkin-picker-been').textContent).toContain('Been before');
    expect(rowsIn(screen.getByTestId('checkin-picker-saved'))).toEqual(['checkin-pick-okkio']);
    expect(screen.getByTestId('checkin-picker-saved').textContent).toContain('Saved');
    expect(screen.queryByTestId('checkin-picker-hint')).toBeNull();
    expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual(['checkin-pick-pho', 'checkin-pick-okkio']);
  });

  it('draws neither heading over an empty shelf', () => {
    state.saved = new Set(['slow']);
    show();
    expect(screen.queryByTestId('checkin-picker-been')).toBeNull();
    expect(rowsIn(screen.getByTestId('checkin-picker-saved'))).toEqual(['checkin-pick-slow']);
  });

  it('says to type a name to somebody with neither', () => {
    show();
    expect(screen.getByTestId('checkin-picker-hint').textContent).toBe('Type a place’s name to find it.');
    expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual([]);
  });

  it('answers a name typed with the places that carry it, in place of the shelves', async () => {
    state.saved = new Set(['okkio']);
    show();
    type('cafe slow');
    await waitFor(() => expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual(['checkin-pick-slow']));
    expect(screen.queryByTestId('checkin-picker-saved')).toBeNull();
    expect(screen.queryByTestId('checkin-picker-none')).toBeNull();
  });

  it('says so when no place has the name', async () => {
    state.saved = new Set(['okkio']);
    show();
    type('zzz');
    await waitFor(() => expect(screen.getByTestId('checkin-picker-none').textContent).toBe('No place by that name here yet.'));
    expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual([]);
  });

  it('hands over the place whose row is pressed, and forgets what was typed', async () => {
    const onPick = vi.fn();
    show({ onPick });
    type('okkio');
    await waitFor(() => expect(screen.getByTestId('checkin-pick-okkio')).toBeTruthy());
    fireEvent.click(screen.getByTestId('checkin-pick-okkio').firstElementChild as Element);
    expect(onPick).toHaveBeenCalledWith(OKKIO);
    expect((screen.getByTestId('checkin-picker-input') as HTMLInputElement).value).toBe('');
  });

  it('closes by its ✕, forgetting what was typed', () => {
    const onClose = vi.fn();
    show({ onClose });
    type('okk');
    fireEvent.click(screen.getByTestId('checkin-picker-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect((screen.getByTestId('checkin-picker-input') as HTMLInputElement).value).toBe('');
  });

  it('speaks the reader’s language', () => {
    lang.now = 'vi';
    state.visits = [{ place_slug: 'pho', at: '2026-11-20T10:00:00Z' }];
    show();
    expect(screen.getByTestId('checkin-picker-been').textContent).toContain('Đã từng đến');
    expect((screen.getByTestId('checkin-picker-input') as HTMLInputElement).placeholder).toBe('Tìm quán theo tên');
  });

  // 0.001 of latitude is 111 m: `n(slug, k)` stands k × 111 m north.
  describe('near you', () => {
    const HERE = { lat: 10.78, lng: 106.7 };
    const n = (slug: string, k: number) => ({ ...place(slug, slug), lat: HERE.lat + k * 0.001, lng: HERE.lng }) as Place;
    const found = () => { near.state = 'found'; near.at = HERE; };

    it('reads where the phone is only while it is up', () => {
      show({ visible: false });
      expect(near.asked.every((on) => on === false)).toBe(true);
      show();
      expect(near.asked.at(-1)).toBe(true);
    });

    it('lists the nearest first, each with how far, over the other shelves', () => {
      state.places = [n('two', 2), n('one', 1), n('nine', 9), n('beyond', 19), PHO];
      state.saved = new Set(['pho', 'one']);
      found();
      show();
      const shelf = screen.getByTestId('checkin-picker-near');
      expect(shelf.textContent).toContain('Near you');
      // Within 2 km: the one 2.1 km off is not near.
      expect(rowsIn(shelf)).toEqual(['checkin-pick-one', 'checkin-pick-two', 'checkin-pick-nine']);
      expect(screen.getByTestId('checkin-pick-one').textContent).toContain('100 m');
      expect(screen.getByTestId('checkin-pick-two').textContent).toContain('200 m');
      expect(screen.getByTestId('checkin-pick-nine').textContent).toContain('1 km');
      // Once on the sheet: the saved one that is near is not drawn again.
      expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual(['checkin-pick-one', 'checkin-pick-two', 'checkin-pick-nine', 'checkin-pick-pho']);
      expect(screen.getByTestId('checkin-pick-pho').textContent).not.toMatch(/\d k?m/);
    });

    it('holds five, and offers the rest of what is within 2 km on a press', () => {
      state.places = [0.2, 0.4, 0.6, 0.8, 1, 1.2, 3.5, 4.4, 19].map((k, i) => n(`p${i}`, k));
      found();
      show();
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toHaveLength(5);
      fireEvent.click(screen.getByTestId('checkin-picker-more'));
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((slug) => `checkin-pick-${slug}`));
      expect(screen.queryByTestId('checkin-picker-more')).toBeNull();
    });

    it('offers no more when the five are all there is', () => {
      state.places = [n('one', 1), n('beyond', 19)];
      found();
      show();
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toEqual(['checkin-pick-one']);
      expect(screen.queryByTestId('checkin-picker-more')).toBeNull();
    });

    it('says so when nothing is within 2 km', () => {
      state.places = [n('beyond', 19)];
      found();
      show();
      expect(screen.getByTestId('checkin-picker-nowhere').textContent).toBe('No place in City Crew within 2 km of you.');
      expect(screen.queryByTestId('checkin-picker-hint')).toBeNull();
      expect(screen.queryByTestId('checkin-picker-more')).toBeNull();
    });

    it('goes back to five the next time, after a pick and after a close', () => {
      state.places = [0.2, 0.4, 0.6, 0.8, 1, 1.2, 3.5].map((k, i) => n(`p${i}`, k));
      found();
      show();
      fireEvent.click(screen.getByTestId('checkin-picker-more'));
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toHaveLength(7);
      fireEvent.click(screen.getByTestId('checkin-pick-p0').firstElementChild as Element);
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toHaveLength(5);
      fireEvent.click(screen.getByTestId('checkin-picker-more'));
      fireEvent.click(screen.getByTestId('checkin-picker-close'));
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toHaveLength(5);
    });

    // Offered, not asked: the system's question comes from this press.
    it('offers it as a row where location is not allowed yet, and asks on the press', () => {
      near.state = 'ask';
      show();
      const row = screen.getByTestId('checkin-picker-allow');
      expect(row.textContent).toContain('Places near you');
      expect(row.textContent).toContain('Your location is used on this phone only');
      expect(screen.queryByTestId('checkin-picker-hint')).toBeNull();
      expect(near.allow).not.toHaveBeenCalled();
      fireEvent.click(row);
      expect(near.allow).toHaveBeenCalledTimes(1);
    });

    it('says it is looking while it is, with the shelves under it', () => {
      near.state = 'finding';
      state.saved = new Set(['slow']);
      show();
      expect(screen.getByTestId('checkin-picker-finding').textContent).toBe('Finding where you are…');
      expect(screen.queryByTestId('checkin-picker-near')).toBeNull();
      expect(rowsIn(screen.getByTestId('checkin-picker-saved'))).toEqual(['checkin-pick-slow']);
    });

    it('draws none of it for a name typed', async () => {
      state.places = [n('one', 1), SLOW];
      found();
      show();
      type('slow');
      await waitFor(() => expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual(['checkin-pick-slow']));
      expect(screen.queryByTestId('checkin-picker-near')).toBeNull();
    });

    it('draws nothing for it when refused, and the sheet is as it was', () => {
      state.places = [n('one', 1)];
      near.state = 'none';
      show();
      for (const id of ['checkin-picker-near', 'checkin-picker-allow', 'checkin-picker-finding']) expect(screen.queryByTestId(id)).toBeNull();
      expect(screen.getByTestId('checkin-picker-hint')).toBeTruthy();
    });
  });

  // The sheet is at the screen's foot with the field in it: the keyboard
  // came up over all of it (owner's phone, 1 Dec 2026).
  describe('with the keyboard up', () => {
    const panel = () => getComputedStyle(screen.getByTestId('checkin-picker'));
    const SCREEN = 852;
    const tallest = Math.round(SCREEN * 0.88);
    it('stands on the keyboard, and is only as tall as what is left above it', () => {
      keys.lift = 300;
      show();
      expect(panel().bottom).toBe('300px');
      expect(panel().maxHeight).toBe(`${tallest - 300}px`);
    });

    it('stands at the screen’s foot without one', () => {
      show();
      expect(panel().bottom).toBe('0px');
      expect(panel().maxHeight).toBe(`${tallest}px`);
    });
  });

  // Search's rows carry the page's margin; so does the sheet.
  it('lets the list out to the sheet’s edges, so its rows line up with the field', () => {
    show();
    expect(getComputedStyle(screen.getByTestId('checkin-picker-list')).marginLeft).toBe('-22px');
  });

  describe('a place the app does not hold', () => {
    const cand = (id: string, name: string): Cand => ({ place_id: id, name, address: '12 Hẻm 3, Quận 1', lat: null, lng: null, rating: null, rating_count: null });
    const typed = async (text: string) => { type(text); await waitFor(() => expect(screen.getByText(`Add “${text}”`)).toBeTruthy()); };

    it('offers to ask Google Maps under the answer to a name, found or not, and asks only on the press', async () => {
      show();
      await typed('zzz');
      expect(screen.getByTestId('checkin-picker-none')).toBeTruthy();
      expect(screen.getByText('We look it up on Google Maps')).toBeTruthy();
      expect(google.run).not.toHaveBeenCalled();
      fireEvent.click(screen.getByText('Add “zzz”'));
      expect(google.run).toHaveBeenCalledWith('zzz');
      cleanup();
      show();
      await typed('okkio');
      expect(screen.getByTestId('checkin-pick-okkio')).toBeTruthy();
    });

    it('is not offered before a name is typed', () => {
      show();
      expect(screen.queryByText(/^Add “/)).toBeNull();
    });

    it('adds the one pressed and hands it over, with nothing else said about the name', async () => {
      const made = place('tiem-banh', 'Tiệm bánh trong hẻm');
      google.results = [cand('g1', 'Tiệm bánh trong hẻm'), cand('g2', 'Tiệm bánh khác')];
      google.addMany.mockResolvedValue({ done: 1, skipped: 0, failed: 0, held: 0, made: [made] });
      const onPick = vi.fn();
      show({ onPick });
      type('tiem banh');
      await waitFor(() => expect(screen.getByTestId('checkin-google-g1')).toBeTruthy());
      // Asked already: not "no place by that name", and no second offer.
      expect(screen.queryByTestId('checkin-picker-none')).toBeNull();
      expect(screen.queryByText(/^Add “/)).toBeNull();
      fireEvent.click(within(screen.getByTestId('checkin-google-g1')).getByRole('checkbox'));
      await waitFor(() => expect(onPick).toHaveBeenCalledWith(made));
      expect(google.addMany).toHaveBeenCalledWith([google.results[0]]);
      await waitFor(() => expect(google.clear).toHaveBeenCalled());
    });

    it('stays where it is when the place could not be added', async () => {
      google.results = [cand('g1', 'Tiệm bánh trong hẻm')];
      const onPick = vi.fn();
      show({ onPick });
      type('tiem banh');
      await waitFor(() => expect(screen.getByTestId('checkin-google-g1')).toBeTruthy());
      fireEvent.click(within(screen.getByTestId('checkin-google-g1')).getByRole('checkbox'));
      await waitFor(() => expect(google.addMany).toHaveBeenCalled());
      await act(async () => {});
      expect(onPick).not.toHaveBeenCalled();
    });

    // The catalog has it under a name the words did not find.
    it('checks in at one already here, by the row’s own word, with nothing added', async () => {
      google.results = [cand('g1', 'Okkio Coffee Roasters'), cand('g2', 'Somewhere of mine')];
      google.known = { g1: { state: 'live', slug: 'okkio' }, g2: { state: 'mine', slug: 'my-pending' } };
      const onPick = vi.fn();
      show({ onPick });
      type('roasters');
      await waitFor(() => expect(screen.getByTestId('checkin-google-g1')).toBeTruthy());
      const row = screen.getByTestId('checkin-google-g1');
      expect(row.textContent).toContain('Already on City Crew');
      expect(within(row).queryByText('View')).toBeNull();
      fireEvent.click(within(row).getByText('Check in'));
      expect(onPick).toHaveBeenCalledWith(OKKIO);
      // Yours, not yet in the catalog on screen: its slug and its name.
      type('roasters');
      await waitFor(() => expect(screen.getByTestId('checkin-google-g2')).toBeTruthy());
      fireEvent.click(within(screen.getByTestId('checkin-google-g2')).getByText('Check in'));
      expect(onPick).toHaveBeenLastCalledWith(expect.objectContaining({ slug: 'my-pending', name_en: 'Somewhere of mine', city_id: 'hcmc', place_photos: [] }));
      expect(google.addMany).not.toHaveBeenCalled();
    });

    it('says so when Google Maps has nothing', async () => {
      google.results = [];
      show();
      type('zzz');
      await waitFor(() => expect(screen.getByText('Nothing on Google Maps that is not already here.')).toBeTruthy());
    });

    it('forgets Google’s answer when the words change, on a close and on a pick — and only when there is one', async () => {
      show();
      type('a');
      fireEvent.click(screen.getByTestId('checkin-picker-close'));
      expect(google.clear).not.toHaveBeenCalled();
      cleanup();
      google.results = [cand('g1', 'Tiệm bánh')];
      show();
      // The hook holds an answer here from before the sheet drew, which no
      // launch does; what is counted is from the first key on.
      google.clear.mockClear();
      type('tiem');
      await waitFor(() => expect(google.clear).toHaveBeenCalledTimes(1));
      fireEvent.click(screen.getByTestId('checkin-picker-close'));
      expect(google.clear).toHaveBeenCalledTimes(2);
    });
  });
});

// The sheet answers for the city the phone is in, not the one chosen on
// Explore (owner, 2 Dec 2026): standing in Hà Nội with Explore on Sài
// Gòn, it said there was nothing within 2 km and no place by the name.
describe('the city the sheet answers for', () => {
  const at = (p: Place, lat: number, lng: number) => ({ ...p, lat, lng }) as Place;
  const GIANG = at(place('giang', 'Cà phê Giảng'), 21.0335, 105.8535);
  const HANOI = { lat: 21.0330, lng: 105.8530 };

  it('is the one chosen on Explore until the phone says where it is', () => {
    show();
    expect(state.catalogs.at(-1)).toBe('hcmc');
    // Google is asked in the chosen city by leaving the city out.
    expect(state.googleIn.at(-1)).toBeNull();
  });

  it('is the city the phone stands in: its places near you, by name, and Google asked there', async () => {
    state.elsewhere = { hanoi: [GIANG] };
    near.state = 'found'; near.at = HANOI;
    show();
    expect(state.catalogs.at(-1)).toBe('hanoi');
    expect(state.googleIn.at(-1)).toBe('hanoi');
    expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toEqual(['checkin-pick-giang']);
    expect(screen.queryByTestId('checkin-picker-nowhere')).toBeNull();
    type('giảng');
    await waitFor(() => expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual(['checkin-pick-giang']));
    // And nothing of the chosen city's: its café is not a row here.
    type('okkio');
    await waitFor(() => expect(screen.getByTestId('checkin-picker-none')).toBeTruthy());
  });

  it('keeps looking, and does not say "nothing near", while that city’s catalog is on its way', () => {
    state.elsewhere = { hanoi: [] }; state.loaded = false;
    near.state = 'found'; near.at = HANOI;
    show();
    expect(screen.getByTestId('checkin-picker-finding')).toBeTruthy();
    expect(screen.queryByTestId('checkin-picker-near')).toBeNull();
    expect(screen.queryByTestId('checkin-picker-nowhere')).toBeNull();
  });

  it('stays with the chosen city for a phone outside every city', () => {
    near.state = 'found'; near.at = { lat: 16.0, lng: 108.0 };
    show();
    expect(state.catalogs.at(-1)).toBe('hcmc');
    expect(state.googleIn.at(-1)).toBeNull();
    expect(screen.getByTestId('checkin-picker-nowhere')).toBeTruthy();
  });
});
