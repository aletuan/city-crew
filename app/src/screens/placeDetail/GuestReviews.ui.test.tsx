// @vitest-environment jsdom
//
// "Đánh giá từ khách" on a place's page: the count, each review as it is
// drawn, the heart and its undoing, a guest's name and a photo as
// presses — and nothing at all where there is nothing.

import React from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '../../uitest/render';

const data = vi.hoisted(() => ({
  reviews: null as unknown,
  // A video's cover, as `useVideoPreview` answers it: none, or this.
  cover: null as null | { title: string | null; uri: string; width: number | null; height: number | null },
  fetchGuestReviews: vi.fn(),
  likeCheckin: vi.fn(async (_id: string, _on: boolean) => {}),
  signCheckinPhotos: vi.fn(async (paths: readonly string[]): Promise<Record<string, string>> =>
    Object.fromEntries(paths.filter((p) => !p.includes('unsigned')).map((p) => [p, `https://signed/${p}`]))),
}));
vi.mock('../../lib/data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fetchGuestReviews: async (slug: string) => { data.fetchGuestReviews(slug); return data.reviews; },
  likeCheckin: data.likeCheckin,
  signCheckinPhotos: data.signCheckinPhotos,
  useVideoPreview: () => ({ loaded: true, loading: false, error: null, data: data.cover, loadedAt: null, fromCache: false, reload: () => {} }),
}));
// The reader's own visits, as the provider holds them.
const mine = vi.hoisted(() => ({ loaded: true, data: [] as unknown[] }));
vi.mock('../../lib/checkins', () => ({ useMyCheckins: () => mine }));
// A binary from before the WebView: a video's chip opens it outside the
// app (`lib/webview.ts`). The sheet it opens otherwise is `VideoSheet`'s test.
vi.mock('../../lib/webview', () => ({ loadWebView: async () => null }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));
// A phone's window, for the viewer's pages: jsdom's is 0×0.
const PHONE = vi.hoisted(() => ({ width: 393, height: 852, scale: 3, fontScale: 1 }));
vi.mock('react-native', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useWindowDimensions: () => PHONE,
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { forgetSignedPhotos } from '../../components/useSignedPhotos';
import { TILE_GAP } from '../../components/VisitPhotos';
import { appFlags } from '../../lib/flags';
import { colors } from '../../theme';
import { GuestReviews } from './GuestReviews';

const ph = (id: string, owner = 'lan') => ({ id, path: `${owner}/k1/${id}.jpg`, width: 1200, height: 900 });
const review = (over: Record<string, unknown> = {}) => ({
  id: 'k1', user_id: 'u2', handle: 'lan', full_name: 'Lan Pham', avatar_url: null,
  day: '2026-11-24', note: 'Omurice, soft.', photos: [ph('p1'), ph('p2')], likes: 2, liked: false, ...over,
});
const onPerson = vi.fn();
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const show = async () => {
  const page = render(<GuestReviews slug="omu" onPerson={onPerson} />);
  await settle();
  return page;
};
const visit = (id: string, over: Record<string, unknown> = {}) => ({
  id, place_slug: 'omu', city_id: 'hanoi', at: '2026-11-26T05:00:00Z', note: null, audience: 'public', photos: [], ...over,
});

beforeEach(() => {
  mine.loaded = true;
  mine.data = [];
  data.reviews = null;
  data.fetchGuestReviews.mockClear();
  data.likeCheckin.mockReset().mockResolvedValue(undefined);
  onPerson.mockClear();
  forgetSignedPhotos();
});
afterEach(cleanup);

describe('GuestReviews', () => {
  it('asks for this place, and draws nothing for one nobody has checked in at, or one the server does not show', async () => {
    await show();
    expect(data.fetchGuestReviews).toHaveBeenCalledWith('omu');
    expect(screen.queryByTestId('guest-reviews')).toBeNull();
    cleanup();
    data.reviews = { count: 0, visits: [] };
    await show();
    expect(screen.queryByTestId('guest-reviews')).toBeNull();
  });

  it('says how many check-ins there were, one and many, and nothing more when there are no reviews', async () => {
    data.reviews = { count: 1, visits: [] };
    await show();
    expect(screen.getByText('Guest reviews')).toBeTruthy();
    expect(screen.getByTestId('guest-reviews-count').textContent).toBe('1 check-in');
    expect(screen.queryByTestId('guest-review')).toBeNull();
    cleanup();
    data.reviews = { count: 12, visits: [] };
    await show();
    expect(screen.getByTestId('guest-reviews-count').textContent).toBe('12 check-ins');
  });

  it('draws a review: who, the day, the note in full, its photos and its heart', async () => {
    data.reviews = { count: 3, visits: [review(), review({ id: 'k2', full_name: '', handle: 'minh', photos: [ph('p9', 'minh')] })] };
    // The day in words, as a person's page says it: two days before now.
    vi.useFakeTimers({ toFake: ['Date'] });
    // Noon UTC: the 26th in Hanoi and in New York alike (`test:tz`).
    vi.setSystemTime(new Date('2026-11-26T12:00:00Z'));
    try {
      await show();
    } finally {
      vi.useRealTimers();
    }
    const [a, b] = screen.getAllByTestId('guest-review');
    expect(within(a).getByTestId('guest-review-person').textContent).toBe('Lan Pham');
    expect(within(b).getByTestId('guest-review-person').textContent).toBe('@minh');
    expect(within(a).getByTestId('guest-review-day').textContent).toBe('2 days ago');
    expect(within(a).getByTestId('guest-review-note').textContent).toBe('Omurice, soft.');
    await waitFor(() => expect(a.querySelectorAll('img').length).toBe(2));
    expect(a.querySelector('img[src="https://signed/lan/k1/p1.jpg"]')).not.toBeNull();
    expect(within(a).getByTestId('guest-review-likes').textContent).toBe('2');
  });

  it('hearts a review at once, and takes the heart back when the server refuses', async () => {
    data.reviews = { count: 1, visits: [review()] };
    await show();
    fireEvent.click(screen.getByTestId('guest-review-heart'));
    expect(data.likeCheckin).toHaveBeenCalledWith('k1', true);
    expect(screen.getByTestId('guest-review-likes').textContent).toBe('3');
    data.likeCheckin.mockRejectedValueOnce(new Error('checkin:unseen'));
    fireEvent.click(screen.getByTestId('guest-review-heart'));
    expect(data.likeCheckin).toHaveBeenLastCalledWith('k1', false);
    await waitFor(() => expect(screen.getByTestId('guest-review-likes').textContent).toBe('3'));
  });

  it('opens the guest’s page from their name', async () => {
    data.reviews = { count: 1, visits: [review()] };
    await show();
    fireEvent.click(screen.getByTestId('guest-review-person'));
    expect(onPerson).toHaveBeenCalledWith('lan');
  });

  it('draws the name as words, not a press, where there is no page to open', async () => {
    data.reviews = { count: 1, visits: [review()] };
    render(<GuestReviews slug="omu" />);
    await act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
    const name = screen.getByTestId('guest-review-person');
    expect(name.getAttribute('role')).not.toBe('button');
    fireEvent.click(name);
    expect(onPerson).not.toHaveBeenCalled();
  });

  it('opens a photo in the viewer at the one pressed, and closes it', async () => {
    data.reviews = { count: 1, visits: [review()] };
    await show();
    await waitFor(() => expect(screen.getAllByTestId('guest-review-photo')[1].querySelector('img')).not.toBeNull());
    fireEvent.click(screen.getAllByTestId('guest-review-photo')[1]);
    const viewer = await screen.findByTestId('photo-viewer');
    expect(viewer.querySelector('img[src="https://signed/lan/k1/p2.jpg"]')).not.toBeNull();
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('2/2');
    // A swipe back to the first, which the count follows.
    const pager = screen.getByTestId('photo-viewer-pager');
    Object.defineProperty(pager, 'scrollLeft', { value: 0, configurable: true });
    fireEvent.scroll(pager);
    await waitFor(() => expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/2'));
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    await waitFor(() => expect(screen.queryByTestId('photo-viewer')).toBeNull());
  });

  it('draws a photo with no link yet as a tint that does not press', async () => {
    data.reviews = { count: 1, visits: [review({ photos: [ph('unsigned')] })] };
    await show();
    const tile = screen.getByTestId('guest-review-photo');
    expect(tile.querySelector('img')).toBeNull();
    fireEvent.click(tile);
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
  });

  // Words or a photograph (owner, 27 Nov 2026): what a review lacks is not drawn.
  it('draws words alone without a photo row, and a photo alone without words', async () => {
    data.reviews = { count: 2, visits: [review({ id: 'a', photos: [] }), review({ id: 'b', handle: 'b', note: null })] };
    await show();
    const [words, photo] = screen.getAllByTestId('guest-review');
    expect(within(words).getByTestId('guest-review-note').textContent).toBe('Omurice, soft.');
    // No empty row either: it would hold the review's gap open under the words.
    expect(within(words).queryByTestId('guest-review-photos')).toBeNull();
    expect(within(photo).queryByTestId('guest-review-note')).toBeNull();
    expect(within(photo).getAllByTestId('guest-review-photo')).toHaveLength(2);
  });

  // One set of photos, one spacing: the check-in sheet's (27 Nov 2026).
  // And 20 on each side of the hairline between two reviews.
  it('spaces a review’s photos as the check-in sheet does, and reviews 20 apart', async () => {
    data.reviews = { count: 2, visits: [review({ id: 'a' }), review({ id: 'b', handle: 'b' })] };
    await show();
    const [first, second] = screen.getAllByTestId('guest-review');
    expect(getComputedStyle(within(first).getByTestId('guest-review-photos')).gap).toBe(`${TILE_GAP}px`);
    expect(getComputedStyle(second).paddingTop).toBe('20px');
    // The line between them is the stronger hairline, not the soft one
    // every other list wears (owner, 10 Dec 2026; 1.17:1 measured).
    const ink = (value: unknown) => { const probe = document.createElement('span'); probe.style.color = String(value); return probe.style.color; };
    expect(getComputedStyle(second).borderTopColor).toBe(ink(colors.borderGlass));
    expect(ink(colors.borderGlass)).not.toBe(ink(colors.borderGlassSoft));
    expect(getComputedStyle(screen.getByTestId('guest-reviews')).gap).toBe('20px');
    expect(getComputedStyle(screen.getByTestId('guest-reviews')).marginTop).toBe('14px');
  });

  // A third of the column each, on any phone (owner, 29 Nov 2026): the
  // row is always three equal slots, and a review with fewer photos
  // leaves the rest empty rather than stretching what it has.
  it('gives each photo a third of the row, and leaves the rest of the row empty', async () => {
    data.reviews = {
      count: 3,
      visits: [
        review({ id: 'a', photos: [ph('p1')] }),
        review({ id: 'b', handle: 'b', photos: [ph('p1'), ph('p2'), ph('p3')] }),
      ],
    };
    await show();
    const [one, three] = screen.getAllByTestId('guest-review');
    await waitFor(() => expect(three.querySelectorAll('img').length).toBe(3));
    const row = within(one).getByTestId('guest-review-photos');
    expect(row.children.length).toBe(3);
    expect(within(one).getAllByTestId('guest-review-slot').length).toBe(2);
    expect(within(three).queryByTestId('guest-review-slot')).toBeNull();
    for (const slot of [...row.children, ...within(three).getByTestId('guest-review-photos').children]) {
      const st = getComputedStyle(slot);
      expect(st.flexGrow).toBe('1');
      expect(st.flexBasis).toBe('0%');
    }
    const img = one.querySelector('img') as HTMLElement;
    const box = (img.closest('[style*="aspect-ratio"]') ?? img) as HTMLElement;
    expect(getComputedStyle(box).aspectRatio).toBe('1');
    expect(getComputedStyle(box).width).toBe('100%');
  });

  // Two, then the rest (owner, 27 Nov 2026).
  it('draws the two newest, and the rest only after "Show more"', async () => {
    data.reviews = {
      count: 5,
      visits: ['a', 'b', 'c', 'd'].map((id) => review({ id, handle: id, note: `Note ${id}.`, photos: [] })),
    };
    await show();
    expect(screen.getAllByTestId('guest-review').map((el) => within(el).getByTestId('guest-review-note').textContent))
      .toEqual(['Note a.', 'Note b.']);
    fireEvent.click(screen.getByTestId('guest-reviews-more'));
    expect(screen.getAllByTestId('guest-review')).toHaveLength(4);
    expect(screen.queryByTestId('guest-reviews-more')).toBeNull();
  });

  it('offers no "Show more" for two reviews or fewer', async () => {
    data.reviews = { count: 2, visits: [review({ id: 'a' }), review({ id: 'b', handle: 'b' })] };
    await show();
    expect(screen.getAllByTestId('guest-review')).toHaveLength(2);
    expect(screen.queryByTestId('guest-reviews-more')).toBeNull();
  });

  // "♥ 2" side by side, as every card in the app draws it.
  it('draws the heart and its figure on one row', async () => {
    data.reviews = { count: 1, visits: [review()] };
    await show();
    const heart = screen.getByTestId('guest-review-heart');
    const figure = within(heart).getByTestId('guest-review-likes');
    const row = figure.parentElement!;
    expect(getComputedStyle(row).flexDirection).toBe('row');
    expect(row.querySelector('[data-icon="heart-outline"]')).toBeTruthy();
    // A visit's heart, not a collection's.
    expect(heart.getAttribute('aria-label')).toBe('Like');
  });

  // The heart is on the review's last row, at its end (owner, 10 Dec
  // 2026) — under the words and the photographs, not beside the day,
  // and there for a review with no video as for one with.
  it('keeps the heart on the review’s last row, at its end, whatever the review holds', async () => {
    data.reviews = { count: 1, visits: [review()] };
    await show();
    const card = screen.getByTestId('guest-review');
    const foot = within(card).getByTestId('guest-review-foot');
    const heart = within(card).getByTestId('guest-review-heart');
    expect(card.lastElementChild).toBe(foot);
    expect(foot.contains(heart)).toBe(true);
    expect(foot.lastElementChild!.contains(heart) || foot.lastElementChild === heart).toBe(true);
    expect(getComputedStyle(foot).flexDirection).toBe('row');
    // Out of the first row, where it stood after the day.
    expect(within(card).getByTestId('guest-review-day').parentElement!.contains(heart)).toBe(false);
    // No source where there is no video.
    expect(within(foot).queryByTestId('guest-review-source')).toBeNull();
  });

  // The owner's check-in (26 Nov 2026): the pill turned, the card did not.
  describe('asked again when the reader’s own visits here change', () => {
    const again = async (page: Awaited<ReturnType<typeof show>>, next: unknown[]) => {
      mine.data = next;
      page.rerender(<GuestReviews slug="omu" onPerson={onPerson} />);
      await settle();
    };

    it('a new visit, and it is drawn', async () => {
      data.reviews = { count: 1, visits: [] };
      const page = await show();
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(1);
      data.reviews = { count: 2, visits: [review()] };
      await again(page, [visit('k9')]);
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(2);
      expect(screen.getByText('Omurice, soft.')).toBeTruthy();
    });

    it.each([
      ['its note', { note: 'New words.' }],
      ['its audience', { audience: 'friends' }],
      ['its photos', { photos: [ph('p9', 'me')] }],
    ])('an edit to %s', async (_what, over) => {
      mine.data = [visit('k9')];
      data.reviews = { count: 1, visits: [] };
      const page = await show();
      await again(page, [visit('k9', over)]);
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(2);
    });

    it('one removed', async () => {
      mine.data = [visit('k9')];
      data.reviews = { count: 1, visits: [] };
      const page = await show();
      await again(page, []);
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(2);
    });

    it('not for a visit somewhere else, nor the same visits handed over again', async () => {
      mine.data = [visit('k9')];
      data.reviews = { count: 1, visits: [] };
      const page = await show();
      await again(page, [visit('k9'), visit('k8', { place_slug: 'elsewhere' })]);
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(1);
    });

    it('not for the visits arriving the first time', async () => {
      mine.loaded = false;
      data.reviews = { count: 1, visits: [] };
      const page = await show();
      mine.loaded = true;
      await again(page, [visit('k9')]);
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(1);
      // And from then on they are the signal.
      await again(page, []);
      expect(data.fetchGuestReviews).toHaveBeenCalledTimes(2);
    });
  });

  // ── a video in the note (issue #1739; `checkin_video`) ──

  describe('a TikTok link in a note', () => {
    const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
    const open = vi.spyOn(Linking, 'openURL');
    beforeEach(() => { open.mockReset().mockResolvedValue(undefined); });
    afterEach(() => { appFlags.set('checkin_video', false); });

    it('is the note as written while the flag is off', async () => {
      data.reviews = { count: 1, visits: [review({ note: `${FULL}\nLove the moment` })] };
      await show();
      expect(screen.getByTestId('guest-review-note').textContent).toBe(`${FULL}\nLove the moment`);
      expect(screen.queryByTestId('guest-review-video')).toBeNull();
    });

    it('leaves the words, and is a chip under them that opens the video', async () => {
      appFlags.set('checkin_video', true);
      data.reviews = { count: 1, visits: [review({ note: `${FULL}?_r=1&_t=ZS-9\nLove the moment` })] };
      await show();
      const card = screen.getByTestId('guest-review');
      expect(within(card).getByTestId('guest-review-note').textContent).toBe('Love the moment');
      const chip = within(card).getByTestId('guest-review-video');
      expect(chip.textContent).toBe('TikTok · @damdalat_');
      // The chip is the source already: the last row does not say it again.
      expect(within(card).queryByTestId('guest-review-source')).toBeNull();
      // Under the words, over the photographs.
      const order = [...card.querySelectorAll('[data-testid]')].map((el) => el.getAttribute('data-testid'))
        .filter((id) => id === 'guest-review-note' || id === 'guest-review-video' || id === 'guest-review-photos');
      expect(order).toEqual(['guest-review-note', 'guest-review-video', 'guest-review-photos']);
      await act(async () => { fireEvent.click(chip); await Promise.resolve(); });
      expect(open).toHaveBeenCalledWith(FULL);
    });

    it('is the video’s cover where there is one, under the words, and plays the same', async () => {
      appFlags.set('checkin_video', true);
      data.cover = { title: '1 ngày thật ĐẬM lạt', uri: 'https://storage.test/video-thumbs/tiktok/7710571301353606408.jpg', width: 960, height: 540 };
      data.reviews = { count: 1, visits: [review({ note: `${FULL}\nLove the moment` })] };
      await show();
      const video = screen.getByTestId('guest-review-video');
      expect(video.textContent).toBe('');
      expect(video.getAttribute('aria-label')).toContain('1 ngày thật ĐẬM lạt');
      expect(video.querySelector('img')?.getAttribute('src')).toBe(data.cover.uri);
      // Whose video it is, on the last row before the heart (owner,
      // 10 Dec 2026): the cover says nothing of it.
      const foot = screen.getByTestId('guest-review-foot');
      const source = within(foot).getByTestId('guest-review-source');
      expect(source.textContent).toBe('TikTok · @damdalat_');
      expect(foot.firstElementChild).toBe(source);
      expect(source.compareDocumentPosition(screen.getByTestId('guest-review-heart')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      await act(async () => { fireEvent.click(video); await Promise.resolve(); });
      expect(open).toHaveBeenCalledWith(FULL);
      data.cover = null;
    });

    it('is the chip alone for a note that was only the link, and words alone for a link TikTok has not followed', async () => {
      appFlags.set('checkin_video', true);
      data.reviews = { count: 2, visits: [
        review({ id: 'k1', note: FULL, photos: [] }),
        review({ id: 'k2', note: 'https://vt.tiktok.com/ZSsCtFJTa/', photos: [] }),
      ] };
      await show();
      const [only, short] = screen.getAllByTestId('guest-review');
      expect(within(only).queryByTestId('guest-review-note')).toBeNull();
      expect(within(only).getByTestId('guest-review-video')).toBeTruthy();
      expect(within(short).getByTestId('guest-review-note').textContent).toBe('https://vt.tiktok.com/ZSsCtFJTa/');
      expect(within(short).queryByTestId('guest-review-video')).toBeNull();
    });
  });
});
