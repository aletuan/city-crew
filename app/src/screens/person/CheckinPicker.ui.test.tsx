// @vitest-environment jsdom
//
// The sheet your own page's Check in opens (owner, 1 Dec 2026 —
// docs/profile-create-plan.md, N2): where you have been and what you
// saved before a word is typed, the catalog's hits after, and one press
// on a row is the answer.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '../../uitest/render';
import type { Place } from '../../lib/data';
import { CheckinPicker } from './CheckinPicker';

const lang = vi.hoisted(() => ({ now: 'en' as 'en' | 'vi' }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: lang.now, t: (en: string, viText: string) => (lang.now === 'vi' ? viText : en) }) }));
vi.mock('../../lib/theme', () => ({ useScheme: () => ({ scheme: 'light' }) }));
const state = vi.hoisted(() => ({
  places: [] as unknown[],
  visits: [] as { place_slug: string; at: string }[],
  saved: new Set<string>(),
  savedAsked: [] as boolean[],
}));
vi.mock('../../lib/catalog', () => ({ usePlaces: () => ({ data: state.places }), useSearchTerms: () => ({}) }));
vi.mock('../../lib/checkins', () => ({ useMyCheckins: () => ({ data: state.visits }) }));
vi.mock('../../lib/save', () => ({ useSavedSlugs: (on: boolean) => { state.savedAsked.push(on); return on ? state.saved : new Set(); } }));
vi.mock('../../lib/city', () => ({ useCity: () => ({ city: null }) }));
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
  state.savedAsked = [];
  near.state = 'none'; near.at = null; near.allow.mockClear(); near.asked = [];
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

    it('lists the nearest within 300 m first, each with how far, over the other shelves', () => {
      state.places = [n('two', 2), n('one', 1), n('four', 4), PHO];
      state.saved = new Set(['pho', 'one']);
      found();
      show();
      const shelf = screen.getByTestId('checkin-picker-near');
      expect(shelf.textContent).toContain('Near you');
      expect(rowsIn(shelf)).toEqual(['checkin-pick-one', 'checkin-pick-two']);
      expect(screen.getByTestId('checkin-pick-one').textContent).toContain('100 m');
      expect(screen.getByTestId('checkin-pick-two').textContent).toContain('200 m');
      // Once on the sheet: the saved one that is near is not drawn again.
      expect(rowsIn(screen.getByTestId('checkin-picker-list'))).toEqual(['checkin-pick-one', 'checkin-pick-two', 'checkin-pick-pho']);
      expect(screen.getByTestId('checkin-pick-pho').textContent).not.toMatch(/\d m/);
    });

    it('holds five, and offers the rest out to 500 m on a press', () => {
      state.places = [0.2, 0.4, 0.6, 0.8, 1, 1.2, 3.5, 4.4, 6].map((k, i) => n(`p${i}`, k));
      found();
      show();
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toHaveLength(5);
      fireEvent.click(screen.getByTestId('checkin-picker-more'));
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((slug) => `checkin-pick-${slug}`));
      expect(screen.queryByTestId('checkin-picker-more')).toBeNull();
    });

    it('offers no more when there is no more within 500 m', () => {
      state.places = [n('one', 1), n('beyond', 6)];
      found();
      show();
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toEqual(['checkin-pick-one']);
      expect(screen.queryByTestId('checkin-picker-more')).toBeNull();
    });

    it('says so when nothing is within 300 m, and still offers what is within 500', () => {
      state.places = [n('four', 4)];
      found();
      show();
      expect(screen.getByTestId('checkin-picker-nowhere').textContent).toBe('No place in City Crew within 300 m of you.');
      expect(screen.queryByTestId('checkin-picker-hint')).toBeNull();
      fireEvent.click(screen.getByTestId('checkin-picker-more'));
      expect(rowsIn(screen.getByTestId('checkin-picker-near'))).toEqual(['checkin-pick-four']);
      expect(screen.queryByTestId('checkin-picker-nowhere')).toBeNull();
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
});
