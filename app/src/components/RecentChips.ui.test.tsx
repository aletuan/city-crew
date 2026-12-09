// @vitest-environment jsdom
//
// The remembered searches as chips: a press runs one again; Edit turns
// the chips into removals and brings Clear all; nothing is drawn for none.

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '../uitest/render';

vi.mock('../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));

import RecentChips from './RecentChips';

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

  it('clears them all only from under Edit', () => {
    show(['pho']);
    fireEvent.click(screen.getByTestId('recents-edit'));
    fireEvent.click(screen.getByTestId('recents-clear'));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onForget).not.toHaveBeenCalled();
  });
});
