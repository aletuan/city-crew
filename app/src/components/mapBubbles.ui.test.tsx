// @vitest-environment jsdom
//
// What colours the bubbles, and what the crosshair does to the camera.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '../uitest/render';
import { CATEGORIES } from '../lib/categories';
import { MapCorner, useClusterTint } from './mapBubbles';

const acc = vi.hoisted(() => ({ light: '#1F7A63', dark: '#3DBE9A' }));
vi.mock('../theme', async (orig) => ({ ...(await orig<typeof import('../theme')>()), accentHex: acc }));

describe('useClusterTint', () => {
  it('is the pin colour of the one category chosen', () => {
    const { result } = renderHook(() => useClusterTint(['eats']));
    expect(result.current).toEqual({ tint: { pin: CATEGORIES.eats.pin }, tintKey: CATEGORIES.eats.pin });
  });

  it('is the look\'s accent hue with none chosen, or with several', () => {
    const none = renderHook(() => useClusterTint([])).result.current;
    const two = renderHook(() => useClusterTint(['eats', 'cafes'])).result.current;
    expect(none.tint).toEqual({ hue: expect.closeTo(165, -1) });
    expect(two).toEqual(none);
    expect(none.tintKey).toMatch(/^h\d+$/);
  });

  it('is grey when the accent has no hue to give', () => {
    acc.light = '#808080'; acc.dark = '#808080';
    expect(renderHook(() => useClusterTint([])).result.current).toEqual({ tint: null, tintKey: 'grey' });
    acc.light = '#1F7A63'; acc.dark = '#3DBE9A';
  });
});

describe('MapCorner', () => {
  const camera = () => ({ getCamera: vi.fn().mockResolvedValue({ zoom: 12 }), animateCamera: vi.fn() });
  const press = async () => { await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'My location' })); }); };

  it('puts the map on the reader at the neighbourhood zoom', async () => {
    const cam = camera();
    render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => ({ lat: 10.8, lng: 106.7 })} />);
    await press();
    expect(cam.animateCamera).toHaveBeenCalledWith({ center: { latitude: 10.8, longitude: 106.7 }, zoom: 15 }, { duration: 400 });
  });

  it('keeps a zoom that already shows more, and goes at once for a reader who asked for less motion', async () => {
    const cam = camera();
    cam.getCamera.mockResolvedValue({ zoom: 17 });
    render(<MapCorner map={{ current: cam }} still onLocate={async () => ({ lat: 1, lng: 2 })} />);
    await press();
    expect(cam.animateCamera).toHaveBeenCalledWith({ center: { latitude: 1, longitude: 2 }, zoom: 17 }, { duration: 0 });
  });

  it('takes the neighbourhood zoom when the map cannot say its own', async () => {
    const cam = { animateCamera: vi.fn() };
    render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => ({ lat: 1, lng: 2 })} />);
    await press();
    expect(cam.animateCamera.mock.calls[0][0].zoom).toBe(15);
  });

  it('does not move the map when there is no position, or no map yet', async () => {
    const cam = camera();
    const { rerender } = render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => null} />);
    await press();
    expect(cam.animateCamera).not.toHaveBeenCalled();
    rerender(<MapCorner map={{ current: null }} still={false} onLocate={async () => ({ lat: 1, lng: 2 })} />);
    await press();
    expect(cam.animateCamera).not.toHaveBeenCalled();
  });

  it('has no crosshair without something to ask', () => {
    render(<MapCorner map={{ current: null }} still={false} />);
    expect(screen.queryByRole('button', { name: 'My location' })).toBeNull();
  });

  // A collection's map (8 Dec 2026): the places are what the reader came
  // for, and finding yourself must not cost them.
  describe('with places the reader is to be shown with', () => {
    const PAD = { top: 24, right: 64, bottom: 220, left: 40 };
    const around = [{ lat: 21.029, lng: 105.85 }, { lat: 21.019, lng: 105.848 }];
    const fitting = () => ({ ...camera(), fitToCoordinates: vi.fn() });

    it('fits the reader in with them, and does not go to the reader', async () => {
      const cam = fitting();
      render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => ({ lat: 21.0268, lng: 105.8528, join: true })} around={around} edgePadding={PAD} />);
      await press();
      expect(cam.fitToCoordinates).toHaveBeenCalledExactlyOnceWith(
        [{ latitude: 21.029, longitude: 105.85 }, { latitude: 21.019, longitude: 105.848 }, { latitude: 21.0268, longitude: 105.8528 }],
        { edgePadding: PAD, animated: true },
      );
      expect(cam.animateCamera).not.toHaveBeenCalled();
      expect(cam.getCamera).not.toHaveBeenCalled();
    });

    it('lands at once for a reader who asked for less motion', async () => {
      const cam = fitting();
      render(<MapCorner map={{ current: cam }} still onLocate={async () => ({ lat: 21, lng: 105, join: true })} around={around} edgePadding={PAD} />);
      await press();
      expect(cam.fitToCoordinates.mock.calls[0][1]).toEqual({ edgePadding: PAD, animated: false });
    });

    it('does not move with no position — a reader too far away is the screen’s to tell', async () => {
      const cam = fitting();
      render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => null} around={around} edgePadding={PAD} />);
      await press();
      expect(cam.fitToCoordinates).not.toHaveBeenCalled();
      expect(cam.animateCamera).not.toHaveBeenCalled();
    });

    // Explore's map hands its pins over too, and never asks to join.
    it('goes to the reader as ever when the position does not ask to join', async () => {
      const cam = fitting();
      render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => ({ lat: 1, lng: 2 })} around={around} edgePadding={PAD} />);
      await press();
      expect(cam.fitToCoordinates).not.toHaveBeenCalled();
      expect(cam.animateCamera).toHaveBeenCalledTimes(1);
    });

    it('goes to the reader when there are no places to join', async () => {
      const cam = fitting();
      render(<MapCorner map={{ current: cam }} still={false} onLocate={async () => ({ lat: 1, lng: 2, join: true })} around={[]} />);
      await press();
      expect(cam.fitToCoordinates).not.toHaveBeenCalled();
      expect(cam.animateCamera).toHaveBeenCalledTimes(1);
    });
  });
});
