// @vitest-environment jsdom
//
// The sheet a video plays in: what it loads and how, who it says made the
// video, the two ways out, what its frame may and may not load, and what
// it says when the player cannot play. The WebView is a stand-in that
// writes down the props it was given — the real one is a native view.

import React from 'react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '../uitest/render';
import { videoIn } from '../lib/noteVideo';
import type { WebViewComponent } from '../lib/webview';

const i18n = vi.hoisted(() => ({ lang: 'en' }));
vi.mock('../lib/i18n', () => ({ useI18n: () => ({ lang: i18n.lang, t: (en: string, vi?: string) => (i18n.lang === 'vi' ? vi : en) ?? en }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 0, right: 0 }) }));

import VideoSheet from './VideoSheet';

const FULL = 'https://www.tiktok.com/@damdalat_/video/7710571301353606408';
const PLAYER = 'https://www.tiktok.com/player/v1/7710571301353606408?autoplay=1&rel=0';
const video = videoIn(FULL).video!;
type Props = Record<string, unknown> & {
  onShouldStartLoadWithRequest: (req: { url: string; isTopFrame?: boolean }) => boolean;
  onMessage: (e: { nativeEvent: { data: string } }) => void;
  onError: () => void; onHttpError: () => void;
};
let given: Props;
const Web = ((props: Props) => { given = props; return <div data-testid="video-sheet-player" />; }) as unknown as WebViewComponent;
const onClose = vi.fn();
const open = vi.spyOn(Linking, 'openURL');
const show = (v: typeof video | null = video, W: WebViewComponent | null = Web) =>
  render(<VideoSheet video={v} WebView={W} onClose={onClose} />);

beforeEach(() => { i18n.lang = 'en'; onClose.mockClear(); open.mockReset().mockResolvedValue(undefined); });
afterEach(cleanup);

describe('VideoSheet', () => {
  it('is not there without a video, or without a WebView to play it in', () => {
    show(null);
    expect(screen.queryByTestId('video-sheet')).toBeNull();
    cleanup();
    show(video, null);
    expect(screen.queryByTestId('video-sheet')).toBeNull();
  });

  it('loads the service’s player for the post, playing inline and at once, and keeping nothing', () => {
    show();
    expect(given.source).toEqual({ uri: PLAYER });
    expect(given).toMatchObject({ allowsInlineMediaPlayback: true, mediaPlaybackRequiresUserAction: false, incognito: true });
  });

  it('says who made the video and where it is from, and offers it there', async () => {
    show();
    expect(screen.getByTestId('video-sheet-who').textContent).toBe('@damdalat_ · TikTok');
    const out = screen.getByTestId('video-sheet-out');
    expect(out.textContent).toBe('Open in TikTok');
    await act(async () => { fireEvent.click(out); });
    // The creator and the post: the address the note holds, never the player's.
    expect(open).toHaveBeenCalledWith(FULL);
    cleanup();
    i18n.lang = 'vi';
    show();
    expect(screen.getByTestId('video-sheet-out').textContent).toBe('Mở trong TikTok');
  });

  it('closes on its ×', async () => {
    show();
    await act(async () => { fireEvent.click(screen.getByTestId('video-sheet-close')); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // The sheet is a player, not a browser: the top frame stays on the
  // player's address; what the page loads inside itself is its own.
  it('holds the top frame to the player, and lets the page’s own frames load', () => {
    show();
    const may = given.onShouldStartLoadWithRequest;
    expect(may({ url: PLAYER, isTopFrame: true })).toBe(true);
    expect(may({ url: 'https://www.tiktok.com/@damdalat_', isTopFrame: true })).toBe(false);
    expect(may({ url: 'https://apps.apple.com/app/tiktok/id835599320', isTopFrame: true })).toBe(false);
    // Android gives no `isTopFrame`: held as the top frame.
    expect(may({ url: 'https://www.tiktok.com/@damdalat_' })).toBe(false);
    expect(may({ url: 'https://sf16-website.tiktokcdn.com/frame.html', isTopFrame: false })).toBe(true);
  });

  it.each([
    ['the player reports it cannot play', () => given.onMessage({ nativeEvent: { data: JSON.stringify({ 'x-tiktok-player': true, type: 'onPlayerError', value: 1001 }) } })],
    ['the player reports it the older way', () => given.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'onError' }) } })],
    ['the page never loaded', () => given.onError()],
    ['TikTok answered with an error', () => given.onHttpError()],
  ])('says the video cannot be played here when %s, and keeps the way out', async (_what, fail) => {
    show();
    expect(screen.queryByTestId('video-sheet-broken')).toBeNull();
    await act(async () => { fail(); });
    expect(screen.getByTestId('video-sheet-broken').textContent).toBe('This video can’t be played here.');
    expect(screen.getByTestId('video-sheet-out')).toBeTruthy();
  });

  it('is not told so by the player’s other messages, or by a message that is not one', async () => {
    show();
    await act(async () => {
      given.onMessage({ nativeEvent: { data: JSON.stringify({ 'x-tiktok-player': true, type: 'onStateChange', value: 1 }) } });
      given.onMessage({ nativeEvent: { data: 'not json' } });
      given.onMessage({ nativeEvent: { data: 'null' } });
    });
    expect(screen.queryByTestId('video-sheet-broken')).toBeNull();
  });

  it('forgets a failure when it is closed', async () => {
    const page = show();
    await act(async () => { given.onError(); });
    await act(async () => { fireEvent.click(screen.getByTestId('video-sheet-close')); });
    page.rerender(<VideoSheet video={video} WebView={Web} onClose={onClose} />);
    expect(screen.queryByTestId('video-sheet-broken')).toBeNull();
  });
});
