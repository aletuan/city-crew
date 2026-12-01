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
});
