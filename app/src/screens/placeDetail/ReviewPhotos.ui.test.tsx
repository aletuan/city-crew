// @vitest-environment jsdom
//
// A review's photos put in order by hand (owner, 14 Dec 2026): who may
// hold one, where a drag lands, what is asked of the server and of the
// page around the row, and what a refusal leaves behind. Through
// `GuestReviews`, which is the only thing that draws the row.

import React from 'react';
import { Alert, PanResponder, type PanResponderCallbacks } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, propsWhere, render, screen, waitFor } from '../../uitest/render';

const data = vi.hoisted(() => ({
  reviews: null as unknown,
  fetchGuestReviews: vi.fn(),
  orderCheckinPhotos: vi.fn(async (_id: string, _ids: readonly string[]) => {}),
  removeCheckinPhoto: vi.fn(async (_id: string) => {}),
}));
vi.mock('../../lib/data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fetchGuestReviews: async (slug: string) => { data.fetchGuestReviews(slug); return data.reviews; },
  orderCheckinPhotos: data.orderCheckinPhotos,
  removeCheckinPhoto: data.removeCheckinPhoto,
  signCheckinPhotos: async (paths: readonly string[]) => Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`])),
  useVideoPreview: () => ({ loaded: true, loading: false, error: null, data: null, loadedAt: null, fromCache: false, reload: () => {} }),
}));
const mine = vi.hoisted(() => ({ loaded: true, data: [] as unknown[], reload: vi.fn() }));
vi.mock('../../lib/checkins', () => ({ useMyCheckins: () => mine }));
const who = vi.hoisted(() => ({ editor: false }));
vi.mock('../../lib/useGuideGrant', () => ({ useIsEditor: () => who.editor }));
vi.mock('../../lib/webview', () => ({ loadWebView: async () => null }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
// The row's responder, as it was made: the drag is driven through it.
const responder = vi.hoisted(() => ({ config: null as null | PanResponderCallbacks }));
const realCreate = PanResponder.create.bind(PanResponder);
vi.spyOn(PanResponder, 'create').mockImplementation((config) => {
  responder.config = config;
  return realCreate(config);
});
const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => {});

import { forgetSignedPhotos } from '../../components/useSignedPhotos';
import { TILE_GAP } from '../../components/VisitPhotos';
import { GuestReviews } from './GuestReviews';

const ph = (id: string) => ({ id, path: `lan/k1/${id}.jpg`, width: 1200, height: 900 });
const review = (photos = ['p1', 'p2', 'p3']) => ({
  id: 'k1', user_id: 'u2', handle: 'lan', full_name: 'Lan Pham', avatar_url: null,
  day: '2026-11-24', note: 'Omurice, soft.', photos: photos.map(ph), likes: 2, liked: false,
});
const onHold = vi.fn();
const onArrangeable = vi.fn();
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const show = async () => {
  render(<GuestReviews slug="omu" onHold={onHold} onArrangeable={onArrangeable} />);
  await settle();
  await waitFor(() => expect(document.querySelectorAll('img').length).toBeGreaterThan(0));
};
/** The photos as the row draws them, by the id in each one's link. */
const drawn = () => [...screen.getByTestId('guest-review-photos').querySelectorAll('img')]
  .map((img) => /(p\d)\.jpg/.exec(img.getAttribute('src') ?? '')?.[1]);

type Tile = {
  onLongPress?: (e: unknown) => void; onPressOut?: () => void;
  accessibilityActions?: { name: string }[]; onAccessibilityAction?: (e: unknown) => void;
};
const tile = (n: number) => propsWhere((p) => p.testID === 'guest-review-photo' && p.accessibilityLabel === `Photo ${n}`) as Tile;
// The row is 326pt across on a 393pt phone: three tiles of 102 and two
// gaps of 10, so a tile's pitch is 112.
const ROW = 326;
const PITCH = (ROW + TILE_GAP) / 3;
const X0 = 300;
const Y0 = 480;
const evt = {} as never;
const cfg = () => responder.config!;
const at = (dx: number) => ({ moveX: X0 + dx, moveY: Y0 }) as never;
const measure = () => act(() => {
  (propsWhere((p) => p.testID === 'guest-review-photos') as { onLayout: (e: unknown) => void })
    .onLayout({ nativeEvent: { layout: { width: ROW } } });
});
/** Hold photo `n`, carry it `cells` tiles across, and let go. */
const drag = async (n: number, cells: number) => {
  measure();
  act(() => { tile(n).onLongPress!({ nativeEvent: { pageX: X0, pageY: Y0 } }); });
  act(() => {
    expect(cfg().onMoveShouldSetPanResponderCapture!(evt, at(0))).toBe(true);
    cfg().onPanResponderGrant!(evt, at(0));
    tile(n).onPressOut!();
  });
  act(() => { cfg().onPanResponderMove!(evt, at(cells * PITCH)); });
  act(() => { cfg().onPanResponderRelease!(evt, at(0)); });
  await settle();
};

beforeEach(() => {
  mine.data = [];
  mine.reload.mockClear();
  who.editor = false;
  data.reviews = { count: 1, visits: [review()] };
  data.fetchGuestReviews.mockClear();
  data.orderCheckinPhotos.mockReset().mockResolvedValue(undefined);
  data.removeCheckinPhoto.mockReset().mockResolvedValue(undefined);
  onHold.mockClear();
  onArrangeable.mockClear();
  alert.mockClear();
  forgetSignedPhotos();
});
afterEach(cleanup);

describe('a review’s photos, put in order', () => {
  it('gives a reader who is neither its owner nor the desk nothing to hold', async () => {
    await show();
    expect(tile(1).onLongPress).toBeUndefined();
    expect(tile(1).accessibilityActions).toBeUndefined();
    expect(onArrangeable).toHaveBeenLastCalledWith(false);
    expect(cfg().onMoveShouldSetPanResponderCapture!(evt, at(0))).toBe(false);
  });

  it('lets its owner carry the third photo to the front: drawn at once, asked of the server, their visits read again', async () => {
    mine.data = [{ id: 'k1', place_slug: 'omu', at: '2026-11-24T05:00:00Z', photos: [] }];
    await show();
    expect(onArrangeable).toHaveBeenLastCalledWith(true);
    expect(drawn()).toEqual(['p1', 'p2', 'p3']);
    await drag(3, -2);
    expect(data.orderCheckinPhotos).toHaveBeenCalledExactlyOnceWith('k1', ['p3', 'p1', 'p2']);
    expect(drawn()).toEqual(['p3', 'p1', 'p2']);
    expect(mine.reload).toHaveBeenCalledTimes(1);
  });

  it('holds the page still while a photo is up, and lets it go when the photo lands', async () => {
    who.editor = true;
    await show();
    measure();
    act(() => { tile(2).onLongPress!({ nativeEvent: { pageX: X0, pageY: Y0 } }); });
    expect(onHold).toHaveBeenLastCalledWith(true);
    // Put down where it was picked up: nothing asked, and the page let go.
    act(() => { tile(2).onPressOut!(); });
    expect(onHold).toHaveBeenLastCalledWith(false);
    expect(data.orderCheckinPhotos).not.toHaveBeenCalled();
  });

  it('lets the desk order somebody else’s, and reads the reviews again', async () => {
    who.editor = true;
    await show();
    expect(onArrangeable).toHaveBeenLastCalledWith(true);
    data.fetchGuestReviews.mockClear();
    await drag(1, 1);
    expect(data.orderCheckinPhotos).toHaveBeenCalledExactlyOnceWith('k1', ['p2', 'p1', 'p3']);
    expect(mine.reload).not.toHaveBeenCalled();
    expect(data.fetchGuestReviews).toHaveBeenCalledTimes(1);
  });

  it('has no order to change with one photo, whoever is looking', async () => {
    who.editor = true;
    data.reviews = { count: 1, visits: [review(['p1'])] };
    await show();
    expect(tile(1).onLongPress).toBeUndefined();
    expect(onArrangeable).toHaveBeenLastCalledWith(false);
  });

  it('puts the photos back and says so when the server refuses', async () => {
    who.editor = true;
    data.orderCheckinPhotos.mockRejectedValue(new Error('photo:not_yours'));
    await show();
    await drag(3, -2);
    expect(drawn()).toEqual(['p1', 'p2', 'p3']);
    expect(alert).toHaveBeenCalledExactlyOnceWith('Could not change the order');
    expect(data.fetchGuestReviews).toHaveBeenCalledTimes(1);
  });

  it('offers VoiceOver the same move a step at a time, and none past either end', async () => {
    who.editor = true;
    await show();
    expect(tile(1).accessibilityActions!.map((a) => a.name)).toEqual(['moveDown']);
    expect(tile(2).accessibilityActions!.map((a) => a.name)).toEqual(['moveUp', 'moveDown']);
    expect(tile(3).accessibilityActions!.map((a) => a.name)).toEqual(['moveUp']);
    act(() => { tile(3).onAccessibilityAction!({ nativeEvent: { actionName: 'moveUp' } }); });
    await settle();
    expect(data.orderCheckinPhotos).toHaveBeenCalledExactlyOnceWith('k1', ['p1', 'p3', 'p2']);
    act(() => { tile(1).onAccessibilityAction!({ nativeEvent: { actionName: 'moveDown' } }); });
    await settle();
    expect(data.orderCheckinPhotos).toHaveBeenLastCalledWith('k1', ['p3', 'p1', 'p2']);
  });

  it('lets the page go if the row leaves with a photo still up', async () => {
    who.editor = true;
    await show();
    act(() => { tile(2).onLongPress!({ nativeEvent: { pageX: X0, pageY: Y0 } }); });
    expect(onHold).toHaveBeenLastCalledWith(true);
    cleanup();
    expect(onHold).toHaveBeenLastCalledWith(false);
  });
});

// The arranging mode on a review's photos, and the ✕ that deletes one
// (owner, 14 Dec 2026).
describe('a review’s photos, arranged and taken away', () => {
  /** Hold photo `n` and put it down where it was: the mode, nothing moved. */
  const hold = (n: number) => {
    act(() => { tile(n).onLongPress!({ nativeEvent: { pageX: X0, pageY: Y0 } }); });
    act(() => { tile(n).onPressOut!(); });
  };
  const badges = () => screen.queryAllByTestId('guest-review-remove');
  type Asked = [string, string | undefined, { text: string; style: string; onPress?: () => void }[]];
  const asked = () => alert.mock.calls.at(-1) as unknown as Asked;
  const answer = (word: string) => act(() => { asked()[2].find((b) => b.text === word)!.onPress?.(); });
  const mineHere = () => { mine.data = [{ id: 'k1', place_slug: 'omu', at: '2026-11-24T05:00:00Z', photos: [] }]; };

  it('begins at the first hold and outlasts it: a ✕ on each photo, and "Done" at the review’s foot', async () => {
    mineHere();
    await show();
    expect(badges()).toHaveLength(0);
    expect(screen.queryByTestId('guest-review-done')).toBeNull();
    hold(2);
    expect(badges()).toHaveLength(3);
    expect(badges()[0].getAttribute('aria-label')).toBe('Remove photo 1');
    expect(screen.getByTestId('guest-review-done').textContent).toBe('Done');
    expect(data.orderCheckinPhotos).not.toHaveBeenCalled();
  });

  it('opens no photo while it lasts, and opens them again after "Done"', async () => {
    mineHere();
    await show();
    hold(1);
    expect((tile(1) as { onPress?: () => void }).onPress).toBeUndefined();
    fireEvent.click(screen.getByTestId('guest-review-done'));
    expect(badges()).toHaveLength(0);
    expect((tile(1) as { onPress?: () => void }).onPress).toBeTypeOf('function');
  });

  it('asks its owner before a photo goes, in the check-in sheet’s words, and does nothing on Cancel', async () => {
    mineHere();
    await show();
    hold(1);
    fireEvent.click(badges()[2]);
    expect(asked()[0]).toBe('Remove this photo?');
    // Their own: nothing to add about whose it is.
    expect(asked()[1]).toBeUndefined();
    expect(asked()[2].map((b) => [b.text, b.style])).toEqual([['Cancel', 'cancel'], ['Remove', 'destructive']]);
    answer('Cancel');
    await settle();
    expect(data.removeCheckinPhoto).not.toHaveBeenCalled();
    expect(drawn()).toEqual(['p1', 'p2', 'p3']);
  });

  it('deletes on "Remove": gone at once, asked of the server, the owner’s visits read again', async () => {
    mineHere();
    await show();
    hold(1);
    fireEvent.click(badges()[2]);
    answer('Remove');
    expect(drawn()).toEqual(['p1', 'p2']);
    await settle();
    expect(data.removeCheckinPhoto).toHaveBeenCalledExactlyOnceWith('p3');
    expect(mine.reload).toHaveBeenCalledTimes(1);
    // Two left: still an order to arrange, and the mode goes on.
    expect(badges()).toHaveLength(2);
  });

  it('tells the desk whose photo it is and that it does not come back, and reads the reviews again', async () => {
    who.editor = true;
    await show();
    hold(1);
    fireEvent.click(badges()[0]);
    expect(asked()[1]).toBe('Lan Pham’s photo will be deleted for good.');
    data.fetchGuestReviews.mockClear();
    answer('Remove');
    await settle();
    expect(data.removeCheckinPhoto).toHaveBeenCalledExactlyOnceWith('p1');
    expect(mine.reload).not.toHaveBeenCalled();
    expect(data.fetchGuestReviews).toHaveBeenCalledTimes(1);
  });

  it('names a guest with no name by their handle', async () => {
    who.editor = true;
    data.reviews = { count: 1, visits: [{ ...review(), full_name: '' }] };
    await show();
    hold(1);
    fireEvent.click(badges()[0]);
    expect(asked()[1]).toBe('@lan’s photo will be deleted for good.');
  });

  it('draws the photo again and says so when it could not be deleted', async () => {
    who.editor = true;
    data.removeCheckinPhoto.mockRejectedValue(new Error('offline'));
    await show();
    hold(1);
    fireEvent.click(badges()[1]);
    answer('Remove');
    await settle();
    expect(drawn()).toEqual(['p1', 'p2', 'p3']);
    expect(alert).toHaveBeenLastCalledWith('Could not remove the photo');
  });

  it('ends by itself at one photo left, which has no order and so no ✕', async () => {
    who.editor = true;
    data.reviews = { count: 1, visits: [review(['p1', 'p2'])] };
    await show();
    hold(1);
    fireEvent.click(badges()[1]);
    answer('Remove');
    await settle();
    expect(badges()).toHaveLength(0);
    expect(screen.queryByTestId('guest-review-done')).toBeNull();
    expect(onArrangeable).toHaveBeenLastCalledWith(false);
  });
});
