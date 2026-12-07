// @vitest-environment jsdom
//
// The full screen. What is pinned is what the guide sees and can do:
// every photograph a page, whole; the count; the score over the picture
// when there is one; a tap to see the picture with nothing over it; a
// swipe that reports where it rests; and the way out. The pinch is
// UIScrollView's own, which jsdom cannot play, and is left to the phone.

import React from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '../uitest/render';
import type { GalleryPhoto } from '../lib/gallery';
import type { PhotoScore } from '../lib/photoScore';

vi.mock('../lib/i18n', () => ({
  useI18n: () => ({ t: (en: string) => en, lang: 'en' }),
}));
const PHONE = vi.hoisted(() => ({ width: 393, height: 852, scale: 3, fontScale: 1 }));
vi.mock('react-native', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useWindowDimensions: () => PHONE,
}));

// The clock's and the home bar's room, as a phone has them: the shared
// stub says none, and the picture's frame is measured from both.
const inset = vi.hoisted(() => ({ top: 0, bottom: 0 }));
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: inset.top, bottom: inset.bottom, left: 0, right: 0 }),
}));

import PhotoViewer, { settledPage } from './PhotoViewer';

const score: PhotoScore = {
  scorer: 'apple-vision', scorer_version: 1, aesthetic: 0.68, is_utility: false,
  signals: { brightness: 0.5 },
};
const gallery = (n: number, over: Partial<GalleryPhoto> = {}): GalleryPhoto[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`, photo_uri: `http://cdn/p${i + 1}.jpg`, is_cover: false, is_hidden: false,
    sort_order: i, source: 'google', storage_path: null, ...over,
  } as GalleryPhoto));
const swipeTo = (x: number) => {
  const pager = screen.getByTestId('photo-viewer-pager');
  Object.defineProperty(pager, 'scrollLeft', { value: x, configurable: true });
  fireEvent.scroll(pager);
};

describe('settledPage', () => {

  // At the right (owner, 5 Dec 2026): under the thumb, and the corner the
  // zoom that opened it stands in. Its balance is at the left, so the
  // title is still centred.
  it('puts the way out at the bar’s right, its balance at the left and the title between', () => {
    render(<PhotoViewer photos={[{ id: 'a', photo_uri: 'a.jpg' }, { id: 'b', photo_uri: 'b.jpg' }]} index={0} onIndex={() => {}} onClose={() => {}} title="Cộng" />);
    const bar = screen.getByTestId('photo-viewer-bar');
    const order = [...bar.children].map((c) => (c.getAttribute('data-testid') ?? (c.querySelector('[data-testid]')?.getAttribute('data-testid') ?? '')));
    expect(order[0]).toBe('photo-viewer-balance');
    expect(bar.children[1].contains(screen.getByTestId('photo-viewer-title'))).toBe(true);
    expect(bar.children[2].contains(screen.getByTestId('photo-viewer-close')) || bar.children[2] === screen.getByTestId('photo-viewer-close')).toBe(true);
    expect(bar.children).toHaveLength(3);
  });
  it('is the page an offset rests on, within a point', () => {
    expect(settledPage(0, 300, 3)).toBe(0);
    expect(settledPage(600, 300, 3)).toBe(2);
    expect(settledPage(300.6, 300, 3)).toBe(1);
    expect(settledPage(299.2, 300, 3)).toBe(1);
  });
  // Halfway through a swipe the index stays where it was.
  it('is nothing between pages', () => {
    expect(settledPage(150, 300, 3)).toBeNull();
    expect(settledPage(298, 300, 3)).toBeNull();
  });
  it('is nothing past either end, or with no width to page by', () => {
    expect(settledPage(-300, 300, 3)).toBeNull();
    expect(settledPage(900, 300, 3)).toBeNull();
    expect(settledPage(0, 0, 3)).toBeNull();
  });
});

