// @vitest-environment jsdom
//
// Your own page's "Activity" row and its pill (owner, 1 Dec 2026 —
// docs/profile-create-plan.md, N1): nothing while the switch is off;
// on, the feed's name and two parts, each its own press, in the place
// page's pill.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '../../uitest/render';
import { appFlags } from '../../lib/flags';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { actionStyles } from '../placeDetail/Actions';
import { CreateRow } from './Create';

const lang = vi.hoisted(() => ({ now: 'en' as 'en' | 'vi' }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ t: (en: string, viText: string) => (lang.now === 'vi' ? viText : en) }) }));
vi.mock('../../lib/theme', () => ({ useScheme: () => ({ scheme: 'light' }) }));

afterEach(() => { appFlags.reset(); lang.now = 'en'; });

const row = (over: Partial<Parameters<typeof CreateRow>[0]> = {}) =>
  render(<CreateRow onCheckin={() => {}} onCollection={() => {}} {...over} />);

describe('CreateRow', () => {
  it('is nothing while the switch is off', () => {
    row();
    expect(screen.queryByTestId('person-create')).toBeNull();
  });

  it('names the feed, and offers Check in before a collection', () => {
    appFlags.set('profile_create', true);
    row();
    expect(screen.getByTestId('person-create-name').textContent).toBe('Activity');
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeTruthy();
    const pill = screen.getByTestId('person-create-pill');
    const parts = [...pill.querySelectorAll('[role="button"]')];
    expect(parts.map((p) => p.getAttribute('data-testid'))).toEqual(['person-create-checkin', 'person-create-collection']);
    expect(parts.map((p) => p.textContent)).toEqual(['Check in', 'Collection']);
    // The word alone would not say it makes one.
    expect(screen.getByRole('button', { name: 'New collection' })).toBe(parts[1]);
  });

  it('gives each part its own press', () => {
    appFlags.set('profile_create', true);
    const onCheckin = vi.fn();
    const onCollection = vi.fn();
    row({ onCheckin, onCollection });
    fireEvent.click(screen.getByTestId('person-create-checkin'));
    expect([onCheckin.mock.calls.length, onCollection.mock.calls.length]).toEqual([1, 0]);
    fireEvent.click(screen.getByTestId('person-create-collection'));
    expect([onCheckin.mock.calls.length, onCollection.mock.calls.length]).toEqual([1, 1]);
  });

  // One pill in the app: the place page's shell, at its bar's height.
  it('is the place page’s pill, at the secondary control’s height, with a hairline between the two', () => {
    appFlags.set('profile_create', true);
    row();
    const pill = screen.getByTestId('person-create-pill');
    const shell = StyleSheet.flatten(actionStyles.pill) as { borderRadius: number };
    const drawn = getComputedStyle(pill);
    expect(drawn.borderTopLeftRadius).toBe(`${shell.borderRadius}px`);
    expect(drawn.flexDirection).toBe('row');
    expect(pill.children).toHaveLength(3);
    expect(getComputedStyle(pill.children[1]).height).toBe(`${(StyleSheet.flatten([actionStyles.rule, actionStyles.ruleCompact]) as { height: number }).height}px`);
    for (const id of ['person-create-checkin', 'person-create-collection']) {
      // The face is the press's one child (`PressableScale`'s content).
      expect(getComputedStyle(screen.getByTestId(id).firstElementChild as Element).height).toBe(`${SECONDARY_CONTROL_H}px`);
    }
  });

  // Japanese is 401 wide on a row of 331 (measured, `Create`): the pill
  // goes under the name rather than off the page.
  it('wraps rather than runs off a narrow page', () => {
    appFlags.set('profile_create', true);
    row();
    expect(getComputedStyle(screen.getByTestId('person-create')).flexWrap).toBe('wrap');
  });

  it('speaks the reader’s language', () => {
    appFlags.set('profile_create', true);
    lang.now = 'vi';
    row();
    expect(screen.getByTestId('person-create').textContent).toBe('Hoạt độngCheck-inBộ sưu tập');
  });
});
