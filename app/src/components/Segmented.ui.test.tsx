// @vitest-environment jsdom
//
// A few answers side by side: which one reads as chosen, to the eye and
// to a screen reader, and what a press says.

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, textStyleOf, viewStyleOf } from '../uitest/render';
import { colors } from '../theme';
import Segmented from './Segmented';

afterEach(cleanup);

const ITEMS = [
  { key: 'private' as const, label: 'Only me', icon: 'lock-closed-outline' as const, testID: 'seen-private' },
  { key: 'friends' as const, label: 'Friends', icon: 'people-outline' as const, testID: 'seen-friends' },
];

describe('Segmented', () => {
  it('is a radio group that marks the chosen answer and reads its meaning after its name', () => {
    render(<Segmented items={ITEMS} chosen="friends" onPick={() => {}} label="Who can see this visit?" said="Friends see the day." testID="seen" />);
    expect(screen.getByTestId('seen').getAttribute('aria-label')).toBe('Who can see this visit?');
    expect(screen.getByTestId('seen').getAttribute('role')).toBe('radiogroup');
    const on = screen.getByTestId('seen-friends');
    const off = screen.getByTestId('seen-private');
    expect(on.getAttribute('aria-checked')).toBe('true');
    expect(off.getAttribute('aria-checked')).toBe('false');
    expect(on.getAttribute('aria-label')).toBe('Friends, Friends see the day.');
    expect(off.getAttribute('aria-label')).toBe('Only me');
    expect(textStyleOf(screen.getByText('Friends'))?.color).toBe(colors.accent);
    expect(textStyleOf(screen.getByText('Only me'))?.color).toBe(colors.textSecondary);
  });

  it('names the chosen answer alone when no meaning is given, and says which answer was pressed', () => {
    const onPick = vi.fn();
    render(<Segmented items={ITEMS} chosen="private" onPick={onPick} label="Who?" testID="seen" />);
    expect(screen.getByTestId('seen-private').getAttribute('aria-label')).toBe('Only me');
    fireEvent.click(screen.getByTestId('seen-friends'));
    expect(onPick).toHaveBeenCalledWith('friends');
  });

  // Locked, it shows an answer that is not the reader's to change: the
  // other answers stay drawn, so the form reads as the one that asks.
  it('locked, keeps the chosen answer whole, fades the others and takes no press', () => {
    const onPick = vi.fn();
    render(<Segmented items={ITEMS} chosen="private" onPick={onPick} label="Who?" locked testID="seen" />);
    const on = screen.getByTestId('seen-private');
    const off = screen.getByTestId('seen-friends');
    expect(on.getAttribute('aria-checked')).toBe('true');
    // Both say so: neither takes a press, the chosen one included.
    expect(on.getAttribute('aria-disabled')).toBe('true');
    expect(off.getAttribute('aria-disabled')).toBe('true');
    expect(viewStyleOf(off).opacity).toBe(0.4);
    expect(viewStyleOf(on).opacity).toBeUndefined();
    fireEvent.click(off);
    fireEvent.click(on);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('unlocked, fades nothing', () => {
    render(<Segmented items={ITEMS} chosen="private" onPick={() => {}} label="Who?" testID="seen" />);
    expect(viewStyleOf(screen.getByTestId('seen-friends')).opacity).toBeUndefined();
    expect(screen.getByTestId('seen-friends').getAttribute('aria-disabled')).toBeNull();
  });
});