/** Props of the committed `PressableScale` whose testID is `id`. */
const pressable = (id: string): Record<string, unknown> => {
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
  const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
  const stack: Fiber[] = [host[key].stateNode.current];
  while (stack.length) {
    const f = stack.pop()!;
    const p = f.memoizedProps;
    if (p && typeof p === 'object' && p.testID === id && 'contentStyle' in p) return p;
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  throw new Error(`no PressableScale ${id}`);
};
const flat = (v: unknown) => StyleSheet.flatten(v as StyleProp<ViewStyle>) ?? {};
/** The flattened style of the first committed element whose testID is `id`. */
const styleOf = (id: string): Record<string, unknown> => {
  type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
  const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
  const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
  const stack: Fiber[] = [host[key].stateNode.current];
  while (stack.length) {
    const f = stack.pop()!;
    if (f.memoizedProps?.testID === id) return flat(f.memoizedProps.style) as Record<string, unknown>;
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  throw new Error(`no element ${id}`);
};

describe('PhotoViewer', () => {
  // The disc every control over a photo wears (owner, 4 Nov 2026): it
  // was 36 already, on a 62% ground with no rim; the count stays centred
  // because the balance on its other side is the disc's width.
  it('draws the × as the card’s 36pt disc, a 44pt target, the count still centred', () => {
    render(<PhotoViewer photos={gallery(3)} index={1} onIndex={() => {}} onClose={() => {}} />);
    const close = pressable('photo-viewer-close');
    const face = flat(close.contentStyle);
    expect([face.width, face.height, face.borderRadius]).toEqual([36, 36, 18]);
    expect(face.backgroundColor).toBe('rgba(10,11,10,0.58)');
    expect(face.borderWidth).toBeGreaterThan(0);
    expect(36 + 2 * (close.hitSlop as number)).toBe(44);
    expect(document.querySelector('[data-icon="close"]')!.getAttribute('data-size')).toBe('18');
    // The empty view opposite the ×, by its committed props: jsdom does
    // not resolve the class react-native-web writes its width to.
    type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
    const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
    const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
    const stack: Fiber[] = [host[key].stateNode.current];
    let balance: Record<string, unknown> | undefined;
    while (stack.length && !balance) {
      const f = stack.pop()!;
      if (f.memoizedProps?.testID === 'photo-viewer-balance') balance = f.memoizedProps;
      if (f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }
    expect(flat(balance!.style)).toEqual({ width: 36 });
  });

  it('lays every photograph out as a page, whole, and counts the one shown', () => {
    render(<PhotoViewer photos={gallery(3)} index={1} onIndex={() => {}} onClose={() => {}} />);
    for (const id of ['p1', 'p2', 'p3']) {
      const img = screen.getByTestId(`photo-viewer-page-${id}`).querySelector('img')!;
      expect(img.getAttribute('src')).toBe(`http://cdn/${id}.jpg`);
      expect(img.getAttribute('contentfit')).toBe('contain');
    }
    expect(screen.getByTestId('photo-viewer-count').textContent).toBe('2/3');
    expect(screen.getByTestId('photo-viewer-page-p2').getAttribute('aria-label')).toBe('Photo 2/3');
  });

  it('is nothing for an index with no photograph', () => {
    render(<PhotoViewer photos={gallery(2)} index={5} onIndex={() => {}} onClose={() => {}} />);
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
  });

  it('lays the score over the picture, number and reasons', () => {
    render(<PhotoViewer photos={gallery(1, { score })} index={0} onIndex={() => {}} onClose={() => {}} />);
    const over = screen.getByTestId('photo-viewer-score');
    expect(over.textContent).toContain('8.4');
    expect(over.textContent).toContain('Very good');
    expect(over.textContent).toContain('Well lit.');
  });

  it('lays nothing over a photograph nobody has read, or one with no number', () => {
    const { rerender } = render(<PhotoViewer photos={gallery(1)} index={0} onIndex={() => {}} onClose={() => {}} />);
    expect(screen.queryByTestId('photo-viewer-score')).toBeNull();
    rerender(<PhotoViewer photos={gallery(1, { score: { ...score, aesthetic: null } })} index={0} onIndex={() => {}} onClose={() => {}} />);
    expect(screen.queryByTestId('photo-viewer-score')).toBeNull();
  });

  // Photos' way: a tap clears everything off the picture, another brings it back.
  it('hides and shows the bar and the score at a tap', () => {
    render(<PhotoViewer photos={gallery(2, { score })} index={0} onIndex={() => {}} onClose={() => {}} />);
    fireEvent.click(screen.getByTestId('photo-viewer-page-p1'));
    expect(screen.queryByTestId('photo-viewer-close')).toBeNull();
    expect(screen.queryByTestId('photo-viewer-score')).toBeNull();
    fireEvent.click(screen.getByTestId('photo-viewer-page-p1'));
    expect(screen.getByTestId('photo-viewer-close')).toBeTruthy();
    expect(screen.getByTestId('photo-viewer-score')).toBeTruthy();
  });

  it('reports the photograph a swipe rests on, and nothing on the way', async () => {
    const onIndex = vi.fn();
    render(<PhotoViewer photos={gallery(3)} index={0} onIndex={onIndex} onClose={() => {}} />);
    swipeTo(PHONE.width * 0.4);
    expect(onIndex).not.toHaveBeenCalled();
    swipeTo(PHONE.width * 2);
    await waitFor(() => expect(onIndex).toHaveBeenCalledWith(2));
    expect(onIndex).toHaveBeenCalledTimes(1);
  });

  it('does not report the photograph already shown', () => {
    const onIndex = vi.fn();
    render(<PhotoViewer photos={gallery(3)} index={1} onIndex={onIndex} onClose={() => {}} />);
    swipeTo(PHONE.width);
    expect(onIndex).not.toHaveBeenCalled();
  });

  it('closes from its ×', () => {
    const onClose = vi.fn();
    render(<PhotoViewer photos={gallery(1)} index={0} onIndex={() => {}} onClose={onClose} />);
    fireEvent.click(screen.getByTestId('photo-viewer-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Looking only: the actions are the sheet's, one tap away underneath.
  it('offers no actions of its own', () => {
    render(<PhotoViewer photos={gallery(1)} index={0} onIndex={() => {}} onClose={() => {}} />);
    const viewer = screen.getByTestId('photo-viewer');
    expect(viewer.querySelector('[data-icon="ellipsis-horizontal"]')).toBeNull();
    expect(viewer.textContent).not.toMatch(/cover|Hide|Delete/);
  });

  // ── a caller's own: a title, and a row at the foot ──
  //
  // A place's page (29 Nov 2026): whose photographs these are, and the
  // strip of the list's other places.
  describe('with a caller’s title and foot', () => {
    const Foot = () => <Text testID="strip">strip</Text>;

    it('says whose photographs they are over the count, as the heading', () => {
      render(<PhotoViewer photos={gallery(3)} index={1} onIndex={() => {}} onClose={() => {}} title="Pizza 4P’s" />);
      const title = screen.getByRole('heading');
      expect(title).toBe(screen.getByTestId('photo-viewer-title'));
      expect(title.textContent).toBe('Pizza 4P’s');
      const count = screen.getByTestId('photo-viewer-count');
      expect(count.textContent).toBe('2/3');
      expect(title.parentElement).toBe(count.parentElement);
      expect(title.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Centred: the ×'s width is kept on the other side, and nothing else.
      expect(styleOf('photo-viewer-balance')).toEqual({ width: 36 });
      expect(screen.getByTestId('photo-viewer-close').parentElement!.querySelectorAll('[role="button"]')).toHaveLength(1);
      // The count steps down under a title: 12 where it is 16 alone.
      expect(styleOf('photo-viewer-count').fontSize).toBe(12);
    });

    // With neither, the picture has the whole screen, as it always had:
    // a review's photographs, the gallery's.
    it('gives the picture the whole screen with neither', () => {
      const photos = gallery(1);
      render(<PhotoViewer photos={photos} index={0} onIndex={() => {}} onClose={() => {}} />);
      type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
      const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
      const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
      const stack: Fiber[] = [host[key].stateNode.current];
      let picture: Record<string, unknown> | undefined;
      while (stack.length && !picture) {
        const f = stack.pop()!;
        if (f.memoizedProps?.contentFit === 'contain') picture = f.memoizedProps;
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      expect(flat(picture!.style)).toEqual({ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 });
    });

    // The frame, on a phone with a clock and a home bar: under the bar
    // (the clock's 59, 8, and the bar's 38 until it is measured), and
    // clear of the home bar where there is no foot to stand on it.
    it('frames the picture under the bar and over the home bar when it has a title and no foot', () => {
      inset.top = 59;
      inset.bottom = 34;
      render(<PhotoViewer photos={gallery(1)} index={0} onIndex={() => {}} onClose={() => {}} title="Pizza 4P’s" />);
      type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
      const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
      const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
      const stack: Fiber[] = [host[key].stateNode.current];
      let picture: Record<string, unknown> | undefined;
      while (stack.length && !picture) {
        const f = stack.pop()!;
        if (f.memoizedProps?.contentFit === 'contain') picture = f.memoizedProps;
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      expect(flat(picture!.style)).toEqual({ position: 'absolute', left: 0, right: 0, top: 105 + 12, bottom: 34 + 12 });
      inset.top = 0;
      inset.bottom = 0;
    });

    it('is as it was with none: the count alone, at its own size', () => {
      render(<PhotoViewer photos={gallery(3)} index={1} onIndex={() => {}} onClose={() => {}} />);
      expect(screen.queryByTestId('photo-viewer-title')).toBeNull();
      expect(styleOf('photo-viewer-count').fontSize).toBe(16);
      expect(styleOf('photo-viewer-balance')).toEqual({ width: 36 });
      expect(screen.queryByTestId('photo-viewer-foot')).toBeNull();
    });

    it('lays the caller’s row at the foot, and takes it away with the bar at a tap', () => {
      const photos = gallery(2);
      render(<PhotoViewer photos={photos} index={0} onIndex={() => {}} onClose={() => {}} foot={<Foot />} />);
      const foot = screen.getByTestId('photo-viewer-foot');
      expect(foot.contains(screen.getByTestId('strip'))).toBe(true);
      expect([getComputedStyle(foot).position, getComputedStyle(foot).bottom]).toEqual(['absolute', '0px']);
      fireEvent.click(screen.getByTestId(`photo-viewer-page-${photos[0].id}`));
      expect(screen.queryByTestId('photo-viewer-foot')).toBeNull();
      expect(screen.queryByTestId('photo-viewer-close')).toBeNull();
      fireEvent.click(screen.getByTestId(`photo-viewer-page-${photos[0].id}`));
      expect(screen.getByTestId('strip')).toBeTruthy();
    });
  });

  // ── another set, with the view still up ──
  //
  // A place's page going to the next place of a list (`setKey`): the
  // pages begin again at the index given, and nothing else is rebuilt.
  describe('given another set while it is up', () => {
    const offset = () => {
      type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
      const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
      const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
      const stack: Fiber[] = [host[key].stateNode.current];
      while (stack.length) {
        const f = stack.pop()!;
        if (f.memoizedProps?.testID === 'photo-viewer-pager' && 'contentOffset' in f.memoizedProps) {
          return (f.memoizedProps.contentOffset as { x: number }).x;
        }
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      throw new Error('no pager');
    };

    it('begins the pages again for the new set, and keeps its bar', () => {
      const { rerender } = render(<PhotoViewer photos={gallery(3)} index={2} onIndex={() => {}} onClose={() => {}} setKey="a" />);
      const width = offset() / 2;
      expect(width).toBeGreaterThan(0);
      const close = screen.getByTestId('photo-viewer-close');
      const pager = screen.getByTestId('photo-viewer-pager');
      rerender(<PhotoViewer photos={gallery(2)} index={0} onIndex={() => {}} onClose={() => {}} setKey="b" />);
      expect(offset()).toBe(0);
      expect(screen.getByTestId('photo-viewer-pager')).not.toBe(pager);
      expect(screen.getByTestId('photo-viewer-close')).toBe(close);
      expect(screen.getByTestId('photo-viewer-count').textContent).toBe('1/2');
    });

    // The same set, another photograph: the offset is the finger's.
    it('leaves the pages where the finger has them while the set is the same', () => {
      const { rerender } = render(<PhotoViewer photos={gallery(3)} index={2} onIndex={() => {}} onClose={() => {}} setKey="a" />);
      const at = offset();
      const pager = screen.getByTestId('photo-viewer-pager');
      rerender(<PhotoViewer photos={gallery(3)} index={0} onIndex={() => {}} onClose={() => {}} setKey="a" />);
      expect(offset()).toBe(at);
      expect(screen.getByTestId('photo-viewer-pager')).toBe(pager);
    });
  });
});
