// @vitest-environment jsdom
//
// Your own page's "Activity" row and its pill (owner, 1 Dec 2026 —
// docs/profile-create-plan.md, N1): nothing while the switch is off;
// on, the feed's name and two parts, each its own press, in the place
// page's pill.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '../../uitest/render';
import { appFlags } from '../../lib/flags';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { actionStyles } from '../placeDetail/Actions';
import { CreateRow, FeedName } from './Create';

const lang = vi.hoisted(() => ({ now: 'en' as 'en' | 'vi' }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: lang.now, t: (en: string, viText: string) => (lang.now === 'vi' ? viText : en) }) }));
vi.mock('../../lib/theme', () => ({ useScheme: () => ({ scheme: 'light' }) }));

// The picker and the visit are their own files' to test; here, only
// that one leads to the other, and when.
const picker = vi.hoisted(() => ({ props: null as null | { visible: boolean; onClose: () => void; onPick: (p: unknown) => void; onDismiss?: () => void } }));
vi.mock('./CheckinPicker', () => ({
  CheckinPicker: (props: NonNullable<typeof picker.props>) => { picker.props = props; return props.visible ? <div data-testid="checkin-picker" /> : null; },
}));
const visit = vi.hoisted(() => ({
  checkIn: vi.fn(async (_at: unknown) => {}),
  given: null as null | { uid: string | null; visits: { reload: () => void }; askToSignIn: (why: 'checkin') => void },
}));
vi.mock('../placeDetail/useCheckIn', () => ({
  useCheckIn: (given: NonNullable<typeof visit.given>) => { visit.given = given; return { checkIn: visit.checkIn, checking: false, sheet: <div data-testid="the-visit-sheet" /> }; },
}));
const mine = vi.hoisted(() => ({ reload: vi.fn() }));
vi.mock('../../lib/checkins', () => ({ useMyCheckins: () => ({ data: [], loading: false, error: null, reload: mine.reload }) }));

afterEach(() => { appFlags.reset(); lang.now = 'en'; visit.checkIn.mockClear(); mine.reload.mockClear(); picker.props = null; });

const row = (over: Partial<Parameters<typeof CreateRow>[0]> = {}) =>
  render(<CreateRow uid="me" onCollection={() => {}} onChecked={() => {}} {...over} />);
const OKKIO = { slug: 'okkio', name_en: 'OKKIO Caffe', name_vi: 'OKKIO Caffe', city_id: 'hcmc', place_photos: [{ id: 'p1', photo_uri: 'https://x/okkio.jpg' }] };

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

  it('opens the form from the second part, and the picker from the first', () => {
    appFlags.set('profile_create', true);
    const onCollection = vi.fn();
    row({ onCollection });
    expect(screen.queryByTestId('checkin-picker')).toBeNull();
    fireEvent.click(screen.getByTestId('person-create-collection'));
    expect(onCollection).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('checkin-picker')).toBeNull();
    fireEvent.click(screen.getByTestId('person-create-checkin'));
    expect(screen.getByTestId('checkin-picker')).toBeTruthy();
    expect(onCollection).toHaveBeenCalledTimes(1);
    act(() => picker.props!.onClose());
    expect(screen.queryByTestId('checkin-picker')).toBeNull();
    expect(visit.checkIn).not.toHaveBeenCalled();
  });

  // iOS will not raise one sheet while another is leaving: the visit
  // waits for the picker to have gone.
  it('checks in at the place picked, once the picker has gone', () => {
    appFlags.set('profile_create', true);
    row();
    fireEvent.click(screen.getByTestId('person-create-checkin'));
    act(() => picker.props!.onPick(OKKIO));
    expect(screen.queryByTestId('checkin-picker')).toBeNull();
    expect(visit.checkIn).not.toHaveBeenCalled();
    act(() => picker.props!.onDismiss!());
    expect(visit.checkIn).toHaveBeenCalledWith({ slug: 'okkio', name: 'OKKIO Caffe', cover: 'https://x/okkio.jpg', cityId: 'hcmc' });
    // Once: the dismissal that follows a plain close finds nothing waiting.
    act(() => picker.props!.onDismiss!());
    expect(visit.checkIn).toHaveBeenCalledTimes(1);
  });

  // Modal.onDismiss is iOS's alone; the tests' platform has none.
  it('does not wait for a dismissal the platform never sends', async () => {
    appFlags.set('profile_create', true);
    row();
    fireEvent.click(screen.getByTestId('person-create-checkin'));
    act(() => picker.props!.onPick({ slug: 'bare', name_en: 'Bare', place_photos: [] }));
    await waitFor(() => expect(visit.checkIn).toHaveBeenCalledWith({ slug: 'bare', name: 'Bare', cover: null, cityId: null }));
  });

  it('checks in as you, draws the visit’s own sheet, and passes its reload on to the page', () => {
    appFlags.set('profile_create', true);
    const onChecked = vi.fn();
    row({ uid: 'u9', onChecked });
    expect(visit.given!.uid).toBe('u9');
    expect(screen.getByTestId('the-visit-sheet')).toBeTruthy();
    visit.given!.visits.reload();
    expect(mine.reload).toHaveBeenCalledTimes(1);
    expect(onChecked).toHaveBeenCalledTimes(1);
    expect(() => visit.given!.askToSignIn('checkin')).not.toThrow();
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

  // The page's content has the margin; one more here set the name and the
  // pill 18 in from the cards' edges (owner's screenshot, 1 Dec 2026).
  it('keeps to the page’s edges: the name at the left, the pill at the right', () => {
    appFlags.set('profile_create', true);
    row();
    const drawn = getComputedStyle(screen.getByTestId('person-create'));
    expect([drawn.paddingLeft, drawn.paddingRight]).toEqual(['0px', '0px']);
    expect(drawn.justifyContent).toBe('space-between');
  });

  it('speaks the reader’s language', () => {
    appFlags.set('profile_create', true);
    lang.now = 'vi';
    row();
    expect(screen.getByTestId('person-create').textContent).toBe('Hoạt độngCheck-inBộ sưu tập');
  });
});

// Somebody else's page: the same word over the same thing, and no pill.
describe('FeedName', () => {
  it('is nothing while the switch is off', () => {
    render(<FeedName />);
    expect(screen.queryByTestId('person-feed-name')).toBeNull();
  });

  it('names the feed, at the page’s left edge, with nothing to press', () => {
    appFlags.set('profile_create', true);
    render(<FeedName />);
    const row = screen.getByTestId('person-feed-name');
    expect(row.textContent).toBe('Activity');
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeTruthy();
    expect(row.querySelector('[role="button"]')).toBeNull();
    expect(getComputedStyle(row).paddingLeft).toBe('0px');
  });
});
