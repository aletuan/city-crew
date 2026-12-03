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

import { NoteVideoChip, NoteVideoMark } from './NoteVideo';

const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
const video = videoIn(`${FULL}?_r=1&_t=ZS-9BtZMIqaeiC`).video!;
const open = vi.spyOn(Linking, 'openURL');

beforeEach(() => { i18n.lang = 'en'; web.has = false; web.loaded = 0; open.mockReset().mockResolvedValue(undefined); });
afterEach(cleanup);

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
