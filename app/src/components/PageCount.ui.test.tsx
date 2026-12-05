// @vitest-environment jsdom
//
// Where every carousel is: a row of dots in a capsule, top and centre
// (owner, 5 Dec 2026). Pinned: the dot in hand, a window of five with
// its ends saying "more", nothing for a single page, where it sits, that
// it takes no touch from the photograph and is not read aloud.

import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '../uitest/render';
import { dotsIn, dotsOf } from '../uitest/dots';

import PageCount, { dotWindow, PAGE_COUNT_H, PAGE_DOTS_MAX } from './PageCount';

/** A window as a line: ● the page in hand, ○ a page, · an end with more beyond. */
const line = (count: number, page: number) => dotWindow(count, page).map((d) => (d.on ? '●' : d.more ? '·' : '○')).join('');

describe('dotWindow', () => {
  it('is a dot a page, none of them an end, up to five', () => {
    expect(line(2, 0)).toBe('●○');
    expect(line(4, 2)).toBe('○○●○');
    expect(line(5, 4)).toBe('○○○○●');
    expect(PAGE_DOTS_MAX).toBe(5);
  });

  it('is five dots past that, the page in the middle and an end small where there is more', () => {
    expect(line(8, 0)).toBe('●○○○·');
    expect(line(8, 1)).toBe('○●○○·');
    expect(line(8, 2)).toBe('○○●○·');
    expect(line(8, 3)).toBe('·○●○·');
    expect(line(8, 5)).toBe('·○●○○');
    expect(line(8, 6)).toBe('·○○●○');
    expect(line(8, 7)).toBe('·○○○●');
  });

  it('names the pages it stands for, so a dot keeps its key as the window slides', () => {
    expect(dotWindow(8, 3).map((d) => d.page)).toEqual([1, 2, 3, 4, 5]);
    expect(dotWindow(8, 7).map((d) => d.page)).toEqual([3, 4, 5, 6, 7]);
  });

  it('holds a page that has run off either end to the pages there are', () => {
    expect(line(3, 9)).toBe('○○●');
    expect(line(3, -1)).toBe('●○○');
    expect(line(12, 40)).toBe('·○○○●');
  });
});

describe('PageCount', () => {
  it('lights the dot of the page in hand, and follows it', () => {
    const { rerender } = render(<PageCount count={4} page={1} testID="count" />);
    expect(dotsOf(screen.getByTestId('count'))).toBe('2 / 4');
    expect(screen.getAllByTestId('count-dot-on')).toHaveLength(1);
    expect(screen.getAllByTestId('count-dot')).toHaveLength(3);
    rerender(<PageCount count={4} page={3} testID="count" />);
    expect(dotsOf(screen.getByTestId('count'))).toBe('4 / 4');
  });

  // The page in hand is larger as well as brighter, and an end with
  // more beyond it smaller: neither is said by colour alone.
  it('draws the dot in hand a point larger and an end with more beyond it smaller', () => {
    render(<PageCount count={12} page={5} testID="count" />);
    const widths = dotsIn(screen.getByTestId('count')).map((d) => getComputedStyle(d).width);
    expect(widths).toEqual(['4px', '6px', '7px', '6px', '4px']);
  });

  it('draws nothing for a single page', () => {
    render(<PageCount count={1} page={0} testID="count" />);
    expect(screen.queryByTestId('count')).toBeNull();
  });

  it('is centred at the top, at the inset it is given or a card’s 12', () => {
    const { rerender } = render(<PageCount count={2} page={0} top={77} testID="count" />);
    const row = () => screen.getByTestId('count') as HTMLElement;
    expect(row().style.top).toBe('77px');
    expect(getComputedStyle(row()).left).toBe('0px');
    expect(getComputedStyle(row()).right).toBe('0px');
    expect(getComputedStyle(row()).alignItems).toBe('center');
    expect(row().style.bottom).toBe('');
    rerender(<PageCount count={2} page={0} testID="count" />);
    expect(row().style.top).toBe('12px');
  });

  // It spans the photograph's width to be centred: a press there must
  // still be the photograph's.
  it('takes no touch and is not read aloud', () => {
    render(<PageCount count={2} page={0} testID="count" />);
    const row = screen.getByTestId('count') as HTMLElement;
    expect(getComputedStyle(row).pointerEvents).toBe('none');
    expect(row.getAttribute('aria-hidden')).toBe('true');
  });

  // One height for every carousel, so the hero can centre it on its bar.
  it('stands at one height whatever it counts, and never wider than five dots', () => {
    const { rerender } = render(<PageCount count={2} page={0} testID="count" />);
    const capsule = () => screen.getByTestId('count').firstElementChild as HTMLElement;
    expect(getComputedStyle(capsule()).height).toBe(`${PAGE_COUNT_H}px`);
    expect(PAGE_COUNT_H).toBe(20);
    rerender(<PageCount count={40} page={20} testID="count" />);
    expect(dotsIn(screen.getByTestId('count'))).toHaveLength(5);
  });

  it('draws its dots with no id for a carousel that has none', () => {
    const { container } = render(<PageCount count={3} page={0} />);
    expect(container.querySelectorAll('[data-testid]')).toHaveLength(0);
    const row = container.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(dotsOf(row)).toBe('1 / 3');
  });
});
