// @vitest-environment jsdom
//
// A person's visits as cards: when they are asked for and for whom; what
// a friend's card says and what your own says; the heart, moved on the
// press and put back on a refusal; and the note of your own, edited from
// its card.

import React from 'react';
import { StyleSheet, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, propsWhere, render, screen, waitFor, within } from '../../uitest/render';
import { dotsOf } from '../../uitest/dots';
import type { PersonCheckin } from '../../lib/checkin';
import type { FriendProfile } from '../../lib/data';

const data = vi.hoisted(() => ({
  // A video's cover, as `useVideoPreview` answers it: none, or this.
  cover: null as null | { title: string | null; uri: string; width: number | null; height: number | null },
  fetchPersonCheckins: vi.fn(async (_id: string): Promise<unknown[]> => []),
  likeCheckin: vi.fn(async (_id: string, _on: boolean) => {}),
  saveCheckin: vi.fn(async (_id: string, _said: unknown) => {}),
  submitReport: vi.fn(async (_r: unknown) => {}),
  removeCheckin: vi.fn(async (_id: string) => {}),
  // The sheet's own read of a visit's photos — the hidden ones included.
  fetchCheckinPhotos: vi.fn(async (_id: string): Promise<unknown[]> => []),
  signCheckinPhotos: vi.fn(async (paths: readonly string[]): Promise<Record<string, string>> =>
    Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`]))),
}));
vi.mock('../../lib/data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fetchPersonCheckins: data.fetchPersonCheckins,
  likeCheckin: data.likeCheckin,
  saveCheckin: data.saveCheckin,
  signCheckinPhotos: data.signCheckinPhotos,
  submitReport: data.submitReport,
  removeCheckin: data.removeCheckin,
  fetchCheckinPhotos: data.fetchCheckinPhotos,
  useVideoPreview: () => ({ loaded: true, loading: false, error: null, data: data.cover, loadedAt: null, fromCache: false, reload: () => {} }),
}));
const auth = vi.hoisted(() => ({ me: 'me' as string | null }));
vi.mock('../../lib/auth', () => ({ useSession: () => ({ session: auth.me ? { user: { id: auth.me } } : null }) }));
const mine = vi.hoisted(() => ({ loadedAt: 1 as number | null, reload: vi.fn() }));
vi.mock('../../lib/checkins', () => ({ useMyCheckins: () => ({ data: [], loadedAt: mine.loadedAt, reload: mine.reload }) }));
vi.mock('../../lib/city', () => ({
  useCityList: () => ({ cities: [{ id: 'hanoi', short_en: 'Hanoi', short_vi: 'Hà Nội', short_ja: null }] }),
}));
const flags = vi.hoisted(() => ({ place_checkin: true, checkin_photos: false, checkin_video: false, ready: true }));
vi.mock('../../lib/useFlag', () => ({
  useFlag: (k: string) => (flags as Record<string, boolean>)[k] ?? false,
  useFlagsReady: () => flags.ready,
}));
const i18n = vi.hoisted(() => ({ lang: 'en' }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: i18n.lang, t: (en: string, vi?: string) => (i18n.lang === 'vi' ? vi : en) ?? en }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { cacheKey } from '../../lib/data/cache';
import { HOLD_MS, useVisitCards } from './CheckinAct';
import { forgetSignedPhotos } from '../../components/useSignedPhotos';

const LAN: FriendProfile = { id: 'lan', handle: 'lan', full_name: 'Lan Pham', avatar_url: '' } as FriendProfile;
const ME: FriendProfile = { id: 'me', handle: 'andy', full_name: '', avatar_url: '' } as FriendProfile;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const visit = (id: string, over: Partial<PersonCheckin> = {}): PersonCheckin => ({
  id, place_slug: `slug-${id}`,
  place: { name_en: `Place ${id}`, name_vi: `Quán ${id}`, cover: `https://x/${id}.jpg`, categories: ['cafes'] },
  city_id: 'hanoi', day: today(), note: null, audience: null, likes: 0, liked: false, ...over,
});

const onPlace = vi.fn();
function Page({ me, person, searching = false }: { me: string | null; person: FriendProfile | null; searching?: boolean }) {
  const seen = useVisitCards({ me, person, onPlace });
  return (
    <>
      {seen.holding(searching) ? <Text testID="holding">wait</Text> : null}
      {seen.visits(searching).map(seen.card)}{seen.sheet}
    </>
  );
}
const show = async (me: string | null, person: FriendProfile | null, rows: PersonCheckin[] = [], searching = false) => {
  data.fetchPersonCheckins.mockResolvedValue(rows);
  const r = render(<Page me={me} person={person} searching={searching} />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return r;
};
const cards = () => screen.queryAllByTestId('person-visit');

beforeEach(() => {
  vi.clearAllMocks();
  data.likeCheckin.mockImplementation(async () => {});
  data.saveCheckin.mockImplementation(async () => {});
  flags.place_checkin = true;
  flags.checkin_photos = false;
  flags.ready = true;
  auth.me = 'me';
  forgetSignedPhotos();
  mine.loadedAt = 1;
  i18n.lang = 'en';
});
afterEach(async () => {
  cleanup();
  // What a page kept of its visits must not be the next test's first frame.
  for (const who of ['me', 'someone-else']) {
    for (const page of ['lan', 'me', 'minh']) await AsyncStorage.removeItem(cacheKey('personvisits', page, who));
  }
});

describe('when the visits are asked for', () => {
  it('asks for the person whose page it is, as somebody signed in', async () => {
    await show('me', LAN, [visit('k1')]);
    expect(data.fetchPersonCheckins).toHaveBeenCalledWith('lan');
    expect(cards()).toHaveLength(1);
  });

  it('asks nothing for a guest, before the person is known, or with check-ins switched off', async () => {
    await show(null, LAN, [visit('k1')]);
    cleanup();
    await show('me', null, [visit('k1')]);
    cleanup();
    flags.place_checkin = false;
    await show('me', LAN, [visit('k1')]);
    expect(data.fetchPersonCheckins).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(0);
  });

  it('draws none while the page is searched, having read them all the same', async () => {
    await show('me', LAN, [visit('k1')], true);
    expect(data.fetchPersonCheckins).toHaveBeenCalledTimes(1);
    expect(cards()).toHaveLength(0);
  });

  it('asks again on your own page when your visits were asked again, and not on somebody else’s', async () => {
    const own = await show('me', ME, [visit('k1', { audience: 'private' })]);
    expect(data.fetchPersonCheckins).toHaveBeenCalledTimes(1);
    mine.loadedAt = 2;
    own.rerender(<Page me="me" person={ME} />);
    await waitFor(() => expect(data.fetchPersonCheckins).toHaveBeenCalledTimes(2));
    cleanup();
    data.fetchPersonCheckins.mockClear();

    const theirs = await show('me', LAN, [visit('k1')]);
    mine.loadedAt = 3;
    theirs.rerender(<Page me="me" person={LAN} />);
    await act(async () => { await Promise.resolve(); });
    expect(data.fetchPersonCheckins).toHaveBeenCalledTimes(1);
  });
});

describe('the column waiting for the visits', () => {
  // A read that answers when the test says.
  const pending = () => {
    let answer: (rows: PersonCheckin[]) => void = () => {};
    let fail: (e: Error) => void = () => {};
    data.fetchPersonCheckins.mockImplementation(() => new Promise<unknown[]>((ok, no) => { answer = ok; fail = no; }));
    return { answer: (rows: PersonCheckin[]) => act(async () => { answer(rows); await Promise.resolve(); }), fail: () => act(async () => { fail(new Error('down')); await Promise.resolve(); }) };
  };
  const mount = async (me: string | null, person: FriendProfile | null, searching = false) => {
    const r = render(<Page me={me} person={person} searching={searching} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    return r;
  };
  const holding = () => screen.queryByTestId('holding') !== null;

  it('waits until they answer, then does not', async () => {
    const read = pending();
    await mount('me', LAN);
    expect(holding()).toBe(true);
    await read.answer([visit('k1')]);
    expect(holding()).toBe(false);
    expect(cards()).toHaveLength(1);
  });

  it('stops waiting when the read fails: the lists are still worth drawing', async () => {
    const read = pending();
    await mount('me', LAN);
    await read.fail();
    expect(holding()).toBe(false);
  });

  it('gives up waiting after the hold, and not a moment before', async () => {
    vi.useFakeTimers();
    try {
      pending();
      render(<Page me="me" person={LAN} />);
      expect(HOLD_MS).toBe(1200);
      act(() => { vi.advanceTimersByTime(HOLD_MS - 1); });
      expect(holding()).toBe(true);
      act(() => { vi.advanceTimersByTime(1); });
      expect(holding()).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('waits afresh for the next person’s page', async () => {
    vi.useFakeTimers();
    try {
      pending();
      const r = render(<Page me="me" person={LAN} />);
      act(() => { vi.advanceTimersByTime(HOLD_MS); });
      expect(holding()).toBe(false);
      r.rerender(<Page me="me" person={{ ...LAN, id: 'minh', handle: 'minh' } as FriendProfile} />);
      expect(holding()).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  // Owner, 25 Nov 2026: as the app opens the switches are not known yet,
  // and check-ins may be off only because nothing has said otherwise.
  it('waits while it does not know whether to ask, and stops once it knows', async () => {
    flags.ready = false;
    flags.place_checkin = false;
    pending();
    const r = await mount('me', LAN);
    expect(holding()).toBe(true);
    expect(data.fetchPersonCheckins).not.toHaveBeenCalled();
    // Known, and off: nothing to wait for.
    flags.ready = true;
    r.rerender(<Page me="me" person={LAN} />);
    expect(holding()).toBe(false);
  });

  it('waits on from not knowing to asking, within the one hold', async () => {
    vi.useFakeTimers();
    try {
      flags.ready = false;
      flags.place_checkin = false;
      pending();
      const r = render(<Page me="me" person={LAN} />);
      act(() => { vi.advanceTimersByTime(HOLD_MS - 200); });
      flags.ready = true;
      flags.place_checkin = true;
      r.rerender(<Page me="me" person={LAN} />);
      expect(holding()).toBe(true);
      act(() => { vi.advanceTimersByTime(200); });
      expect(holding()).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('does not wait on unknown switches for a guest, who is asked nothing either way', async () => {
    flags.ready = false;
    pending();
    await mount(null, LAN);
    expect(holding()).toBe(false);
  });

  it('never waits where nothing is asked — a guest, check-ins off — nor while the page is searched', async () => {
    pending();
    await mount(null, LAN);
    expect(holding()).toBe(false);
    cleanup();
    flags.place_checkin = false;
    await mount('me', LAN);
    expect(holding()).toBe(false);
    cleanup();
    flags.place_checkin = true;
    await mount('me', LAN, true);
    expect(holding()).toBe(false);
  });

  // Not even for the frame it takes "nothing to ask" to come back: a
  // guest's page must not open on a spinner.
  it('does not wait on the first frame either, where nothing is asked', () => {
    render(<Page me={null} person={LAN} />);
    expect(holding()).toBe(false);
  });

  it('does not wait again when your own visits are asked again: the cards stay while the new answer comes', async () => {
    const own = await show('me', ME, [visit('k1', { audience: 'private' })]);
    expect(holding()).toBe(false);
    pending();
    mine.loadedAt = 2;
    own.rerender(<Page me="me" person={ME} />);
    await act(async () => { await Promise.resolve(); });
    expect(holding()).toBe(false);
    expect(cards()).toHaveLength(1);
  });

  it('draws a page opened before from what it kept, before the network answers', async () => {
    await show('me', LAN, [visit('k1', { note: 'Kept.' })]);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    cleanup();
    const read = pending();
    await mount('me', LAN);
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(holding()).toBe(false);
    expect(screen.getByTestId('person-visit-note').textContent).toBe('Kept.');
    // And the fresh answer replaces it.
    await read.answer([]);
    expect(cards()).toHaveLength(0);
  });

  it('keeps one reader’s copy of a page from another reader', async () => {
    await show('me', LAN, [visit('k1')]);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    cleanup();
    pending();
    await mount('someone-else', LAN);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(cards()).toHaveLength(0);
    expect(holding()).toBe(true);
  });
});

describe('a friend’s visit', () => {
  it('says who checked in and on what day, the place, its kind and city', async () => {
    await show('me', LAN, [visit('k1', { likes: 3 })]);
    const card = cards()[0];
    // The sentence, then a space and the pin (whose glyph has no text).
    expect(within(card).getByTestId('activity-line').textContent).toBe('Lan Pham checked in ');
    expect(within(card).getByTestId('activity-when').textContent).toBe('today');
    expect(within(card).getByTestId('activity-open').getAttribute('aria-label')).toBe('Place k1, Cafés · Hanoi');
    expect(within(card).queryByTestId('activity-lead')).toBeNull();
    expect(within(card).getByTestId('activity-mark').getAttribute('aria-label')).toBe('Friends');
    expect(within(card).getByTestId('activity-likes').textContent).toBe('3');
  });

  it('wears the globe when the read says the visit is public, and can still be hearted', async () => {
    await show('me', LAN, [visit('k1', { audience: 'public' })]);
    expect(screen.getByTestId('activity-mark').getAttribute('aria-label')).toBe('Public');
    expect(screen.getByTestId('activity-heart')).toBeTruthy();
  });

  it('is not theirs to edit: no pencil where there is no note, and no press on one there is', async () => {
    await show('me', LAN, [visit('k1'), visit('k2', { note: 'Theirs.' })]);
    expect(screen.queryByTestId('visit-note-add')).toBeNull();
    expect(screen.queryByTestId('visit-note')).toBeNull();
    expect(screen.getByTestId('person-visit-note').textContent).toBe('Theirs.');
  });

  // Their words first (owner, 28 Nov 2026): before the picture, at the
  // Their words first (owner, 28 Nov 2026), then the place as a row, then
  // the picture — and the head stays one line, the place said once.
  it('leads with their note, then the place as a row, then the picture, and keeps the head short', async () => {
    await show('me', LAN, [visit('k1', { note: 'Crisp sourdough.', place: { name_en: 'Place k1', name_vi: 'Quán k1', cover: 'https://covers/k1.jpg', categories: ['cafes'] } })]);
    const card = cards()[0];
    expect(within(card).getByTestId('activity-line').textContent).toBe('Lan Pham checked in ');
    const lead = within(card).getByTestId('activity-lead');
    expect(lead.textContent).toBe('Crisp sourdough.');
    expect((StyleSheet.flatten(propsWhere((q) => q.testID === 'person-visit-note').style as never) as { fontSize: number }).fontSize).toBe(16);
    const open = within(card).getByTestId('activity-open');
    expect(open.contains(lead)).toBe(false);
    expect(within(open).getByTestId('activity-place-row').textContent).toBe('Place k1Cafés · Hanoi');
    const cover = within(card).getByTestId('activity-cover');
    expect(lead.compareDocumentPosition(open) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(open.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cover.querySelector('img')!.getAttribute('src')).toBe('https://covers/k1.jpg');
    expect(within(card).queryByTestId('activity-desc')).toBeNull();
  });

  it('is in the same order with no note: the place, then the picture', async () => {
    await show('me', LAN, [visit('k1')]);
    const card = cards()[0];
    expect(within(card).queryByTestId('activity-lead')).toBeNull();
    const open = within(card).getByTestId('activity-open');
    expect(within(open).getByTestId('activity-place-row')).toBeTruthy();
    expect(open.compareDocumentPosition(within(card).getByTestId('activity-cover')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens the place from its picture as well as its row', async () => {
    await show('me', LAN, [visit('k1')]);
    fireEvent.click(within(cards()[0]).getByTestId('activity-cover'));
    expect(onPlace).toHaveBeenCalledWith('slug-k1');
  });

  it('names the place in the reader’s language, by the handle when they gave no name, and says less when less is known', async () => {
    i18n.lang = 'vi';
    await show('me', { ...LAN, full_name: '' } as FriendProfile, [visit('k1', {
      city_id: null, place: { name_en: 'Place k1', name_vi: 'Quán k1', cover: null, categories: [] },
    })]);
    const card = cards()[0];
    expect(within(card).getByTestId('activity-line').textContent).toBe('@lan đã check-in ');
    expect(within(card).getByTestId('activity-open').getAttribute('aria-label')).toBe('Quán k1, ');
    expect(within(card).getByTestId('activity-tint')).toBeTruthy();
  });

  it('opens the place', async () => {
    await show('me', LAN, [visit('k1')]);
    fireEvent.click(screen.getByTestId('activity-open'));
    expect(onPlace).toHaveBeenCalledWith('slug-k1');
  });
});

describe('the heart', () => {
  const heart = () => screen.getByTestId('activity-heart');

  it('is set on the press, counted, and written behind it', async () => {
    await show('me', LAN, [visit('k1', { likes: 2 })]);
    await act(async () => { fireEvent.click(heart()); });
    expect(data.likeCheckin).toHaveBeenCalledWith('k1', true);
    expect(screen.getByTestId('activity-likes').textContent).toBe('3');
  });

  it('is taken back by a second press, to the count the server gave', async () => {
    await show('me', LAN, [visit('k1', { likes: 2 })]);
    await act(async () => { fireEvent.click(heart()); });
    await act(async () => { fireEvent.click(heart()); });
    expect(data.likeCheckin).toHaveBeenLastCalledWith('k1', false);
    expect(screen.getByTestId('activity-likes').textContent).toBe('2');
  });

  it('takes one off a visit the reader had already hearted', async () => {
    await show('me', LAN, [visit('k1', { likes: 2, liked: true })]);
    await act(async () => { fireEvent.click(heart()); });
    expect(data.likeCheckin).toHaveBeenCalledWith('k1', false);
    expect(screen.getByTestId('activity-likes').textContent).toBe('1');
  });

  it('is put back when the server refuses, on that visit alone', async () => {
    data.likeCheckin.mockRejectedValueOnce(new Error('checkin:unseen'));
    await show('me', LAN, [visit('k1', { likes: 2 }), visit('k2', { likes: 5 })]);
    await act(async () => { fireEvent.click(screen.getAllByTestId('activity-heart')[0]); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getAllByTestId('activity-likes').map((el) => el.textContent)).toEqual(['2', '5']);
  });
});

describe('your own visits', () => {
  it('marks a private one with the padlock and gives it no heart', async () => {
    await show('me', ME, [visit('k1', { audience: 'private' }), visit('k0', { audience: null })]);
    for (const card of cards()) {
      expect(within(card).getByTestId('activity-mark').getAttribute('aria-label')).toBe('Only me');
      expect(within(card).queryByTestId('activity-heart')).toBeNull();
    }
  });

  it('marks a public one with the globe, with its heart', async () => {
    await show('me', ME, [visit('k1', { audience: 'public' })]);
    expect(screen.getByTestId('activity-mark').getAttribute('aria-label')).toBe('Public');
    expect(screen.getByTestId('activity-heart')).toBeTruthy();
  });

  it('marks a shared one as a friend sees it, with its heart', async () => {
    await show('me', ME, [visit('k1', { audience: 'friends', likes: 1 })]);
    expect(screen.getByTestId('activity-mark').getAttribute('aria-label')).toBe('Friends');
    expect(screen.getByTestId('activity-heart')).toBeTruthy();
  });

  // Your own note is words, as a friend's is (owner, 29 Nov 2026): it was
  // a control until then, cut at four lines with no read-more.
  it('asks for a note where there is none, and reads one back as plain words — never as a control', async () => {
    await show('me', ME, [visit('k1', { audience: 'private' }), visit('k2', { audience: 'friends', note: 'Mine.' })]);
    const [bare, noted] = cards();
    expect(within(bare).getByTestId('visit-note-add')).toBeTruthy();
    expect(within(noted).getByTestId('person-visit-note').textContent).toBe('Mine.');
    expect(within(noted).queryByTestId('visit-note')).toBeNull();
    expect(within(noted).queryByTestId('pencil-glyph')).toBeNull();
    expect(screen.queryByTestId('activity-desc')).toBeNull();
    // Both lead their cards, the ask where a note would stand.
    expect(within(noted).getByTestId('activity-lead').contains(within(noted).getByTestId('person-visit-note'))).toBe(true);
    expect(within(noted).queryByTestId('visit-note-add')).toBeNull();
    expect(within(bare).getByTestId('activity-lead').contains(within(bare).getByTestId('visit-note-add'))).toBe(true);
  });

  it('opens nothing from a press on your own note: Edit is in the ⋯', async () => {
    await show('me', ME, [visit('k1', { audience: 'friends', note: 'Mine.' })]);
    fireEvent.click(screen.getByTestId('person-visit-note'));
    expect(screen.queryByTestId('checkin-sheet')).toBeNull();
    expect(screen.getByTestId('activity-more')).toBeTruthy();
  });

  // Once, on the newest visit without a note (owner, 28 Nov 2026): said on
  // every one it was eight times in a row, and read as none.
  it('asks on the newest visit without a note, and on no other', async () => {
    await show('me', ME, [
      visit('k1', { audience: 'friends', note: 'Mine.' }),
      visit('k2', { audience: 'private' }),
      visit('k3', { audience: 'private' }),
    ]);
    const [, newest, older] = cards();
    expect(screen.getAllByTestId('visit-note-add')).toHaveLength(1);
    expect(within(newest).getByTestId('visit-note-add')).toBeTruthy();
    expect(within(older).queryByTestId('activity-lead')).toBeNull();
  });

  it('asks nothing on a friend\'s page, whatever has no note', async () => {
    await show('me', LAN, [visit('k1'), visit('k2')]);
    expect(screen.queryByTestId('visit-note-add')).toBeNull();
  });

  it('opens the sheet over that visit from the line that asks, not the place, with its day and its answer', async () => {
    await show('me', ME, [visit('k1', { audience: 'friends', day: '2026-10-08' })]);
    expect(screen.queryByTestId('checkin-sheet')).toBeNull();
    fireEvent.click(screen.getByTestId('visit-note-add'));
    const sheet = await screen.findByTestId('checkin-sheet');
    expect(onPlace).not.toHaveBeenCalled();
    expect(within(sheet).getByTestId('checkin-sheet-name').textContent).toBe('Place k1');
    // The 8th on any clock: the day is read at local noon.
    expect(within(sheet).getByTestId('checkin-sheet-when').textContent).toBe('8 Oct');
    expect((within(sheet).getByTestId('checkin-sheet-note') as HTMLTextAreaElement).value).toBe('');
    expect(within(sheet).getByTestId('checkin-sheet-seen-friends').getAttribute('aria-checked')).toBe('true');
  });

  it('opens a visit never answered as private', async () => {
    await show('me', ME, [visit('k1', { audience: null })]);
    fireEvent.click(screen.getByTestId('visit-note-add'));
    const sheet = await screen.findByTestId('checkin-sheet');
    expect(within(sheet).getByTestId('checkin-sheet-seen-private').getAttribute('aria-checked')).toBe('true');
  });

  it('saves the note to that visit and asks your visits again; and asks nothing when the sheet is only closed', async () => {
    await show('me', ME, [visit('k1', { audience: 'private' })]);
    fireEvent.click(screen.getByTestId('visit-note-add'));
    await screen.findByTestId('checkin-sheet');
    fireEvent.change(screen.getByTestId('checkin-sheet-note'), { target: { value: 'Egg coffee.' } });
    fireEvent.click(screen.getByTestId('checkin-sheet-save'));
    await waitFor(() => expect(data.saveCheckin).toHaveBeenCalledWith('k1', { note: 'Egg coffee.' }));
    await waitFor(() => expect(mine.reload).toHaveBeenCalledTimes(1));
    cleanup();
    mine.reload.mockClear();

    await show('me', ME, [visit('k1', { audience: 'private' })]);
    fireEvent.click(screen.getByTestId('visit-note-add'));
    await screen.findByTestId('checkin-sheet');
    fireEvent.click(screen.getByTestId('checkin-sheet-close'));
    await act(async () => { await Promise.resolve(); });
    expect(mine.reload).not.toHaveBeenCalled();
  });
});

describe('a visit’s own photos', () => {
  const ph = (id: string) => ({ id, path: `lan/k1/${id}.jpg`, width: 1200, height: 900 });
  const WITH = visit('k1', { photos: [ph('p1'), ph('p2'), ph('p3')] });
  const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });

  it('draws the place’s cover, and asks for no link, with the switch off', async () => {
    await show('me', LAN, [WITH]);
    expect(data.signCheckinPhotos).not.toHaveBeenCalled();
    expect(screen.queryByTestId('activity-photo')).toBeNull();
    expect(document.querySelector('img[src="https://x/k1.jpg"]')).not.toBeNull();
  });

  it('asks once for the whole column, and pages across a visit’s photos with the count', async () => {
    flags.checkin_photos = true;
    await show('me', LAN, [WITH, visit('k2', { photos: [ph('q1')] }), visit('k3')]);
    await settle();
    expect(data.signCheckinPhotos).toHaveBeenCalledTimes(1);
    expect(data.signCheckinPhotos).toHaveBeenCalledWith(['lan/k1/p1.jpg', 'lan/k1/p2.jpg', 'lan/k1/p3.jpg', 'lan/k1/q1.jpg']);
    const [first, second, third] = cards();
    expect(within(first).getAllByTestId('activity-photo').map((el) => el.getAttribute('aria-label')))
      .toEqual(['Photo 1 of 3', 'Photo 2 of 3', 'Photo 3 of 3']);
    // The place hero's count, in its corner (`PageCount`).
    expect(dotsOf(within(first).getByTestId('activity-photos-count'))).toBe('1 / 3');
    // The first two drawn; the third waits for a swipe onto the second.
    expect(first.querySelector('img[src="https://signed/lan/k1/p1.jpg"]')).not.toBeNull();
    expect(first.querySelector('img[src="https://signed/lan/k1/p2.jpg"]')).not.toBeNull();
    expect(first.querySelector('img[src="https://signed/lan/k1/p3.jpg"]')).toBeNull();
    expect(within(first).getByTestId('activity-photo-later')).toBeTruthy();
    act(() => { (propsWhere((p) => 'onPage' in p).onPage as (i: number) => void)(1); });
    expect(dotsOf(within(first).getByTestId('activity-photos-count'))).toBe('2 / 3');
    expect(first.querySelector('img[src="https://signed/lan/k1/p3.jpg"]')).not.toBeNull();
    // In the cover's place, not as well as it.
    expect(first.querySelector('img[src="https://x/k1.jpg"]')).toBeNull();
    // One photo: no count, said as one.
    expect(within(second).getByTestId('activity-photo').getAttribute('aria-label')).toBe('Photo');
    expect(within(second).queryByTestId('activity-photos-count')).toBeNull();
    // Nothing to page to: the picture alone, at the card's own size, not a
    // carousel that measures itself first.
    expect(within(second).queryByTestId('activity-photos')).toBeNull();
    // None: the place, as before.
    expect(within(third).queryByTestId('activity-photo')).toBeNull();
    expect(third.querySelector('img[src="https://x/k3.jpg"]')).not.toBeNull();
  });

  it('draws no picture of the place while its own are on their way', async () => {
    flags.checkin_photos = true;
    data.signCheckinPhotos.mockReturnValueOnce(new Promise(() => {}));
    await show('me', LAN, [WITH]);
    const [first] = cards();
    expect(within(first).queryByTestId('activity-photo')).toBeNull();
    expect(first.querySelector('img[src="https://x/k1.jpg"]')).toBeNull();
    expect(within(first).getByTestId('activity-tint')).toBeTruthy();
  });

  it('counts only the photos the bucket signed, and draws none of the place until one is', async () => {
    flags.checkin_photos = true;
    data.signCheckinPhotos.mockResolvedValueOnce({ 'lan/k1/p2.jpg': 'https://signed/p2' });
    await show('me', LAN, [WITH, visit('k2', { photos: [ph('q1')] })]);
    await settle();
    const [first, second] = cards();
    expect(first.querySelector('img[src="https://signed/p2"]')).not.toBeNull();
    expect(within(first).queryByTestId('activity-photos-count')).toBeNull();
    expect(within(second).queryByTestId('activity-photo')).toBeNull();
  });

  it('opens them full screen from the picture, pages through them, and closes; the words still open the place', async () => {
    flags.checkin_photos = true;
    await show('me', LAN, [WITH]);
    await settle();
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    // The second picture pressed opens the viewer on the second.
    fireEvent.click(screen.getAllByTestId('activity-photo')[1]);
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('2/3');
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    fireEvent.click(screen.getAllByTestId('activity-photo')[0]);
    expect(onPlace).not.toHaveBeenCalled();
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/3');
    expect(screen.getByTestId('photo-viewer-page-p3')).toBeTruthy();
    // Cached by the photo, not by a link that changes every hour.
    const sourceOf = (uri: string) => propsWhere((p) => (p.source as { uri?: string } | undefined)?.uri === uri).source;
    expect(sourceOf('https://signed/lan/k1/p1.jpg')).toEqual({ uri: 'https://signed/lan/k1/p1.jpg', cacheKey: 'p1' });
    expect(sourceOf('https://signed/lan/k1/p2.jpg')).toEqual({ uri: 'https://signed/lan/k1/p2.jpg', cacheKey: 'p2' });
    // A swipe that settles on the third page (the pager's own reading of
    // a swipe is `PhotoViewer.ui.test.tsx`'s).
    act(() => { (propsWhere((p) => 'onIndex' in p).onIndex as (i: number) => void)(2); });
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('3/3');
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    fireEvent.click(screen.getByTestId('activity-open'));
    expect(onPlace).toHaveBeenCalledWith('slug-k1');
  });

  it('closes on the back gesture', async () => {
    flags.checkin_photos = true;
    await show('me', LAN, [WITH]);
    await settle();
    fireEvent.click(screen.getAllByTestId('activity-photo')[0]);
    act(() => { (propsWhere((p) => p.visible === true && 'onRequestClose' in p).onRequestClose as () => void)(); });
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
  });

  it('does not ask again for links it already holds', async () => {
    flags.checkin_photos = true;
    const { unmount } = await show('me', LAN, [WITH]);
    await settle();
    unmount();
    await show('me', LAN, [WITH]);
    await settle();
    expect(data.signCheckinPhotos).toHaveBeenCalledTimes(1);
  });
});

// A check-in is reported whole, from the ⋯ on somebody else's card
// (25 Nov 2026); the viewer's flag (K5) is gone.
describe('reporting a check-in', () => {
  const ph = (id: string) => ({ id, path: `lan/k1/${id}.jpg`, width: 1200, height: 900 });

  it('asks what about it from the card’s ⋯, then why, then files the visit', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await show('me', LAN, [visit('k1', { audience: 'public' })]);
      const more = screen.getByTestId('activity-more');
      expect(more.getAttribute('aria-label')).toBe('More about this check-in');
      fireEvent.click(more);
      fireEvent.click(screen.getByTestId('sheet-action-report'));
      act(() => { vi.advanceTimersByTime(220); });
      fireEvent.click(screen.getByTestId('sheet-action-spam'));
      act(() => { vi.advanceTimersByTime(220); });
    } finally {
      vi.useRealTimers();
    }
    await act(async () => { await Promise.resolve(); });
    expect(data.submitReport).toHaveBeenCalledWith({ reporter: 'me', kind: 'checkin', targetId: 'k1', reason: 'spam' });
  });

  it('offers no report on your own visits, and the viewer no flag on anybody’s', async () => {
    flags.checkin_photos = true;
    await show('me', ME, [visit('k1', { audience: 'public', photos: [ph('p1')] })]);
    fireEvent.click(screen.getByTestId('activity-more'));
    expect(screen.queryByTestId('sheet-action-report')).toBeNull();
    cleanup();
    await show('me', LAN, [visit('k1', { photos: [ph('p1')] })]);
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    fireEvent.click(screen.getAllByTestId('activity-photo')[0]);
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
    expect(screen.queryByTestId('photo-viewer-report')).toBeNull();
  });

  it('offers nothing to somebody signed out', async () => {
    await show(null, LAN, [visit('k1')]);
    expect(screen.queryByTestId('activity-more')).toBeNull();
  });
});

// Your own card's ⋯ (owner, 26 Nov 2026): the two presses a card had,
// named — edit the visit, or see its place.
describe('your own card’s ⋯', () => {
  it('edits the visit or opens its place, and nothing else', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await show('me', ME, [visit('k1', { audience: 'friends', note: 'Mine.' })]);
      fireEvent.click(screen.getByTestId('activity-more'));
      expect(screen.getAllByTestId(/^sheet-action-/).map((b) => b.getAttribute('data-testid')))
        .toEqual(['sheet-action-edit', 'sheet-action-place', 'sheet-action-remove']);
      fireEvent.click(screen.getByTestId('sheet-action-edit'));
      act(() => { vi.advanceTimersByTime(220); });
    } finally {
      vi.useRealTimers();
    }
    const sheet = await screen.findByTestId('checkin-sheet');
    expect((within(sheet).getByTestId('checkin-sheet-note') as HTMLTextAreaElement).value).toBe('Mine.');
    expect(onPlace).not.toHaveBeenCalled();
  });

  it('takes the visit back from Remove this visit, and asks the page again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await show('me', ME, [visit('k1', { audience: 'friends' })]);
      mine.reload.mockClear();
      fireEvent.click(screen.getByTestId('activity-more'));
      fireEvent.click(screen.getByTestId('sheet-action-remove'));
      act(() => { vi.advanceTimersByTime(220); });
    } finally {
      vi.useRealTimers();
    }
    await waitFor(() => expect(data.removeCheckin).toHaveBeenCalledWith('k1'));
    await waitFor(() => expect(mine.reload).toHaveBeenCalledTimes(1));
  });

  it('hands the sheet the card’s photos, so it opens with them', async () => {
    flags.checkin_photos = true;
    // The sheet's own read has not answered: what it draws is the card's.
    data.fetchCheckinPhotos.mockImplementationOnce(() => new Promise(() => {}));
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await show('me', ME, [visit('k1', { audience: 'friends', photos: [{ id: 'p1', path: 'me/k1/p1.jpg', width: 10, height: 10 }] })]);
      await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
      fireEvent.click(screen.getByTestId('activity-more'));
      fireEvent.click(screen.getByTestId('sheet-action-edit'));
      act(() => { vi.advanceTimersByTime(220); });
    } finally {
      vi.useRealTimers();
    }
    const sheet = await screen.findByTestId('checkin-sheet');
    expect(within(sheet).getAllByTestId('visit-photo-done')).toHaveLength(1);
    expect(sheet.querySelector('img[src="https://signed/me/k1/p1.jpg"]')).not.toBeNull();
  });

  it('opens the place from See the place', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await show('me', ME, [visit('k1', { audience: 'friends' })]);
      fireEvent.click(screen.getByTestId('activity-more'));
      fireEvent.click(screen.getByTestId('sheet-action-place'));
      act(() => { vi.advanceTimersByTime(220); });
    } finally {
      vi.useRealTimers();
    }
    expect(onPlace).toHaveBeenCalledWith('slug-k1');
  });

  it('wears the pin after the sentence and the › after the place, on anybody’s card', async () => {
    await show('me', LAN, [visit('k1')]);
    expect(screen.getByTestId('activity-did-glyph').getAttribute('data-icon')).toBe('location-outline');
    expect(screen.getByTestId('activity-goes')).toBeTruthy();
  });
});

describe('a visit at a place still to be reviewed, on your own page', () => {
  it('wears the place’s own word instead of its answer, and says who sees it', async () => {
    // The pending one second: the newest noteless visit carries the ask
    // for a note, and this card must hold its line with nothing above it.
    await show('me', ME, [
      visit('k2', { audience: 'public' }),
      visit('k1', { audience: 'public', pending: true }),
    ]);
    const [b, a] = cards();
    const mark = within(a).getByTestId('activity-mark');
    // "Public" on a card nobody else is sent would be untrue.
    expect(mark.getAttribute('aria-label')).toBe('Pending');
    expect(mark.textContent).toBe('·Pending');
    expect(within(a).getByTestId('person-visit-pending').textContent).toBe('Only you see this until City Crew approves the place.');
    expect(within(b).getByTestId('activity-mark').getAttribute('aria-label')).toBe('Public');
    expect(within(b).queryByTestId('person-visit-pending')).toBeNull();
  });

  it('keeps the note above the line, and the desk’s mark above the place’s', async () => {
    await show('me', ME, [
      visit('k1', { audience: 'friends', note: 'First here.', pending: true }),
      visit('k2', { audience: 'public', hidden: true, pending: true }),
    ]);
    const [a, b] = cards();
    const note = within(a).getByTestId('person-visit-note');
    const line = within(a).getByTestId('person-visit-pending');
    expect(note.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Hidden by the desk is the stronger fact: approval would not bring it back.
    expect(within(b).getByTestId('activity-mark').getAttribute('aria-label')).toBe('Hidden by City Crew');
    expect(within(b).getByTestId('person-visit-pending')).toBeTruthy();
  });
});

describe('what the desk took down, on your own page', () => {
  it('marks a hidden visit, and says a hidden note was hidden', async () => {
    await show('me', ME, [
      visit('k1', { audience: 'public', hidden: true }),
      visit('k2', { audience: 'public', note: 'Mine.', note_hidden: true }),
    ]);
    const [a, b] = cards();
    expect(within(a).getByTestId('activity-mark').getAttribute('aria-label')).toBe('Hidden by City Crew');
    expect(within(a).queryByTestId('person-visit-note-hidden')).toBeNull();
    expect(within(b).getByTestId('activity-mark').getAttribute('aria-label')).toBe('Public');
    expect(within(b).getByTestId('person-visit-note-hidden').textContent).toBe('City Crew hid this note from others.');
  });

  // ── a video in the note (issue #1739; `checkin_video`) ──

  describe('a TikTok link in a note', () => {
    const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
    afterEach(() => { flags.checkin_video = false; });

    it('is the note as written while the flag is off', async () => {
      await show('me', LAN, [visit('k1', { note: `${FULL}\nLove the moment` })]);
      expect(screen.getByTestId('person-visit-note').textContent).toBe(`${FULL}\nLove the moment`);
      expect(screen.queryByTestId('person-visit-video')).toBeNull();
    });

    it('leaves the words and puts a chip under them; the chip alone for a note that was only the link', async () => {
      flags.checkin_video = true;
      await show('me', LAN, [visit('k1', { note: `${FULL}\nLove the moment` }), visit('k2', { note: FULL })]);
      const [both, only] = cards();
      expect(within(both).getByTestId('person-visit-note').textContent).toBe('Love the moment');
      expect(within(both).getByTestId('person-visit-video').textContent).toBe('TikTok · @damdalat_');
      expect(within(only).queryByTestId('person-visit-note')).toBeNull();
      expect(within(only).getByTestId('person-visit-video')).toBeTruthy();
    });

    it('draws the video’s cover where there is one, with no words on it', async () => {
      flags.checkin_video = true;
      data.cover = { title: '1 ngày thật ĐẬM lạt', uri: 'https://storage.test/video-thumbs/tiktok/7710571301353606408.jpg', width: 960, height: 540 };
      await show('me', LAN, [visit('k1', { note: `${FULL}\nLove the moment` })]);
      const video = within(cards()[0]).getByTestId('person-visit-video');
      expect(video.textContent).toBe('');
      expect(video.getAttribute('aria-label')).toContain('1 ngày thật ĐẬM lạt');
      expect(video.querySelector('img')?.getAttribute('src')).toBe(data.cover.uri);
      data.cover = null;
    });

    // One thumbnail too many (owner, 3 Dec 2026): the video is the
    // visit's picture, and the place's cover is for a visit with neither
    // a video nor photographs.
    describe('the place’s cover under it', () => {
      const place = { name_en: 'Place k1', name_vi: 'Quán k1', cover: 'https://covers/k1.jpg', categories: ['cafes'] };
      const noPicture = (card: HTMLElement) => {
        expect(within(card).queryByTestId('activity-cover')).toBeNull();
        expect(within(card).queryByTestId('activity-tint')).toBeNull();
        expect(card.querySelector('img[src="https://covers/k1.jpg"]')).toBeNull();
      };

      it('is not drawn for a visit that links a video — with words or without, cover made or not', async () => {
        flags.checkin_video = true;
        await show('me', LAN, [visit('k1', { note: `${FULL}\nLove the moment`, place }), visit('k2', { note: FULL, place })]);
        cards().forEach(noPicture);
        // The place is still one press away, on its row.
        expect(within(cards()[0]).getByTestId('activity-open')).toBeTruthy();
      });

      // A visit's own photographs are its own, video or not.
      it('leaves a visit’s own photographs where they are, beside its video', async () => {
        flags.checkin_video = true;
        flags.checkin_photos = true;
        await show('me', LAN, [visit('k1', { note: FULL, place, photos: [{ id: 'p1', path: 'lan/k1/p1.jpg', width: 1200, height: 900 }] })]);
        await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
        const [card] = cards();
        expect(within(card).getByTestId('activity-photo')).toBeTruthy();
        expect(within(card).getByTestId('person-visit-video')).toBeTruthy();
        expect(card.querySelector('img[src="https://covers/k1.jpg"]')).toBeNull();
        flags.checkin_photos = false;
      });

      it('is drawn as before for a visit with no video, and for every visit while the flag is off', async () => {
        flags.checkin_video = true;
        await show('me', LAN, [visit('k1', { note: 'Love the moment', place }), visit('k2', { note: 'https://vt.tiktok.com/ZSsCtFJTa/', place })]);
        for (const card of cards()) expect(within(card).getByTestId('activity-cover').querySelector('img')?.getAttribute('src')).toBe('https://covers/k1.jpg');
        cleanup();
        flags.checkin_video = false;
        await show('me', LAN, [visit('k1', { note: FULL, place })]);
        expect(within(cards()[0]).getByTestId('activity-cover')).toBeTruthy();
      });
    });
  });
});
