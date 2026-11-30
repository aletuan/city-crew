// @vitest-environment jsdom
//
// Links for check-in photos: one ask for what is not held, nothing with
// the switch off, a link kept until five minutes short of its hour, and
// nothing shown that came back after the screen went. And across
// launches: the links are written down, and read back once.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '../uitest/render';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CheckinPhoto } from '../lib/checkin';
import { LINKS_KEY } from '../lib/signedLinks';

const data = vi.hoisted(() => ({
  signCheckinPhotos: vi.fn(async (paths: readonly string[]): Promise<Record<string, string>> =>
    Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`]))),
}));
vi.mock('../lib/data', () => ({ SIGNED_FOR_S: 3600, signCheckinPhotos: data.signCheckinPhotos }));

import { forgetSignedPhotos, keepLinks, useSignedPhotos } from './useSignedPhotos';

const ph = (id: string): CheckinPhoto => ({ id, path: `u1/k1/${id}.jpg`, width: 1, height: 1 });
const settle = () => act(async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); });
/** A new launch: the module's links gone, the phone's as they were. */
const relaunch = async () => {
  const phone = await AsyncStorage.getItem(LINKS_KEY);
  forgetSignedPhotos();
  if (phone) await AsyncStorage.setItem(LINKS_KEY, phone);
};
const stored = async () => JSON.parse((await AsyncStorage.getItem(LINKS_KEY)) ?? '[]') as [string, string, number][];

beforeEach(() => { forgetSignedPhotos(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-25T00:00:00Z')); });
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe('useSignedPhotos', () => {
  it('asks once for every path, the same one twice as one, and hands each its link', async () => {
    const { result } = renderHook(() => useSignedPhotos([ph('a'), ph('b'), ph('a')], true));
    expect(result.current(ph('a'))).toBeNull();
    await settle();
    expect(data.signCheckinPhotos).toHaveBeenCalledTimes(1);
    expect(data.signCheckinPhotos).toHaveBeenCalledWith(['u1/k1/a.jpg', 'u1/k1/b.jpg']);
    expect(result.current(ph('a'))).toBe('https://signed/u1/k1/a.jpg');
    expect(result.current(ph('z'))).toBeNull();
  });

  it('asks nothing, and hands nothing, with the switch off — even a link it holds', async () => {
    renderHook(() => useSignedPhotos([ph('x')], false));
    await settle();
    expect(data.signCheckinPhotos).not.toHaveBeenCalled();
    renderHook(() => useSignedPhotos([ph('a')], true));
    await settle();
    const { result } = renderHook(() => useSignedPhotos([ph('a')], false));
    await settle();
    expect(data.signCheckinPhotos).toHaveBeenCalledTimes(1);
    expect(result.current(ph('a'))).toBeNull();
  });

  it('asks nothing for no photos', async () => {
    renderHook(() => useSignedPhotos([], true));
    await settle();
    expect(data.signCheckinPhotos).not.toHaveBeenCalled();
  });

  it('asks only for what it does not hold, and again once a link is within five minutes of its hour', async () => {
    const first = renderHook(() => useSignedPhotos([ph('a')], true));
    await settle();
    first.unmount();
    vi.setSystemTime(new Date('2026-11-25T00:54:00Z'));
    const again = renderHook(({ photos }) => useSignedPhotos(photos, true), { initialProps: { photos: [ph('a'), ph('b')] } });
    await settle();
    expect(data.signCheckinPhotos).toHaveBeenLastCalledWith(['u1/k1/b.jpg']);
    again.unmount();
    vi.setSystemTime(new Date('2026-11-25T00:55:01Z'));
    renderHook(() => useSignedPhotos([ph('a'), ph('b')], true));
    await settle();
    expect(data.signCheckinPhotos).toHaveBeenLastCalledWith(['u1/k1/a.jpg']);
    expect(data.signCheckinPhotos).toHaveBeenCalledTimes(3);
  });

  it('keeps a link that came after the screen went, without drawing to it', async () => {
    let answer!: (links: Record<string, string>) => void;
    data.signCheckinPhotos.mockReturnValueOnce(new Promise((r) => { answer = r; }));
    const { unmount } = renderHook(() => useSignedPhotos([ph('a')], true));
    await settle();
    unmount();
    await act(async () => { answer({ 'u1/k1/a.jpg': 'https://late' }); });
    const { result } = renderHook(() => useSignedPhotos([ph('a')], true));
    expect(result.current(ph('a'))).toBe('https://late');
  });

  it('draws the place, as before, when signing fails', async () => {
    data.signCheckinPhotos.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useSignedPhotos([ph('a')], true));
    await settle();
    expect(result.current(ph('a'))).toBeNull();
  });

  describe('across launches', () => {
    const HOUR_LESS_MARGIN = Date.parse('2026-11-25T00:55:00Z');

    it('writes down what it signs, with the hour it is good until', async () => {
      renderHook(() => useSignedPhotos([ph('a')], true));
      await settle();
      expect(await stored()).toEqual([['u1/k1/a.jpg', 'https://signed/u1/k1/a.jpg', HOUR_LESS_MARGIN]]);
    });

    // The point of it (30 Nov 2026): the picture is on the disk under
    // its id, and a link past its hour is enough to have it drawn.
    it('hands a link from the last launch though its hour is past, and signs it again behind', async () => {
      await AsyncStorage.setItem(LINKS_KEY, JSON.stringify([['u1/k1/a.jpg', 'https://yesterday', 1]]));
      let answer!: (links: Record<string, string>) => void;
      data.signCheckinPhotos.mockReturnValueOnce(new Promise((r) => { answer = r; }));
      let draws = 0;
      const { result } = renderHook(() => { draws += 1; return useSignedPhotos([ph('a'), ph('b')], true); });
      expect(result.current(ph('a'))).toBeNull();
      await settle();
      // Drawn again for it: a link nobody redraws for is a link not shown.
      expect(draws).toBe(2);
      expect(result.current(ph('a'))).toBe('https://yesterday');
      expect(result.current(ph('b'))).toBeNull();
      expect(data.signCheckinPhotos).toHaveBeenCalledWith(['u1/k1/a.jpg', 'u1/k1/b.jpg']);
      await act(async () => { answer({ 'u1/k1/a.jpg': 'https://today', 'u1/k1/b.jpg': 'https://today-b' }); });
      expect(result.current(ph('a'))).toBe('https://today');
    });

    it('signs nothing on a launch inside the hour', async () => {
      renderHook(() => useSignedPhotos([ph('a')], true)).unmount();
      await settle();
      await relaunch();
      vi.setSystemTime(new Date('2026-11-25T00:30:00Z'));
      const { result } = renderHook(() => useSignedPhotos([ph('a')], true));
      await settle();
      expect(data.signCheckinPhotos).toHaveBeenCalledTimes(1);
      expect(result.current(ph('a'))).toBe('https://signed/u1/k1/a.jpg');
    });

    it('reads the phone once, and the second card has its link at its first frame', async () => {
      await AsyncStorage.setItem(LINKS_KEY, JSON.stringify([['u1/k1/a.jpg', 'https://yesterday', 1]]));
      vi.mocked(AsyncStorage.getItem).mockClear();
      data.signCheckinPhotos.mockReturnValue(new Promise(() => {}));
      try {
        renderHook(() => useSignedPhotos([ph('b')], true));
        await settle();
        let draws = 0;
        const { result } = renderHook(() => { draws += 1; return useSignedPhotos([ph('a')], true); });
        expect(result.current(ph('a'))).toBe('https://yesterday');
        await settle();
        expect(draws).toBe(1);
        expect(vi.mocked(AsyncStorage.getItem).mock.calls.filter(([k]) => k === LINKS_KEY).length).toBe(1);
      } finally {
        data.signCheckinPhotos.mockImplementation(async (paths: readonly string[]) =>
          Object.fromEntries(paths.map((p) => [p, `https://signed/${p}`])));
      }
    });

    it('does not put yesterday’s link over one signed this launch', async () => {
      keepLinks({ 'u1/k1/a.jpg': 'https://just-now' });
      await settle();
      // After the write above, or the phone would hold "just-now" too.
      await AsyncStorage.setItem(LINKS_KEY, JSON.stringify([['u1/k1/a.jpg', 'https://yesterday', 1]]));
      const { result } = renderHook(() => useSignedPhotos([ph('a')], true));
      await settle();
      expect(result.current(ph('a'))).toBe('https://just-now');
      expect(data.signCheckinPhotos).not.toHaveBeenCalled();
    });

    it('goes on as before on a phone that will not read or write', async () => {
      vi.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('unreadable'));
      vi.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
      const { result } = renderHook(() => useSignedPhotos([ph('a')], true));
      await settle();
      expect(result.current(ph('a'))).toBe('https://signed/u1/k1/a.jpg');
    });
  });
});
