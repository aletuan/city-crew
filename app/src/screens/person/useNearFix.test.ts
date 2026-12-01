// @vitest-environment jsdom
//
// Where the phone is, for the check-in picker (N3 of
// docs/profile-create-plan.md): read at once when location is already
// allowed, offered and not asked when it is not, and nothing — quietly —
// when refused or when no fix is to be had.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { FIX_MAX_AGE_MS, FIX_WITHIN_M, useNearFix } from './useNearFix';

const loc = vi.hoisted(() => ({
  held: vi.fn(async (): Promise<{ status: string }> => ({ status: 'granted' })),
  ask: vi.fn(async (): Promise<{ status: string }> => ({ status: 'granted' })),
  last: vi.fn(async (_o?: unknown): Promise<{ coords: { latitude: number; longitude: number } } | null> => null),
  now: vi.fn(async (_o?: unknown): Promise<{ coords: { latitude: number; longitude: number } }> => ({ coords: { latitude: 10.78, longitude: 106.7 } })),
}));
vi.mock('expo-location', () => ({
  Accuracy: { Low: 2, Balanced: 3 },
  getForegroundPermissionsAsync: loc.held,
  requestForegroundPermissionsAsync: loc.ask,
  getLastKnownPositionAsync: loc.last,
  getCurrentPositionAsync: loc.now,
}));

beforeEach(() => {
  loc.held.mockReset().mockResolvedValue({ status: 'granted' });
  loc.ask.mockReset().mockResolvedValue({ status: 'granted' });
  loc.last.mockReset().mockResolvedValue(null);
  loc.now.mockReset().mockResolvedValue({ coords: { latitude: 10.78, longitude: 106.7 } });
});

