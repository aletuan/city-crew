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
  onError: (e?: { nativeEvent?: { code?: number } }) => void;
  onHttpError: (e?: { nativeEvent?: { statusCode?: number } }) => void;
};
let given: Props;
const inject = vi.fn();
const Web = (({ ref, ...props }: Props & { ref?: React.Ref<{ injectJavaScript: (js: string) => void }> }) => {
  given = props as Props;
  React.useImperativeHandle(ref, () => ({ injectJavaScript: inject }));
  return <div data-testid="video-sheet-player" />;
}) as unknown as WebViewComponent;
const says = (m: unknown) => given.onMessage({ nativeEvent: { data: typeof m === 'string' ? m : JSON.stringify(m) } });
// A page as the injected script meets it: where it is, and nothing it
// can call unless a test gives it.
const aPage = (referrer = '') => ({
  location: { host: 'www.tiktok.com', pathname: '/player/v1/7710571301353606408', href: PLAYER },
  document: { referrer },
  URL,
});
const onClose = vi.fn();
const open = vi.spyOn(Linking, 'openURL');
const show = (v: typeof video | null = video, W: WebViewComponent | null = Web) =>
  render(<VideoSheet video={v} WebView={W} onClose={onClose} />);

beforeEach(() => { i18n.lang = 'en'; onClose.mockClear(); inject.mockClear(); open.mockReset().mockResolvedValue(undefined); });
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
    // Embedded, as the player is made to be (5 Dec 2026: opened as the
    // page itself it was answered 429): a page of ours at the app's own
    // site, the player in a frame on it, telling it that site.
    const source = given.source as { html: string; baseUrl: string };
    expect(source.baseUrl).toBe('https://aletuan.github.io/city-crew/');
    const frame = new DOMParser().parseFromString(source.html, 'text/html').querySelector('iframe')!;
    expect(frame.getAttribute('src')).toBe(PLAYER);
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(frame.getAttribute('allow')).toContain('autoplay');
    expect(frame.hasAttribute('allowfullscreen')).toBe(true);
    expect(Object.keys(source)).toEqual(['html', 'baseUrl']);
    // The trail and the bridge reach the player's frame too.
    expect(given.injectedJavaScriptBeforeContentLoadedForMainFrameOnly).toBe(false);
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
    // Our own page, which is the first thing loaded.
    expect(may({ url: 'https://aletuan.github.io/city-crew/', isTopFrame: true })).toBe(true);
    expect(may({ url: 'https://aletuan.github.io/other/', isTopFrame: true })).toBe(false);
    expect(may({ url: 'https://www.tiktok.com/@damdalat_', isTopFrame: true })).toBe(false);
    expect(may({ url: 'https://apps.apple.com/app/tiktok/id835599320', isTopFrame: true })).toBe(false);
    // Android gives no `isTopFrame`: held as the top frame.
    expect(may({ url: 'https://www.tiktok.com/@damdalat_' })).toBe(false);
    expect(may({ url: 'https://sf16-website.tiktokcdn.com/frame.html', isTopFrame: false })).toBe(true);
  });

  // The cause is written under the sentence (5 Dec 2026: every video
  // stopped playing and the sheet could not say which of three things
  // it was). Read off a screenshot; nothing is sent.
  it.each([
    ['the video is gone', () => given.onMessage({ nativeEvent: { data: JSON.stringify({ 'x-tiktok-player': true, type: 'onPlayerError', value: { errorCode: 1001, errorType: 'INVALID_VIDEO' } }) } }), 'TikTok · player 1001'],
    ['playback failed', () => given.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'onPlayerError', value: { errorCode: 3001, errorType: 'PLAYBACK_ERROR' } }) } }), 'TikTok · player 3001'],
    ['the player reports an error with no code', () => given.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'onPlayerError' }) } }), 'TikTok · player ?'],
    ['the page never loaded', () => given.onError({ nativeEvent: { code: -1009 } }), 'TikTok · load -1009'],
    ['the page never loaded, and the WebView does not say why', () => given.onError(), 'TikTok · load ?'],
    ['TikTok answered with an error', () => given.onHttpError({ nativeEvent: { statusCode: 403 } }), 'TikTok · http 403'],
    ['TikTok answered with an error the WebView gives no status for', () => given.onHttpError(), 'TikTok · http ?'],
  ])('says the video cannot be played here when %s, with the cause under it, and keeps the way out', async (_what, fail, why) => {
    show();
    expect(screen.queryByTestId('video-sheet-broken')).toBeNull();
    await act(async () => { fail(); });
    expect(screen.getByTestId('video-sheet-broken').textContent).toContain(`This video can’t be played here.${why}`);
    expect(screen.getByTestId('video-sheet-why').textContent).toBe(why);
    expect(screen.getByTestId('video-sheet-out')).toBeTruthy();
  });

  // The browser would not start it unasked: the video is there, and the
  // player is showing its play button. Covering it would hide the fix.
  it('leaves the player showing when autoplay was refused', async () => {
    show();
    await act(async () => {
      given.onMessage({ nativeEvent: { data: JSON.stringify({ 'x-tiktok-player': true, type: 'onPlayerError', value: { errorCode: 3002, errorType: 'AUTOPLAY_ERROR' } }) } });
      // The older event the player sends beside it carries no code.
      given.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'onError' }) } });
    });
    expect(screen.queryByTestId('video-sheet-broken')).toBeNull();
  });

  // ── sound ──
  //
  // A video that starts by itself starts muted (heard — not heard — on
  // the owner's phone, 3 Dec 2026). The press on the chip was the
  // reader's press on play, so the player is asked for its sound.
  describe('the sound', () => {
    const UNMUTE = expect.stringContaining("type: 'unMute'");

    it('is asked for when the player says it is ready', async () => {
      show();
      expect(inject).not.toHaveBeenCalled();
      await act(async () => { says({ 'x-tiktok-player': true, type: 'onPlayerReady' }); });
      expect(inject).toHaveBeenCalledTimes(1);
      expect(inject).toHaveBeenCalledWith(UNMUTE);
      // In the player's own words, to the window it listens on.
      expect(inject.mock.calls[0][0]).toContain("'x-tiktok-player': true");
      // To the frame the player is in — run as the page would run it.
      const posted: unknown[][] = [];
      const withFrame = { querySelector: (q: string) => (q === 'iframe' ? { contentWindow: { postMessage: (...a: unknown[]) => { posted.push(a); } } } : null) };
      new Function('document', inject.mock.calls[0][0] as string)(withFrame);
      expect(posted).toEqual([[{ 'x-tiktok-player': true, type: 'unMute' }, '*']]);
      // No frame yet, or one with no window: nothing, and no throw.
      new Function('document', inject.mock.calls[0][0] as string)({ querySelector: () => null });
      new Function('document', inject.mock.calls[0][0] as string)({ querySelector: () => ({ contentWindow: null }) });
      expect(posted).toHaveLength(1);
    });

    it('is asked for when the video starts playing, if that is the first thing heard', async () => {
      show();
      await act(async () => { says({ type: 'onStateChange', value: 3 }); says({ type: 'onStateChange', value: 2 }); });
      expect(inject).not.toHaveBeenCalled();
      await act(async () => { says({ type: 'onStateChange', value: 1 }); });
      expect(inject).toHaveBeenCalledTimes(1);
    });

    // A reader who mutes it on the player's own button is not argued with.
    it('is asked for once', async () => {
      show();
      await act(async () => {
        says({ type: 'onPlayerReady' });
        says({ type: 'onStateChange', value: 1 });
        says({ type: 'onMute', value: true });
        says({ type: 'onStateChange', value: 2 });
        says({ type: 'onStateChange', value: 1 });
      });
      expect(inject).toHaveBeenCalledTimes(1);
    });

    it('is not asked for by anything else the page says', async () => {
      show();
      await act(async () => { says({ type: 'onCurrentTime', value: { currentTime: 1, duration: 9 } }); says({ type: 'onMute', value: true }); says('not json'); says('null'); });
      expect(inject).not.toHaveBeenCalled();
    });

    it('is asked for again the next time the sheet is opened', async () => {
      const page = show();
      await act(async () => { says({ type: 'onPlayerReady' }); });
      await act(async () => { fireEvent.click(screen.getByTestId('video-sheet-close')); });
      page.rerender(<VideoSheet video={video} WebView={Web} onClose={onClose} />);
      await act(async () => { says({ type: 'onPlayerReady' }); });
      expect(inject).toHaveBeenCalledTimes(2);
    });
  });

  // The player posts to its parent, and here it has none: without this
  // the WebView hears nothing it says. Run as the page would run it.
  it('passes what the player says to its parent on to the app', () => {
    show();
    const script = given.injectedJavaScriptBeforeContentLoaded as string;
    const heard: string[] = [];
    const listeners: ((e: { data: unknown }) => void)[] = [];
    const page = {
      ...aPage(),
      addEventListener: (type: string, fn: (e: { data: unknown }) => void) => { if (type === 'message') listeners.push(fn); },
      ReactNativeWebView: { postMessage: (m: string) => { heard.push(m); } } as { postMessage: (m: string) => void } | undefined,
    };
    new Function('window', script)(page);
    // The trail's first line, about the page itself; the player's follow.
    heard.length = 0;
    // In a frame of the player's it listens for nothing: once is enough.
    const inner: unknown[] = [];
    const framed = { ...aPage(), top: {}, addEventListener: (type: string) => { if (type === 'message') inner.push(type); }, ReactNativeWebView: { postMessage: () => {} } };
    new Function('window', script)(framed);
    expect(inner).toEqual([]);
    // The top frame is its own top.
    const top: Record<string, unknown> = { ...aPage(), addEventListener: (type: string) => { if (type === 'message') inner.push(type); }, ReactNativeWebView: { postMessage: () => {} } };
    top.top = top;
    new Function('window', script)(top);
    expect(inner).toEqual(['message']);
    expect(listeners).toHaveLength(1);
    const say = (data: unknown) => listeners[0]({ data });
    say({ 'x-tiktok-player': true, type: 'onPlayerError', value: { errorCode: 1001 } });
    say('{"type":"onPlayerReady"}');
    say(null);
    expect(heard).toEqual(['{"x-tiktok-player":true,"type":"onPlayerError","value":{"errorCode":1001}}', '{"type":"onPlayerReady"}']);
    // A page the app is no longer listening to, and a message that will
    // not serialise: neither throws into TikTok's own script.
    const loop: Record<string, unknown> = {}; loop.self = loop;
    expect(() => say(loop)).not.toThrow();
    page.ReactNativeWebView = undefined;
    expect(() => say({ type: 'onPlayerReady' })).not.toThrow();
    expect(heard).toHaveLength(2);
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

  // ── the trail ──
  //
  // `player 2005` said TikTok's player gave up and not what it had been
  // refused (5 Dec 2026). The page's own account goes under the cause.
  describe('the trail under a video that would not play', () => {
    type Page = ReturnType<typeof aPage> & Record<string, unknown>;
    const run = (page: Page) => {
      show();
      const heard: unknown[] = [];
      const errors: ((e: unknown) => void)[] = [];
      Object.assign(page, {
        addEventListener: (type: string, fn: (e: unknown) => void) => { if (type === 'error') errors.push(fn); },
        ReactNativeWebView: { postMessage: (m: string) => { heard.push(JSON.parse(m)); } },
      });
      new Function('window', given.injectedJavaScriptBeforeContentLoaded as string)(page);
      return { heard, errors };
    };

    it('says where the page is and that nothing embeds it', () => {
      expect(run(aPage()).heard).toEqual([{ cc: 'page', at: 'www.tiktok.com/player/v1/7710571301353606408', ref: '' }]);
      // A referrer is named by its host and path, never its query.
      expect(run(aPage('https://citycrew.app/v?token=abc')).heard).toEqual([
        { cc: 'page', at: 'www.tiktok.com/player/v1/7710571301353606408', ref: 'citycrew.app/v' },
      ]);
    });

    it('reports a fetch that was refused or never answered, without its query, and passes the answer on untouched', async () => {
      const refused = { ok: false, status: 429 }; const fine = { ok: true, status: 200 };
      const fetch = vi.fn()
        .mockResolvedValueOnce(refused).mockResolvedValueOnce(fine).mockRejectedValueOnce(new Error('offline'));
      const page: Page = { ...aPage(), fetch };
      const { heard } = run(page);
      heard.length = 0;
      const ask = page.fetch as (u: unknown) => Promise<unknown>;
      await expect(ask('/player/api/v1/items?item_ids=1&msToken=secret')).resolves.toBe(refused);
      await expect(ask({ url: 'https://v16.tiktokcdn.com/video/x.mp4?sig=1' })).resolves.toBe(fine);
      await expect(ask('https://v16.tiktokcdn.com/video/y.mp4')).rejects.toThrow('offline');
      expect(heard).toEqual([
        { cc: 'net', s: 429, u: 'www.tiktok.com/player/api/v1/items' },
        { cc: 'net', s: 0, u: 'v16.tiktokcdn.com/video/y.mp4' },
      ]);
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it('reports an XHR that was refused or never answered, and opens it as the page asked', () => {
      const opened: unknown[][] = [];
      class Xhr {
        status = 0; ended: (() => void)[] = [];
        addEventListener(_t: string, fn: () => void) { this.ended.push(fn); }
        open(...args: unknown[]) { opened.push(args); return 'opened'; }
        end(status: number) { this.status = status; for (const fn of this.ended) fn.call(this); }
      }
      const { heard } = run({ ...aPage(), XMLHttpRequest: Xhr });
      heard.length = 0;
      const one = new Xhr(); expect(one.open('GET', '/api/a?x=1', true)).toBe('opened'); one.end(403);
      const two = new Xhr(); two.open('GET', '/api/b'); two.end(200);
      const three = new Xhr(); three.open('GET', '/api/c'); three.end(0);
      expect(opened[0]).toEqual(['GET', '/api/a?x=1', true]);
      expect(heard).toEqual([
        { cc: 'net', s: 403, u: 'www.tiktok.com/api/a' },
        { cc: 'net', s: 0, u: 'www.tiktok.com/api/c' },
      ]);
    });

    it('reports a script error by its first words, and survives one with none', () => {
      const { heard, errors } = run(aPage());
      heard.length = 0;
      errors[0]({ message: 'x'.repeat(80) });
      errors[0](null);
      expect(heard).toEqual([{ cc: 'js', m: 'x'.repeat(60) }, { cc: 'js', m: '' }]);
    });

    it('says "?" for an address it cannot read, and is silent with no app to tell', () => {
      const fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
      const page: Page = { ...aPage(), fetch, URL: function () { throw new Error('no'); } as unknown as typeof URL };
      const { heard } = run(page);
      heard.length = 0;
      return (page.fetch as (u: unknown) => Promise<unknown>)('x').then(() => {
        expect(heard).toEqual([{ cc: 'net', s: 500, u: '?' }]);
        page.ReactNativeWebView = undefined;
        return (page.fetch as (u: unknown) => Promise<unknown>)('x');
      }).then(() => expect(heard).toHaveLength(1));
    });

    it('is drawn under the cause: the page, what was refused, the player’s events — the last twelve, none of the clock', async () => {
      show();
      await act(async () => {
        says({ cc: 'page', at: 'www.tiktok.com/player/v1/1', ref: '' });
        says({ type: 'onCurrentTime', value: { currentTime: 1 } });
        says({ cc: 'net', s: 429, u: 'www.tiktok.com/player/api/v1/items' });
        says({ cc: 'js', m: 'boom' });
        says({ type: 'onPlayerReady' });
        says('not json');
        says({ type: 'onPlayerError', value: { errorCode: 2005, errorType: 'TOO_MANY_REQUESTS' } });
      });
      const lines = screen.getByTestId('video-sheet-trail').textContent!.split('\n');
      expect(lines.map((l) => l.replace(/^\+\d+\.\ds /, ''))).toEqual([
        'page www.tiktok.com/player/v1/1 ref:-',
        'net 429 www.tiktok.com/player/api/v1/items',
        'js boom',
        'onPlayerReady',
        'onPlayerError {"errorCode":2005,"errorType":"TOO_MANY_REQUESTS"}',
      ]);
      expect(lines.every((l) => /^\+\d+\.\ds /.test(l) && l.length <= 72)).toBe(true);
    });

    it('keeps the last twelve lines, and starts again on the next opening', async () => {
      show();
      await act(async () => {
        for (let i = 0; i < 15; i += 1) says({ cc: 'net', s: 400 + i, u: 'a' });
        says({ type: 'onPlayerError', value: { errorCode: 2001 } });
      });
      const lines = screen.getByTestId('video-sheet-trail').textContent!.split('\n');
      expect(lines).toHaveLength(12);
      expect(lines[0]).toContain('net 404');
      await act(async () => { fireEvent.click(screen.getByTestId('video-sheet-close')); });
      await act(async () => { given.onHttpError({ nativeEvent: { statusCode: 500 } }); });
      expect(screen.queryByTestId('video-sheet-trail')).toBeNull();
    });
  });
});
