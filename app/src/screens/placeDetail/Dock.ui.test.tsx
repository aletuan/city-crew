// @vitest-environment jsdom
//
// A place's actions in the tab bar's dock — `placeDetail/Dock`. What the
// island offers for each place it can be on, whose presses those are,
// and when the hook says it may show.

import React from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '../../uitest/render';
import type { Place } from '../../lib/data';
import type { Nav } from '../../nav';
import { colors } from '../../theme';

const state = vi.hoisted(() => ({ saved: false, ducked: true, top: 0 }));
const spies = vi.hoisted(() => ({ openLink: vi.fn(), duck: vi.fn() }));
vi.mock('../../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));
vi.mock('../../lib/save', () => ({ useIsSaved: () => state.saved }));
vi.mock('../../lib/theme', () => ({ useScheme: () => ({ scheme: 'light' }) }));
vi.mock('./InfoCard', () => ({ openLink: spies.openLink }));
vi.mock('../../components/tabBarDuck', () => ({ useDuckOnScroll: () => spies.duck, useTabBarDucked: () => state.ducked }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: state.top, bottom: 0, left: 0, right: 0 }) }));
// The settle gate is `DockSlot`'s, tested there: "may show" is "shows".
vi.mock('../../components/DockSlot', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useDockOffer: (on: boolean) => on,
}));

import { PlaceDock, usePlaceDock } from './Dock';

const place = (over: Partial<Place> = {}) => ({
  slug: 'cong', name_en: 'Cộng Cà Phê', lat: 21.03, lng: 105.85, google_place_id: 'ChIJabc', ...over,
} as Place);
const nowhere = () => place({ lat: null, lng: null, google_place_id: null, address: null });
const island = () => within(screen.getByTestId('detail-dock')).getAllByRole('button')[0];
const iconOf = (el: Element) => el.querySelector('[data-icon]')!;