describe('useNearFix', () => {
  it('reads nothing while the sheet is down', async () => {
    const { result } = renderHook(() => useNearFix(false));
    await act(async () => {});
    expect(result.current.state).toBe('idle');
    expect(loc.held).not.toHaveBeenCalled();
  });

  it('finds the phone at once where location is already allowed, without asking', async () => {
    const { result } = renderHook(() => useNearFix(true));
    await waitFor(() => expect(result.current.state).toBe('found'));
    expect(result.current.at).toEqual({ lat: 10.78, lng: 106.7 });
    expect(loc.ask).not.toHaveBeenCalled();
    expect(loc.now).toHaveBeenCalledWith({ accuracy: 3 });
  });

  it('takes the fix the phone holds when it is fresh and fine enough, and reads no new one', async () => {
    loc.last.mockResolvedValue({ coords: { latitude: 21.03, longitude: 105.85 } });
    const { result } = renderHook(() => useNearFix(true));
    await waitFor(() => expect(result.current.at).toEqual({ lat: 21.03, lng: 105.85 }));
    expect(loc.last).toHaveBeenCalledWith({ maxAge: FIX_MAX_AGE_MS, requiredAccuracy: FIX_WITHIN_M });
    expect(loc.now).not.toHaveBeenCalled();
  });

  it('reads a new fix when the kept one cannot be read', async () => {
    loc.last.mockRejectedValue(new Error('no provider'));
    const { result } = renderHook(() => useNearFix(true));
    await waitFor(() => expect(result.current.state).toBe('found'));
  });

  it('offers, and does not ask, where location is not allowed yet', async () => {
    loc.held.mockResolvedValue({ status: 'undetermined' });
    const { result } = renderHook(() => useNearFix(true));
    await waitFor(() => expect(result.current.state).toBe('ask'));
    expect(loc.ask).not.toHaveBeenCalled();
    expect(loc.last).not.toHaveBeenCalled();
    expect(result.current.at).toBeNull();
  });

  it('asks on the row’s press, and finds the phone once allowed', async () => {
    loc.held.mockResolvedValue({ status: 'undetermined' });
    const { result } = renderHook(() => useNearFix(true));
    await waitFor(() => expect(result.current.state).toBe('ask'));
    act(() => result.current.allow());
    await waitFor(() => expect(result.current.state).toBe('found'));
    expect(loc.ask).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['refused', () => { loc.held.mockResolvedValue({ status: 'denied' }); loc.ask.mockResolvedValue({ status: 'denied' }); }, true],
    ['the question itself failing', () => { loc.held.mockResolvedValue({ status: 'undetermined' }); loc.ask.mockRejectedValue(new Error('x')); }, true],
    ['no fix to be had', () => { loc.now.mockRejectedValue(new Error('timeout')); }, false],
    ['the permission not readable', () => { loc.held.mockRejectedValue(new Error('x')); }, false],
  ] as const)('is nothing to draw on %s', async (_, arrange, press) => {
    arrange();
    const { result } = renderHook(() => useNearFix(true));
    if (press) {
      await waitFor(() => expect(result.current.state).toBe('ask'));
      act(() => result.current.allow());
    }
    await waitFor(() => expect(result.current.state).toBe('none'));
    expect(result.current.at).toBeNull();
  });

  it('forgets the fix when the sheet goes down, and reads again when it comes back', async () => {
    const { result, rerender } = renderHook(({ on }) => useNearFix(on), { initialProps: { on: true } });
    await waitFor(() => expect(result.current.state).toBe('found'));
    rerender({ on: false });
    expect(result.current.state).toBe('idle');
    expect(result.current.at).toBeNull();
    rerender({ on: true });
    await waitFor(() => expect(result.current.state).toBe('found'));
    expect(loc.held).toHaveBeenCalledTimes(2);
  });

  // An answer for a sheet that has closed is not the next sheet's.
  it('drops an answer that comes after the sheet has gone', async () => {
    let fix!: (v: { coords: { latitude: number; longitude: number } }) => void;
    loc.now.mockReturnValue(new Promise((r) => { fix = r; }));
    const { result, rerender } = renderHook(({ on }) => useNearFix(on), { initialProps: { on: true } });
    await waitFor(() => expect(result.current.state).toBe('finding'));
    rerender({ on: false });
    await act(async () => { fix({ coords: { latitude: 1, longitude: 2 } }); });
    expect(result.current.state).toBe('idle');
    expect(result.current.at).toBeNull();
  });

  it('drops a permission answered after the sheet has gone, held or asked', async () => {
    let held!: (v: { status: string }) => void;
    loc.held.mockReturnValueOnce(new Promise((r) => { held = r; }));
    const { result, rerender } = renderHook(({ on }) => useNearFix(on), { initialProps: { on: true } });
    rerender({ on: false });
    await act(async () => { held({ status: 'granted' }); });
    expect(result.current.state).toBe('idle');
    expect(loc.last).not.toHaveBeenCalled();

    loc.held.mockResolvedValue({ status: 'undetermined' });
    let asked!: (v: { status: string }) => void;
    loc.ask.mockReturnValueOnce(new Promise((r) => { asked = r; }));
    rerender({ on: true });
    await waitFor(() => expect(result.current.state).toBe('ask'));
    act(() => result.current.allow());
    rerender({ on: false });
    await act(async () => { asked({ status: 'granted' }); });
    expect(result.current.state).toBe('idle');
    expect(loc.last).not.toHaveBeenCalled();
  });

  it('drops a failure that comes after the sheet has gone', async () => {
    let fail!: (e: Error) => void;
    loc.held.mockReturnValueOnce(new Promise((_, rej) => { fail = rej; }));
    const { result, rerender } = renderHook(({ on }) => useNearFix(on), { initialProps: { on: true } });
    rerender({ on: false });
    await act(async () => { fail(new Error('late')); });
    expect(result.current.state).toBe('idle');

    loc.held.mockResolvedValue({ status: 'undetermined' });
    let failAsk!: (e: Error) => void;
    loc.ask.mockReturnValueOnce(new Promise((_, rej) => { failAsk = rej; }));
    rerender({ on: true });
    await waitFor(() => expect(result.current.state).toBe('ask'));
    act(() => result.current.allow());
    rerender({ on: false });
    await act(async () => { failAsk(new Error('late')); });
    expect(result.current.state).toBe('idle');
  });
});
