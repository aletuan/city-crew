import { beforeEach, describe, expect, it, vi } from 'vitest';

const loc = vi.hoisted(() => ({
  getForegroundPermissionsAsync: vi.fn(),
  requestForegroundPermissionsAsync: vi.fn(),
  getLastKnownPositionAsync: vi.fn(),
  getCurrentPositionAsync: vi.fn(),
}));
vi.mock('expo-location', () => ({ Accuracy: { Low: 1 }, ...loc }));

import { readerFix } from './readerFix';

const at = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } });

beforeEach(() => {
  for (const f of Object.values(loc)) f.mockReset();
  loc.getForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
});

describe('readerFix', () => {
  it('uses a permission already held, and the last position the phone knew', async () => {
    loc.getLastKnownPositionAsync.mockResolvedValue(at(21.0268, 105.8528));
    expect(await readerFix()).toEqual({ lat: 21.0268, lng: 105.8528 });
    expect(loc.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(loc.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('asks for a permission not yet given, once', async () => {
    loc.getForegroundPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted' });
    loc.getLastKnownPositionAsync.mockResolvedValue(at(1, 2));
    expect(await readerFix()).toEqual({ lat: 1, lng: 2 });
    expect(loc.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('is denied when the reader says no, and reads nothing', async () => {
    loc.getForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    loc.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied' });
    expect(await readerFix()).toBe('denied');
    expect(loc.getLastKnownPositionAsync).not.toHaveBeenCalled();
  });

  it('takes a coarse new reading when the phone remembers none', async () => {
    loc.getLastKnownPositionAsync.mockResolvedValue(null);
    loc.getCurrentPositionAsync.mockResolvedValue(at(11.94, 108.43));
    expect(await readerFix()).toEqual({ lat: 11.94, lng: 108.43 });
    expect(loc.getCurrentPositionAsync).toHaveBeenCalledWith({ accuracy: 1 });
  });

  it('is unread when no reading comes, or the reading fails', async () => {
    loc.getLastKnownPositionAsync.mockResolvedValue(null);
    loc.getCurrentPositionAsync.mockResolvedValue(null);
    expect(await readerFix()).toBe('unread');
    loc.getCurrentPositionAsync.mockRejectedValue(new Error('timed out'));
    expect(await readerFix()).toBe('unread');
  });
});
