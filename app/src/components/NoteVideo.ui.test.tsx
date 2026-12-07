// @vitest-environment jsdom
//
// The video in a note, as the chip and as the mark: what each says, and
// that only the chip is a press — one that opens the creator and the
// post, the address `lib/noteVideo.ts` built, and nothing else.

import React from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '../uitest/render';
import { videoIn } from '../lib/noteVideo';

const i18n = vi.hoisted(() => ({ lang: 'en' }));
vi.mock('../lib/i18n', () => ({ useI18n: () => ({ lang: i18n.lang, t: (en: string, vi?: string) => (i18n.lang === 'vi' ? vi : en) ?? en }) }));

// The WebView as the binary has it, or does not (`lib/webview.ts`).
const web = vi.hoisted(() => ({ has: false, loaded: 0 }));
vi.mock('../lib/webview', () => ({
  loadWebView: async () => { web.loaded += 1; return web.has ? () => <div data-testid="video-sheet-player" /> : null; },
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

// A video's cover, as `useVideoPreview` would answer: set per test.
const cover = vi.hoisted(() => ({
  state: { loaded: true, loading: false, data: null as null | { title: string | null; uri: string; width: number | null; height: number | null } },
  reload: vi.fn(),
  making: false,
  asked: [] as unknown[],
}));
vi.mock('../lib/data', () => ({
  useVideoPreview: (video: unknown) => { cover.asked.push(video); return { ...cover.state, error: null, loadedAt: null, fromCache: false, reload: cover.reload, making: cover.making }; },
}));

import { NoteVideoCard, NoteVideoChip, NoteVideoMark } from './NoteVideo';

const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
const video = videoIn(`${FULL}?_r=1&_t=ZS-9BtZMIqaeiC`).video!;
const open = vi.spyOn(Linking, 'openURL');

beforeEach(() => {
  cover.state = { loaded: true, loading: false, data: null }; cover.reload.mockReset(); cover.making = false; cover.asked.length = 0;
  i18n.lang = 'en'; web.has = false; web.loaded = 0; open.mockReset().mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('NoteVideoChip', () => {
  it('names the service and the creator, and is a button', () => {
    render(<NoteVideoChip video={video} />);
    const chip = screen.getByTestId('note-video');
    expect(chip.textContent).toBe('TikTok · @damdalat_');
    expect(chip.getAttribute('role')).toBe('button');
    // Drawn from the note alone: nothing is asked for until a press.
    expect(web.loaded).toBe(0);
    expect(screen.queryByTestId('video-sheet')).toBeNull();
    expect(chip.getAttribute('aria-label')).toBe('Video by @damdalat_ on TikTok');
  });

  it('says so in the reader’s language, under the id it was given', () => {
    i18n.lang = 'vi';
    render(<NoteVideoChip video={video} testID="guest-review-video" />);
    expect(screen.getByTestId('guest-review-video').getAttribute('aria-label')).toBe('Video của @damdalat_ trên TikTok');
  });

  it('plays in the app on a binary that has the WebView, and closes back to the chip', async () => {
    web.has = true;
    render(<NoteVideoChip video={video} />);
    await act(async () => { fireEvent.click(screen.getByTestId('note-video')); });
    expect(screen.getByTestId('video-sheet')).toBeTruthy();
    expect(screen.getByTestId('video-sheet-player')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByTestId('video-sheet-close')); });
    expect(screen.queryByTestId('video-sheet')).toBeNull();
    expect(screen.getByTestId('note-video')).toBeTruthy();
  });

  // Every phone on a build from before the WebView: the press is what it
  // was before there was a player.
  it('opens the creator and the post outside the app on a binary without one — never the link as it was shared', async () => {
    render(<NoteVideoChip video={video} />);
    await act(async () => { fireEvent.click(screen.getByTestId('note-video')); });
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(FULL);
    expect(screen.queryByTestId('video-sheet')).toBeNull();
  });

  it('is quiet when the phone could not open it', async () => {
    open.mockRejectedValue(new Error('no handler'));
    render(<NoteVideoChip video={video} />);
    await act(async () => { fireEvent.click(screen.getByTestId('note-video')); await Promise.resolve(); });
    expect(screen.getByTestId('note-video')).toBeTruthy();
  });
});

describe('NoteVideoMark', () => {
  it('says the same in one line, and is not a press', async () => {
    render(<NoteVideoMark video={video} />);
    const mark = screen.getByTestId('note-video-mark');
    expect(mark.textContent).toBe('TikTok · @damdalat_');
    expect(mark.getAttribute('aria-label')).toBe('Video by @damdalat_ on TikTok');
    expect(mark.getAttribute('role')).not.toBe('link');
    await act(async () => { fireEvent.click(mark); });
    expect(open).not.toHaveBeenCalled();
    cleanup();
    render(<NoteVideoMark video={video} testID="visit-video" />);
    expect(screen.getByTestId('visit-video')).toBeTruthy();
  });
});

// The video on a card read in full: its cover where there is one, the
// chip where there is not, and one press either way.
describe('NoteVideoCard', () => {
  const COVER = { title: '1 ngày thật ĐẬM lạt', uri: 'https://storage.test/video-thumbs/tiktok/7710571301353606408.jpg', width: 960, height: 540 };

  it('is the chip while there is no cover, and asks about this video', () => {
    render(<NoteVideoCard video={video} testID="person-visit-video" />);
    const chip = screen.getByTestId('person-visit-video');
    expect(chip.textContent).toBe('TikTok · @damdalat_');
    expect(chip.querySelector('img')).toBeNull();
    expect(cover.asked[0]).toBe(video);
  });

  it('is the cover where there is one: our copy of the picture and no words on it, the title and the creator said aloud', () => {
    cover.state = { loaded: true, loading: false, data: COVER };
    render(<NoteVideoCard video={video} />);
    const card = screen.getByTestId('note-video');
    expect(card.getAttribute('role')).toBe('button');
    expect(card.getAttribute('aria-label')).toBe('1 ngày thật ĐẬM lạt. Video by @damdalat_ on TikTok');
    // Owner, 3 Dec 2026: the picture and the disc, nothing written on it.
    // The disc is glass over the picture (owner, 5 Dec 2026).
    expect(screen.getByTestId('note-video-glass')).toBeTruthy();
    expect(card.textContent).toBe('');
    // The picture is the one in our bucket — nothing here is TikTok's.
    const drawn = [...card.querySelectorAll('img')].map((el) => el.getAttribute('src'));
    expect(drawn).toEqual([COVER.uri]);
    expect(card.outerHTML).not.toContain('tiktok.com');
  });

  it('says the service and the creator alone for a cover with no title', () => {
    cover.state = { loaded: true, loading: false, data: { ...COVER, title: null } };
    render(<NoteVideoCard video={video} />);
    expect(screen.getByTestId('note-video').textContent).toBe('');
    expect(screen.getByTestId('note-video').getAttribute('aria-label')).toBe('Video by @damdalat_ on TikTok');
  });

  it('plays from the cover as from the chip, and falls back outside the app the same way', async () => {
    cover.state = { loaded: true, loading: false, data: COVER };
    web.has = true;
    render(<NoteVideoCard video={video} />);
    await act(async () => { fireEvent.click(screen.getByTestId('note-video')); });
    expect(screen.getByTestId('video-sheet')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    cleanup();
    web.has = false;
    render(<NoteVideoCard video={video} />);
    await act(async () => { fireEvent.click(screen.getByTestId('note-video')); });
    expect(open).toHaveBeenCalledWith(FULL);
  });

  // The sheet is the card's, not the chip's or the cover's: a cover that
  // arrives while the video is playing does not close it.
  it('keeps playing when the cover arrives under the sheet', async () => {
    web.has = true;
    const page = render(<NoteVideoCard video={video} />);
    await act(async () => { fireEvent.click(screen.getByTestId('note-video')); });
    expect(screen.getByTestId('video-sheet')).toBeTruthy();
    cover.state = { loaded: true, loading: false, data: COVER };
    page.rerender(<NoteVideoCard video={video} />);
    expect(screen.getByTestId('note-video').querySelector('img')?.getAttribute('src')).toBe(COVER.uri);
    expect(screen.getByTestId('video-sheet')).toBeTruthy();
  });

  // The hook brings the cover when the server has made it; the card
  // keeps no clock of its own (a ten-second second look, until 4 Dec
  // 2026, missed a cover that took fourteen).
  it('turns from the chip into the cover when the hook has one, and asks for nothing itself', () => {
    vi.useFakeTimers();
    const page = render(<NoteVideoCard video={video} />);
    expect(screen.getByTestId('note-video').textContent).toBe('TikTok · @damdalat_');
    vi.advanceTimersByTime(60000);
    expect(cover.reload).not.toHaveBeenCalled();
    cover.state = { loaded: true, loading: false, data: COVER };
    page.rerender(<NoteVideoCard video={video} />);
    expect(screen.getByTestId('note-video').querySelector('img')?.getAttribute('src')).toBe(COVER.uri);
  });

  // Owner, 4 Dec 2026: fourteen seconds of a chip said nothing was
  // happening. While the cover is made the card holds its frame.
  describe('while its cover is being made', () => {
    it('is the cover’s frame with no picture and no words, said to be busy — and still plays', async () => {
      cover.making = true;
      render(<NoteVideoCard video={video} />);
      const frame = screen.getByTestId('note-video');
      expect(frame.textContent).toBe('');
      expect(frame.querySelector('img')).toBeNull();
      // No picture, so nothing to frost.
      expect(screen.queryByTestId('note-video-glass')).toBeNull();
      expect(frame.getAttribute('aria-busy')).toBe('true');
      expect(frame.getAttribute('aria-label')).toBe('Video by @damdalat_ on TikTok');
      web.has = true;
      fireEvent.click(frame);
      expect(await screen.findByTestId('video-sheet')).toBeTruthy();
    });

    it('gives way to the picture when it lands, in the same place', () => {
      cover.making = true;
      const page = render(<NoteVideoCard video={video} />);
      cover.making = false; cover.state = { loaded: true, loading: false, data: COVER };
      page.rerender(<NoteVideoCard video={video} />);
      const card = screen.getByTestId('note-video');
      expect(card.querySelector('img')?.getAttribute('src')).toBe(COVER.uri);
      expect(card.getAttribute('aria-busy')).toBeNull();
    });

    it('gives way to the chip when no cover came of it', () => {
      cover.making = true;
      const page = render(<NoteVideoCard video={video} />);
      cover.making = false;
      page.rerender(<NoteVideoCard video={video} />);
      expect(screen.getByTestId('note-video').textContent).toBe('TikTok · @damdalat_');
    });

    it('draws the picture it already has, whatever is being asked', () => {
      cover.making = true; cover.state = { loaded: true, loading: false, data: COVER };
      render(<NoteVideoCard video={video} />);
      expect(screen.getByTestId('note-video').querySelector('img')).not.toBeNull();
    });

    it('is never drawn by the chip alone', () => {
      cover.making = true;
      render(<NoteVideoChip video={video} />);
      expect(screen.getByTestId('note-video').textContent).toBe('TikTok · @damdalat_');
    });
  });
});
