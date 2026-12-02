// The sheet on its own: what the planner's tests cannot reach from the
// page — the keyboard, a list with no cover, and what its rows say. The
// ticks, the groups and the search are held from the page
// (`IdeasScreen.ui.test`), where they meet the strip.

// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '../../uitest/render';
import { Keyboard, Platform } from 'react-native';

vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ t: (en: string) => en, lang: 'en' }) }));
vi.mock('../../lib/data', () => ({
  coverUriOf: (c: { cover?: string }) => c.cover,
}));

import { SeedSheet } from './SeedSheet';
import type { Seed } from './useSeedLists';

const seed = (slug: string, n: number, cover?: string): Seed => ({
  c: { slug, title_en: slug, title_vi: slug, title_ja: slug, cover } as unknown as Seed['c'],
  members: Array.from({ length: n }, (_, i) => ({ slug: `${slug}-${i}` })) as unknown as Seed['members'],
});
const ALL = [seed('Lakes', 1, 'https://x/lake.jpg'), seed('Bare', 3)];
const show = (over: Partial<React.ComponentProps<typeof SeedSheet>> = {}) => {
  const props = { visible: true, onClose: vi.fn(), all: ALL, from: [] as string[], onToggle: vi.fn(), city: null, ...over };
  render(<SeedSheet {...props} />);
  return props;
};

describe('the sheet of every list', () => {
  it('draws a row as the cover, the name, the places said in full, and the tick', () => {
    const props = show({ from: ['Bare'] });
    const rows = screen.getAllByTestId('seed-sheet-row');
    expect(rows.map((r) => r.textContent)).toEqual(['Bare3', 'Lakes1']);
    // A list with no photograph wears the stack, not a hole.
    expect(rows[0].querySelector('img')).toBeNull();
    expect(rows[0].querySelector('[data-icon="copy-outline"]')).toBeTruthy();
    expect(rows[1].querySelector('img')!.getAttribute('src')).toBe('https://x/lake.jpg');
    expect(screen.getByLabelText('3 places')).toBeTruthy();
    expect(screen.getByLabelText('1 place')).toBeTruthy();
    expect(rows.map((r) => !!r.querySelector('[data-icon="checkmark"]'))).toEqual([true, false]);

    fireEvent.click(rows[1]);
    expect(props.onToggle).toHaveBeenCalledWith('Lakes');
    fireEvent.click(screen.getByTestId('seed-sheet-done'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('counts on the button only the ticks on a list it holds', () => {
    show({ from: ['Bare', 'a-list-from-another-city'] });
    expect(screen.getByTestId('seed-sheet-done').textContent).toBe('Done · 1');
  });
});

// jsdom has no keyboard and reports itself as the web, so the test says
// which platform it is and plays the notification (`CitySwitcher`'s way).
describe('the sheet and the keyboard', () => {
  const asIos = () => {
    const was = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    return () => Object.defineProperty(Platform, 'OS', { value: was, configurable: true });
  };
  const heard = (name: string) =>
    (Keyboard.addListener as unknown as { mock: { calls: unknown[][] } }).mock.calls.find((c) => c[0] === name)?.[1] as
      (e?: { endCoordinates: { height: number } }) => void;

  it('stands on the keyboard, gives up the height it took, and lets go of both listeners', () => {
    const restore = asIos();
    const remove = vi.fn();
    const spy = vi.spyOn(Keyboard, 'addListener').mockReturnValue({ remove } as never);
    try {
      const view = render(<SeedSheet visible onClose={() => {}} all={ALL} from={[]} onToggle={() => {}} city={null} />);
      const sheet = screen.getByTestId('seed-sheet');
      const full = parseFloat(sheet.style.maxHeight);
      expect(sheet.style.bottom).toBe('0px');

      act(() => heard('keyboardWillShow')({ endCoordinates: { height: 336 } }));
      expect(sheet.style.bottom).toBe('336px');
      expect(parseFloat(sheet.style.maxHeight)).toBeCloseTo(full - 336 * 0.92, 1);
      expect(sheet.style.paddingBottom).toBe('14px');

      act(() => heard('keyboardWillHide')());
      expect(sheet.style.bottom).toBe('0px');

      view.unmount();
      expect(remove).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
      restore();
    }
  });

  it('listens for no keyboard off iOS', () => {
    const spy = vi.spyOn(Keyboard, 'addListener');
    show();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
