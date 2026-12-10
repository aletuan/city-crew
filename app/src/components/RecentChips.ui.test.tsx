// @vitest-environment jsdom
//
// The remembered searches as chips: a press runs one again; Edit turns
// the chips into removals and brings Clear all; nothing is drawn for none.

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '../uitest/render';

vi.mock('../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));

import { colors } from '../theme';
import RecentChips from './RecentChips';

/** A theme colour as the browser reports it. */
const rgb = (value: unknown) => {
  const probe = document.createElement('span');
  probe.style.color = String(value);
  return probe.style.color;
};

const onPick = vi.fn();
const onForget = vi.fn();
const onClear = vi.fn();
const show = (terms: string[]) =>
  render(<RecentChips terms={terms} onPick={onPick} onForget={onForget} onClear={onClear} />);
const chips = () => screen.getAllByTestId('recents-chip');

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('RecentChips', () => {
  it('draws nothing when nothing is remembered', () => {
    show([]);
    expect(screen.queryByTestId('recents')).toBeNull();
  });

  it('runs a search again on a press, and offers no removal until asked', () => {
    show(['pho', 'thao dien']);
    expect(chips().map((c) => c.textContent)).toEqual(['pho', 'thao dien']);
    expect(chips()[0].getAttribute('aria-label')).toBe('pho');
    expect(screen.queryByTestId('recents-clear')).toBeNull();
    expect(screen.queryByTestId('recents-done')).toBeNull();
    expect(chips()[0].querySelector('[data-icon="close"]')).toBeNull();
    fireEvent.click(chips()[1]);
    expect(onPick).toHaveBeenCalledWith('thao dien');
    expect(onForget).not.toHaveBeenCalled();
  });

  it('turns a press into a removal under Edit, says so, and goes back on Done', () => {
    show(['pho', 'thao dien']);
    fireEvent.click(screen.getByTestId('recents-edit'));
    expect(screen.queryByTestId('recents-edit')).toBeNull();
    expect(chips()[0].getAttribute('aria-label')).toBe('Remove pho');
    expect(chips()[0].querySelector('[data-icon="close"]')).not.toBeNull();
    fireEvent.click(chips()[0]);
    expect(onForget).toHaveBeenCalledWith('pho');
    expect(onPick).not.toHaveBeenCalled();
    expect(onClear).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('recents-done'));
    expect(screen.getByTestId('recents-edit')).toBeTruthy();
    fireEvent.click(chips()[0]);
    expect(onPick).toHaveBeenCalledWith('pho');
  });

  // The head's words are drawn as what they are (owner, 10 Dec 2026): a
  // pen on Edit, Clear all in the theme's warning ink, Done a tick in a
  // well of the theme's accent.
  it('marks Edit with a pen, Clear all as a removal and Done as the way out, in the theme’s colours', () => {
    show(['pho']);
    const edit = screen.getByTestId('recents-edit');
    // The pen on a square, at the size of the word beside it: the bare
    // pencil was a slash at 13 on the device.
    const pen = edit.querySelector('[data-icon="create-outline"]')!;
    expect(pen).not.toBeNull();
    expect(pen.getAttribute('data-size')).toBe('15');
    expect(edit.textContent).toBe('Edit');
    fireEvent.click(edit);
    const clear = screen.getByText('Clear all');
    expect(getComputedStyle(clear).color).toBe(rgb(colors.bad));
    const done = screen.getByTestId('recents-done');
    const tick = done.querySelector('[data-icon="checkmark"]')!;
    expect(tick).not.toBeNull();
    const well = getComputedStyle(tick.parentElement!);
    expect(well.backgroundColor).toBe(rgb(colors.accentSoft));
    expect(well.height).toBe('32px');
    expect(getComputedStyle(screen.getByText('Done')).color).toBe(rgb(colors.accent));
    // Clear all carries no glyph: the word is the warning.
    expect(screen.getByTestId('recents-clear').querySelector('[data-icon]')).toBeNull();
  });

  it('clears them all only from under Edit', () => {
    show(['pho']);
    fireEvent.click(screen.getByTestId('recents-edit'));
    fireEvent.click(screen.getByTestId('recents-clear'));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onForget).not.toHaveBeenCalled();
  });
});