beforeEach(() => { state.saved = false; state.ducked = true; state.top = 0; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('PlaceDock', () => {
  const draw = (over: Partial<React.ComponentProps<typeof PlaceDock>> = {}) => {
    const onSave = vi.fn();
    const press = vi.fn();
    render(<PlaceDock visible place={place()} name="Cộng Cà Phê" checkin={{ worn: false, press }} onSave={onSave} {...over} />);
    return { onSave, press };
  };

  it('says Check in over the place’s name, and the island is the head’s own press', () => {
    const { press, onSave } = draw();
    expect(island().textContent).toBe('Check inCộng Cà Phê');
    expect(iconOf(island()).getAttribute('data-icon')).toBe('checkmark-circle-outline');
    fireEvent.click(island());
    expect(press).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(spies.openLink).not.toHaveBeenCalled();
  });

  it('puts Directions and the bookmark at its end, each its own press and named', () => {
    const { press, onSave } = draw();
    const route = screen.getByRole('button', { name: 'Directions' });
    expect(route).toBe(screen.getByTestId('detail-dock-directions'));
    expect(iconOf(route).getAttribute('data-icon')).toBe('navigate');
    fireEvent.click(route);
    // The route from wherever the reader is, not the place's pin.
    expect(spies.openLink).toHaveBeenCalledTimes(1);
    expect(spies.openLink.mock.calls[0][0]).toContain('/maps/dir/');
    expect(spies.openLink.mock.calls[0][1]).toBe('Could not open Maps');
    const save = screen.getByRole('button', { name: 'Save to a collection' });
    expect(save).toBe(screen.getByTestId('detail-dock-save'));
    expect(iconOf(save).getAttribute('data-icon')).toBe('bookmark-outline');
    fireEvent.click(save);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(press).not.toHaveBeenCalled();
    // In reading order: the sentence, the way there, the bookmark.
    expect(route.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says a visit made today, and still lends the press: the options are the head’s', () => {
    const { press } = draw({ checkin: { worn: true, press: vi.fn() } });
    expect(island().textContent).toBe('VisitedCộng Cà Phê');
    expect(iconOf(island()).getAttribute('data-icon')).toBe('checkmark-circle');
    expect(press).not.toHaveBeenCalled();
  });

  it('fills the bookmark in the accent for a saved place, under its other name', () => {
    state.saved = true;
    draw();
    const save = screen.getByRole('button', { name: 'Saved — change collections' });
    expect(save).toBe(screen.getByTestId('detail-dock-saved'));
    expect(iconOf(save).getAttribute('data-icon')).toBe('bookmark');
    expect(iconOf(save).getAttribute('data-color')).toBe(String(colors.accent));
    expect(screen.queryByTestId('detail-dock-save')).toBeNull();
  });

  // `place_checkin` off: no button in the head to lend.
  it('leads with Directions when there is no check-in, and keeps the bookmark', () => {
    const { onSave } = draw({ checkin: null });
    expect(island().textContent).toBe('DirectionsCộng Cà Phê');
    expect(iconOf(island()).getAttribute('data-icon')).toBe('navigate');
    expect(screen.queryByTestId('detail-dock-directions')).toBeNull();
    fireEvent.click(island());
    expect(spies.openLink).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('detail-dock-save'));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('offers no way to a place with nowhere to route to', () => {
    draw({ place: nowhere() });
    expect(island().textContent).toBe('Check inCộng Cà Phê');
    expect(screen.queryByTestId('detail-dock-directions')).toBeNull();
    expect(screen.getByTestId('detail-dock-save')).toBeTruthy();
  });

  // Every place can be saved, so there is always a sentence.
  it('is the bookmark alone, as the sentence, with neither', () => {
    const { onSave } = draw({ place: nowhere(), checkin: null });
    expect(island().textContent).toBe('Save to a collectionCộng Cà Phê');
    expect(iconOf(island()).getAttribute('data-icon')).toBe('bookmark-outline');
    expect(within(screen.getByTestId('detail-dock')).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(island());
    expect(onSave).toHaveBeenCalledTimes(1);
    cleanup();
    state.saved = true;
    draw({ place: nowhere(), checkin: null });
    expect(island().textContent).toBe('Saved — change collectionsCộng Cà Phê');
    expect(iconOf(island()).getAttribute('data-icon')).toBe('bookmark');
  });

  it('is not on the page while it may not show', () => {
    draw({ visible: false });
    expect(screen.queryByTestId('detail-dock')).toBeNull();
  });
});

describe('usePlaceDock', () => {
  const barScroll = vi.fn();
  const on = () => screen.getByTestId('dock').textContent;

  it('waits for the head to be measured, then for its foot to pass under the top bar', () => {
    let api!: ReturnType<typeof usePlaceDock>;
    function Hold() { api = usePlaceDock({ heroH: 400, barScroll, navigation: {} as Nav }); return <Text testID="dock">{String(api.dock)}</Text>; }
    render(<Hold />);
    const at = (y: number) => act(() => api.onScroll({ nativeEvent: { contentOffset: { y } } } as never));
    at(5000);
    expect(on()).toBe('false');
    act(() => api.onHeadLayout({ nativeEvent: { layout: { y: 10, height: 150 } } } as never));
    // 400 + 10 + 150 = 560, less the bar's 50.
    at(510);
    expect(on()).toBe('false');
    at(511);
    expect(on()).toBe('true');
    at(510);
    expect(on()).toBe('false');
    // Every event goes to the two bars as well.
    expect(barScroll).toHaveBeenCalledTimes(4);
    expect(spies.duck).toHaveBeenCalledTimes(4);
  });

  it('counts the clock’s height into the bar, and needs the tab bar gone', () => {
    state.top = 59;
    let api!: ReturnType<typeof usePlaceDock>;
    function Hold() { api = usePlaceDock({ heroH: 400, barScroll, navigation: {} as Nav }); return <Text testID="dock">{String(api.dock)}</Text>; }
    const { rerender } = render(<Hold />);
    act(() => api.onHeadLayout({ nativeEvent: { layout: { y: 0, height: 160 } } } as never));
    act(() => api.onScroll({ nativeEvent: { contentOffset: { y: 451 } } } as never));
    expect(on()).toBe('false');
    act(() => api.onScroll({ nativeEvent: { contentOffset: { y: 452 } } } as never));
    expect(on()).toBe('true');
    state.ducked = false;
    rerender(<Hold />);
    expect(on()).toBe('false');
  });
});
