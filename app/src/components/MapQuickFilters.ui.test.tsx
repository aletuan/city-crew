// @vitest-environment jsdom
//
// The pill of quick filters and the line its toast is said on, by
// themselves: Explore's map and a collection's each test what a press
// does there.
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '../uitest/render';
import { MapQuickFilters, MapSaid } from './MapQuickFilters';

const t = (en: string) => en;
const show = (over: Partial<React.ComponentProps<typeof MapQuickFilters>> = {}) => {
  const on = { onStatus: vi.fn(), onSaved: vi.fn(), onVisited: vi.fn() };
  render(<MapQuickFilters t={t as never} light status="any" savedOnly={false} visitedOnly={false} {...on} {...over} />);
  return on;
};
// react-native-web drops `accessibilityState`, so "on" is read where a
// reader sees it: the accent wash behind the cell's glyph.
const washed = (name: RegExp | string) => {
  const cell = screen.getByRole('button', { name });
  return [cell, ...cell.querySelectorAll('*')].some((el) => {
    const bg = getComputedStyle(el).backgroundColor;
    return bg !== '' && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';
  });
};

describe('MapQuickFilters', () => {
  it('is three cells, each running its own press', () => {
    const on = show();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: /^Opening hours/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Bookmarked only' }));
    fireEvent.click(screen.getByTestId('map-visited'));
    expect([on.onStatus, on.onSaved, on.onVisited].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('is two cells with nothing to answer the third', () => {
    show({ onVisited: undefined });
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByTestId('map-visited')).toBeNull();
  });

  it('says which are on, and which opening-hours answer', () => {
    show();
    expect([washed(/^Opening hours/), washed('Bookmarked only'), washed('Visited only')]).toEqual([false, false, false]);
    expect(screen.getByRole('button', { name: /^Opening hours/ }).getAttribute('aria-label')).toBe('Opening hours: Any time');
  });

  it.each([
    ['open', 'Opening hours: Open now'],
    ['closed', 'Opening hours: Closed now'],
  ] as const)('opening hours %s is on, and named', (status, label) => {
    show({ status, savedOnly: true, visitedOnly: true });
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
    expect([washed(/^Opening hours/), washed('Bookmarked only'), washed('Visited only')]).toEqual([true, true, true]);
  });

  it('casts a fainter shadow on a light look', () => {
    const { unmount } = render(<MapQuickFilters t={t as never} light status="any" savedOnly={false} visitedOnly={false} onStatus={() => {}} onSaved={() => {}} />);
    const pill = () => screen.getAllByRole('button')[0].parentElement!;
    const lightShadow = getComputedStyle(pill()).boxShadow;
    unmount();
    render(<MapQuickFilters t={t as never} light={false} status="any" savedOnly={false} visitedOnly={false} onStatus={() => {}} onSaved={() => {}} />);
    expect(getComputedStyle(pill()).boxShadow).not.toBe(lightShadow);
  });
});

describe('MapSaid', () => {
  // Owner, 9 Dec 2026: beside the pill, three cells left the words 22 characters.
  it('is a line of its own under the pill, across the map and centred, that takes no touch', () => {
    render(<MapSaid><span data-testid="words">said</span></MapSaid>);
    const css = getComputedStyle(screen.getByTestId('words').parentElement!);
    expect([css.position, css.top, css.left, css.right, css.alignItems, css.pointerEvents])
      .toEqual(['absolute', '82px', '22px', '22px', 'center', 'none']);
  });
});
