// @vitest-environment jsdom
//
// The design system's own tests, for the two paths no screen's test
// happens to take. They were covered on average while `ui.tsx` was one
// file; split by concern (19 Oct 2026) each file is held on its own, and
// these are the paths that average was hiding.

import React from 'react';
import { Animated, StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, fontSizeOf, render, screen, within } from '../../uitest/render';

vi.mock('../../lib/i18n', () => ({
  useI18n: () => ({ lang: 'en', setLang: () => {}, t: (en: string) => en }),
}));

import { Avatar, CHIP_H, CHIP_SLOP, Chip, Glyph, ICON, PHOTO_PRESS_SCALE, PressableScale, RoundIconButton, SECONDARY_CONTROL_H, Screen, Tile, TileGrid, UnderlineChoice, photoDisc, useArrival } from './index';
import { bgHex, colors } from '../../theme';

describe('useArrival', () => {
  // A reader who asked for less motion gets the arrived state, not the
  // absence of it: held still, the value starts and stays at 1.
  it('parks at the arrived state when held still', () => {
    let seen: Animated.Value | null = null;
    const timing = vi.spyOn(Animated, 'timing');
    function Probe() {
      seen = useArrival(300, 0, true);
      return null;
    }
    render(<Probe />);
    expect((seen as unknown as { __getValue: () => number }).__getValue()).toBe(1);
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
  });

  it('starts from nothing and runs when it may move', () => {
    let seen: Animated.Value | null = null;
    const timing = vi.spyOn(Animated, 'timing');
    function Probe() {
      seen = useArrival(300, 40, false);
      return null;
    }
    render(<Probe />);
    expect(timing).toHaveBeenCalledWith(seen, expect.objectContaining({ toValue: 1, duration: 300, delay: 40 }));
    timing.mockRestore();
  });
});

describe('Screen', () => {
  // A plain string becomes the small line above the title; an element is
  // hung as it is (Explore hangs the weather off the date).
  it('sets a string eyebrow in the eyebrow face, above the title', () => {
    render(<Screen title="Trip" eyebrow="INVITATION"><Text>body</Text></Screen>);
    const eyebrow = screen.getByText('INVITATION');
    const title = screen.getByText('Trip');
    expect(eyebrow.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hangs an element eyebrow as it is', () => {
    render(<Screen title="Trip" eyebrow={<Text testID="own">own line</Text>}><Text>body</Text></Screen>);
    expect(screen.getByTestId('own').textContent).toBe('own line');
  });

  // The glass disc behind the way back, and the screen that opts out of
  // it (owner, 12 Nov 2026) — one screen at a time, so the default stays.
  it('draws the way back on glass, unless the screen asks for it bare', () => {
    const fills = (el: HTMLElement) => [el, ...el.querySelectorAll('*')]
      .map((n) => getComputedStyle(n as HTMLElement).backgroundColor)
      .filter((c) => c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent');
    const { unmount } = render(<Screen title="Trip" onBack={() => {}}><Text>body</Text></Screen>);
    expect(fills(screen.getByRole('button', { name: 'Back' }))).toContain(String(colors.surfaceGlass).replace(/,/g, ', '));
    unmount();
    render(<Screen title="Trip" onBack={() => {}} backBare><Text>body</Text></Screen>);
    expect(fills(screen.getByRole('button', { name: 'Back' }))).toEqual([]);
  });

  // A screen's own name at 26, the name of a thing at 20 (owner, 12 Nov
  // 2026), each first line centred on the 44pt control: 5 down at 26, 9
  // at 20, from the display face's 1.276 line box.
  it('sets a thing\'s name a level under a screen\'s, centred on the way back', () => {
    const title = (name: string) => ({ fontSize: `${fontSizeOf(screen.getByText(name))}px` });
    const { unmount } = render(<Screen title="Trips" onBack={() => {}}><Text>body</Text></Screen>);
    expect(title('Trips').fontSize).toBe('26px');
    expect(getComputedStyle(screen.getByText('Trips').parentElement!).paddingTop).toBe('5px');
    unmount();
    render(<Screen title="Sáng cà phê ở Huế cho hai người" compactTitle onBack={() => {}}><Text>body</Text></Screen>);
    const name = screen.getByText('Sáng cà phê ở Huế cho hai người');
    expect(title('Sáng cà phê ở Huế cho hai người').fontSize).toBe('20px');
    expect(getComputedStyle(name.parentElement!).paddingTop).toBe('9px');
  });

  // The subtitle stands 4 under the title, not 2 (owner, 14 Nov 2026): at
  // 2 a date's diacritics came within about 5pt of the title's descenders.
  it('stands the subtitle 4 under the title', () => {
    render(<Screen title="Trip" subtitle="Thứ 7, 14/11" onBack={() => {}}><Text>body</Text></Screen>);
    const column = screen.getByText('Trip').parentElement!;
    expect(column).toBe(screen.getByText('Thứ 7, 14/11').parentElement);
    expect(getComputedStyle(column).rowGap || getComputedStyle(column).gap).toBe('4px');
  });
});

// Explore's kinds, one at a time (owner, 24 Oct 2026): the word and the
// rule say which is chosen, the glyph wears the word's ink, and the far
// end fades into the page the row sits on.
describe('UnderlineChoice', () => {
  const items = [
    { key: 'cafes', label: 'Cafés', icon: 'cafe-outline' as const, testID: 'k-cafes' },
    { key: 'eats', label: 'Eats' },
  ];

  it('marks the chosen one, inks every glyph as its word, and hands back the key tapped', () => {
    const onPick = vi.fn();
    render(<UnderlineChoice items={items} chosen="cafes" onPick={onPick} testID="row" />);
    const cafes = screen.getByRole('button', { name: 'Cafés' });
    expect(cafes.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('button', { name: 'Eats' }).getAttribute('aria-selected')).toBe('false');
    // The accent on the chosen one, the secondary ink on the rest (owner,
    // 30 Oct 2026); an item with no glyph has none.
    expect(cafes.querySelector('[data-icon]')!.getAttribute('data-color')).toBe(String(colors.accent));
    expect(screen.getByRole('button', { name: 'Eats' }).querySelector('[data-icon]')).toBeNull();
    // The word carries the choice.
    expect(getComputedStyle(within(cafes).getByText('Cafés')).color)
      .not.toBe(getComputedStyle(screen.getByText('Eats')).color);
    fireEvent.click(cafes);
    fireEvent.click(screen.getByRole('button', { name: 'Eats' }));
    expect(onPick.mock.calls).toEqual([['cafes'], ['eats']]);
    expect(screen.getByTestId('k-cafes')).toBe(cafes);
    // Not chosen, the same glyph is the word's secondary ink.
    cleanup();
    render(<UnderlineChoice items={items} chosen={null} onPick={onPick} />);
    expect(screen.getByTestId('k-cafes').querySelector('[data-icon]')!.getAttribute('data-color'))
      .toBe(String(colors.textSecondary));
  });

  it('chooses nothing when given nothing', () => {
    render(<UnderlineChoice items={items} chosen={null} onPick={() => {}} testID="row" />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-selected'))).toEqual(['false', 'false']);
  });

  // ── the cut and the fade (owner, 24 Oct 2026) ──
  //
  // jsdom lays nothing out, so the row is measured by hand: react-native-web
  // leaves each node's layout handler on it for a ResizeObserver to call.
  type Layout = { __reactLayoutHandler: (e: unknown) => void };
  const lay = (el: HTMLElement, width: number) => act(() => {
    (el as unknown as Layout).__reactLayoutHandler({ nativeEvent: { layout: { x: 0, y: 0, width, height: 33 } } });
  });
  const kinds = ['a', 'b', 'c', 'd', 'e'].map((k) => ({ key: k, label: k.toUpperCase() }));
  const gapOf = () => getComputedStyle(screen.getByTestId('row-scroll').firstElementChild as HTMLElement).columnGap
    || getComputedStyle(screen.getByTestId('row-scroll').firstElementChild as HTMLElement).gap;
  const measureRow = (edge: number, width = 100) => {
    lay(screen.getByTestId('row-scroll'), edge);
    for (const b of screen.getAllByRole('button')) lay(b, width);
  };

  it('draws no fade, and keeps its own gap, until it has been measured', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} testID="row" />);
    expect(screen.queryByTestId('row-fade')).toBeNull();
    expect(gapOf()).toBe('22px');
    // The row alone is not enough: every item has to be measured too.
    lay(screen.getByTestId('row-scroll'), 390);
    expect(screen.queryByTestId('row-fade')).toBeNull();
  });

  // Five items 100 wide from 22: at 22 the edge at 380 falls in the gap
  // after the third (22–122, 144–244, 266–366, 388–488) — the case the
  // owner's phone showed. The row takes another gap, and the edge cuts.
  it('moves its gap so the edge cuts an item, and fades while there is more', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} testID="row" />);
    measureRow(380);
    expect(gapOf()).not.toBe('22px');
    const fade = screen.getByTestId('row-fade');
    const [from, to] = fade.getAttribute('colors')!.split(',');
    expect(Object.values(bgHex)).toContain(to);
    expect(from).toBe(`${to}00`);
  });

  // On a sheet, the fade ends in the sheet's ground rather than the page's.
  it('fades into the ground it is given', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} ground="#123456" testID="row" />);
    measureRow(380);
    expect(screen.getByTestId('row-fade').getAttribute('colors')).toBe('#12345600,#123456');
  });

  it('takes the fade away once scrolled to the end', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} testID="row" />);
    measureRow(390);
    expect(screen.getByTestId('row-fade')).toBeTruthy();
    const scroll = screen.getByTestId('row-scroll');
    scroll.scrollLeft = 1000;
    fireEvent.scroll(scroll);
    expect(screen.queryByTestId('row-fade')).toBeNull();
  });

  it('draws no fade, at its own gap, when every item fits', () => {
    render(<UnderlineChoice items={kinds.slice(0, 2)} chosen={null} onPick={() => {}} testID="row" />);
    measureRow(390, 60);
    expect(screen.queryByTestId('row-fade')).toBeNull();
    expect(gapOf()).toBe('22px');
  });

  // ── "All" (owner, 25 Oct 2026) ──
  it('puts "All" first, underlined while nothing is chosen, and hands back null for it', () => {
    const onPick = vi.fn();
    const { rerender } = render(<UnderlineChoice items={items} chosen={null} onPick={onPick} all="All" testID="row" />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['All', 'Cafés', 'Eats']);
    expect(screen.getByTestId('row-all').getAttribute('aria-selected')).toBe('true');
    rerender(<UnderlineChoice items={items} chosen="eats" onPick={onPick} all="All" testID="row" />);
    expect(screen.getByTestId('row-all').getAttribute('aria-selected')).toBe('false');
    fireEvent.click(screen.getByTestId('row-all'));
    expect(onPick).toHaveBeenLastCalledWith(null);
  });

  // Search's cities carry the figures their chips did (owner, 25 Oct
  // 2026): after the word, in brackets — and "All" its own, once known.
  it('puts a figure after a word that has one, "All" included', () => {
    const { rerender } = render(<UnderlineChoice items={[{ key: 'hn', label: 'Hà Nội', count: 6 }, { key: 'sg', label: 'Sài Gòn' }]} chosen={null} onPick={() => {}} all="All" allCount={24} testID="row" />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All (24)', 'Hà Nội (6)', 'Sài Gòn']);
    rerender(<UnderlineChoice items={[{ key: 'hn', label: 'Hà Nội', count: 0 }]} chosen={null} onPick={() => {}} all="All" testID="row" />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Hà Nội (0)']);
  });

  // An answer that would leave nothing (owner, 25 Oct 2026): dimmed in
  // place and not taken — but never the chosen one, which is the way back.
  it('dims an item that is off, takes no tap on it, and never dims the chosen one', () => {
    const onPick = vi.fn();
    const off = [{ key: 'a', label: 'A', off: true }, { key: 'b', label: 'B', off: true }, { key: 'c', label: 'C' }];
    render(<UnderlineChoice items={off} chosen="b" onPick={onPick} testID="row" />);
    const [a, b, c] = screen.getAllByRole('button');
    expect([a, b, c].map((el) => el.getAttribute('aria-disabled'))).toEqual(['true', null, null]);
    const opacity = (el: HTMLElement) => getComputedStyle(el.firstElementChild as HTMLElement).opacity;
    expect(opacity(a)).toBe('0.45');
    expect([opacity(b), opacity(c)]).not.toContain('0.45');
    fireEvent.click(a);
    fireEvent.click(b);
    expect(onPick.mock.calls).toEqual([['b']]);
  });

  // The size a Text was given, read off its props: the browser resolves
  // react-native-web's font classes to its own default in jsdom.
  const sizeOf = (el: HTMLElement) => {
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'))!;
    type Fiber = { memoizedProps?: { style?: unknown }; return?: Fiber };
    let f: Fiber | undefined = (el as unknown as Record<string, Fiber>)[key];
    while (f && !f.memoizedProps?.style) f = f.return;
    return (StyleSheet.flatten(f!.memoizedProps!.style as StyleProp<TextStyle>) ?? {}).fontSize;
  };

  // A row of filters: the glyph beside its word, 16 to the word's 15
  // (its stacked form, for Search's Browse, went when Browse became a
  // grid of tiles on 3 Nov 2026).
  it('sets the glyph beside its word', () => {
    render(<UnderlineChoice items={items} chosen={null} onPick={() => {}} testID="row" />);
    const inline = screen.getByRole('button', { name: 'Cafés' });
    expect(getComputedStyle(inline.firstElementChild as HTMLElement).flexDirection).toBe('row');
    expect(inline.querySelector('[data-icon]')!.getAttribute('data-size')).toBe('15');
    expect(sizeOf(within(inline).getByText('Cafés'))).toBe(15);
    expect(gapOf()).toBe('22px');
  });

  // Under a search box the row is tapped with the keyboard up, and a
  // ScrollView's default spends that tap on the keyboard. React Native Web
  // has no keyboard to show it, so the prop is read off the row itself.
  it('takes a tap with the keyboard up', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} testID="row" />);
    const el = screen.getByTestId('row-scroll');
    const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'))!;
    type Fiber = { memoizedProps?: Record<string, unknown>; return?: Fiber };
    let f: Fiber | undefined = (el as unknown as Record<string, Fiber>)[key];
    while (f && !(f.memoizedProps && 'keyboardShouldPersistTaps' in f.memoizedProps)) f = f.return;
    expect(f?.memoizedProps?.keyboardShouldPersistTaps).toBe('handled');
  });

  // The › that stood on the fade came out (owner, 25 Oct 2026): it drew
  // over the item the edge cuts. Measured and scrolled, the row has none.
  it('draws no › on the fade, at its start or anywhere', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} all="All" testID="row" />);
    measureRow(390);
    expect(screen.getByTestId('row-fade')).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'A', 'B', 'C', 'D', 'E']);
    expect(document.querySelector('[data-icon="chevron-forward"]')).toBeNull();
  });

  // The cut is judged where the fade begins, not at the screen's edge: the
  // fade covers the last 28pt, so a cut under it is a cut half seen.
  // Six items 100 wide on a 390 row: against 390 the gap would be 14,
  // against 362 it is 28 — two different rows, so this tells them apart.
  it('cuts an item where the fade begins, not under it', () => {
    render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} all="All" testID="row" />);
    measureRow(390);
    expect(gapOf()).toBe('28px');
  });

  it('draws a fade and an "All" with no names when the row has none', () => {
    const { container } = render(<UnderlineChoice items={kinds} chosen={null} onPick={() => {}} all="All" />);
    // No test names to reach it by: the scroll view is the row's first child.
    lay(container.firstElementChild!.firstElementChild as HTMLElement, 390);
    for (const b of screen.getAllByRole('button')) lay(b, 100);
    expect(container.querySelector('[data-stub="LinearGradient"]')!.getAttribute('data-testid')).toBeNull();
    expect(container.querySelector('[data-testid]')).toBeNull();
    expect(screen.getAllByRole('button')[0].textContent).toBe('All');
  });
});

// The button scale (owner, 28 Oct 2026): a chip draws at `CHIP_H` and, when
// it does something, reaches Apple's 44pt target with the slop rather than
// by drawing itself 44 tall, as it used to.
describe('Chip', () => {
  /** The props React committed for the first host element `pick` accepts. */
  const propsWhere = (pick: (p: Record<string, unknown>) => boolean): Record<string, unknown> => {
    type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
    const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
    const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
    const stack: Fiber[] = [host[key].stateNode.current];
    while (stack.length) {
      const f = stack.pop()!;
      const p = f.memoizedProps;
      if (p && typeof p === 'object' && pick(p)) return p;
      if (f.sibling) stack.push(f.sibling);
      if (f.child) stack.push(f.child);
    }
    throw new Error('no matching element in the committed tree');
  };
  const face = () => StyleSheet.flatten(propsWhere((p) => 'contentStyle' in p).contentStyle as StyleProp<TextStyle>) ?? {};
  const slop = () => propsWhere((p) => 'contentStyle' in p).hitSlop;

  it('draws 32 tall and makes up the 44pt target above and below', () => {
    render(<Chip label="Hoàn Kiếm" onPress={() => {}} />);
    expect(face().minHeight).toBe(CHIP_H);
    expect(CHIP_H).toBe(32);
    expect(slop()).toEqual(CHIP_SLOP);
    expect(CHIP_H + CHIP_SLOP.top + CHIP_SLOP.bottom).toBe(SECONDARY_CONTROL_H);
  });

  it('is the same 32 when it only shows something, and takes no slop', () => {
    render(<Chip label="Cà phê" />);
    expect(face().minHeight).toBe(CHIP_H);
    expect(slop()).toBeUndefined();
  });

  // Its glyph in its word's ink, as `Tile` and `UnderlineChoice` (owner,
  // 3 Nov 2026): the secondary ink idle, the accent chosen.
  it('inks its glyph as its word', () => {
    render(<Chip label="Cà phê" icon="cafe-outline" onPress={() => {}} />);
    expect(document.querySelector('[data-icon]')!.getAttribute('data-color')).toBe(String(colors.textSecondary));
    cleanup();
    render(<Chip label="Cà phê" icon="cafe-outline" active onPress={() => {}} />);
    expect(document.querySelector('[data-icon]')!.getAttribute('data-color')).toBe(String(colors.accent));
  });
});

// The planner's and the taste picker's cells (owner, 3 Nov 2026): one ink
// for the glyph and its word, so the chosen cells are the ones in colour.
describe('Tile', () => {
  const glyph = () => document.querySelector('[data-icon]')!.getAttribute('data-color');

  it('is the secondary ink idle and the accent chosen, glyph and word alike', () => {
    render(<Tile label="Cà phê" icon="cafe-outline" onPress={() => {}} />);
    expect(glyph()).toBe(String(colors.textSecondary));
    const idle = getComputedStyle(screen.getByText('Cà phê')).color;
    expect(screen.getByRole('button').getAttribute('aria-selected')).toBe('false');
    cleanup();
    render(<Tile label="Cà phê" icon="cafe-outline" active onPress={() => {}} />);
    expect(glyph()).toBe(String(colors.accent));
    expect(screen.getByRole('button').getAttribute('aria-selected')).toBe('true');
    expect(getComputedStyle(screen.getByText('Cà phê')).color).not.toBe(idle);
  });

  // Search's Browse (owner, 3 Nov 2026): the smaller cell, to fit two rows
  // of five over the keyboard; the planner's stays as it was.
  it('draws a smaller cell when compact', () => {
    const face = (label: string) => {
      const box = screen.getByRole('button', { name: label }).firstElementChild as HTMLElement;
      return { minHeight: getComputedStyle(box).minHeight, glyph: box.querySelector('[data-icon]')!.getAttribute('data-size') };
    };
    // The committed size, since jsdom does not resolve RN-web's classes.
    // Past the host's own inline style, which a two-line clamp gives it.
    const sizeOf = (el: HTMLElement) => {
      const key = Object.keys(el).find((k) => k.startsWith('__reactFiber'))!;
      type Fiber = { memoizedProps?: { style?: unknown }; return?: Fiber };
      const size = (f: Fiber) => StyleSheet.flatten(f.memoizedProps?.style as StyleProp<TextStyle>)?.fontSize;
      let f: Fiber | undefined = (el as unknown as Record<string, Fiber>)[key];
      while (f && size(f) === undefined) f = f.return;
      return f && size(f);
    };
    const { unmount } = render(<Tile label="Cà phê" icon="cafe-outline" compact onPress={() => {}} />);
    expect(face('Cà phê')).toEqual({ minHeight: '52px', glyph: '22' });
    expect(sizeOf(screen.getByText('Cà phê'))).toBe(13);
    unmount();
    render(<Tile label="Cà phê" icon="cafe-outline" onPress={() => {}} />);
    expect(face('Cà phê')).toEqual({ minHeight: '82px', glyph: '22' });
    expect(sizeOf(screen.getByText('Cà phê'))).toBe(14);
  });
});

// Even columns, the last row padded; the gap between cells both ways.
describe('TileGrid', () => {
  const grid = (gap?: number) => render(
    <TileGrid cols={5} gap={gap}>
      {['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((k) => <Tile key={k} label={k} icon="cafe-outline" />)}
    </TileGrid>,
  );
  const rows = () => [...screen.getByRole('button', { name: 'a' }).parentElement!.parentElement!.children] as HTMLElement[];

  it('lays nine into rows of five and four, the fourth padded to five', () => {
    grid(0);
    expect(rows().map((r) => r.children.length)).toEqual([5, 5]);
    expect(rows().map((r) => r.querySelectorAll('[role="button"]').length)).toEqual([5, 4]);
    expect(rows()[0].style.gap).toBe('0px');
    // The rows take the same gap when given no other.
    expect(rows()[0].parentElement!.style.gap).toBe('0px');
  });

  it('keeps 8 between cells unless told otherwise', () => {
    grid();
    expect(rows()[0].style.gap).toBe('8px');
    expect(rows()[0].parentElement!.style.gap).toBe('8px');
  });

  // Search's Browse: none across, 12 between its two rows.
  it('takes its own gap between the rows', () => {
    render(
      <TileGrid cols={5} gap={0} rowGap={12}>
        {['a', 'b', 'c', 'd', 'e', 'f'].map((k) => <Tile key={k} label={k} icon="cafe-outline" />)}
      </TileGrid>,
    );
    expect(rows()[0].style.gap).toBe('0px');
    expect(rows()[0].parentElement!.style.gap).toBe('12px');
  });
});

// One font (owner, 18 Nov 2026): every name is Ionicons', drawn as asked.
// The six days of a second set, and how it ended, are in `glyph.tsx`.
describe('Glyph', () => {
  const drawn = () => document.querySelector('[data-icon]')!;

  it('draws the name it is given, solid or outlined, with its size and ink', () => {
    // The names the line set used to answer for, and one it never did: a
    // solid one stays solid now, where the set drew its outline.
    for (const name of ['compass-outline', 'calendar', 'bookmark', 'person-outline', 'star', 'location-outline', 'reader-outline', 'chevron-back'] as const) {
      const { unmount } = render(<Glyph name={name} size={22} color="#123456" />);
      expect([drawn().getAttribute('data-icon'), drawn().getAttribute('data-size'), drawn().getAttribute('data-color')])
        .toEqual([name, '22', '#123456']);
      unmount();
    }
    const { container } = render(<Glyph size={15} color="#000" />);
    // Ionicons' own answer to no name: its box, holding nothing.
    expect(container.querySelector('[data-icon]')).toBeNull();
    expect(container.querySelector('[data-size="15"]')).toBeTruthy();
  });

  // The scale (owner, 18 Nov 2026): seven sizes where there were twenty.
  // What keeps it seven is the compiler — a size between two steps is a
  // type error — so the test of that is a line that must not compile: the
  // day `size` is widened to a number, `@ts-expect-error` has nothing to
  // expect and typecheck is red.
  it('draws at a step of the scale and at nothing between, a blank face’s fit apart', () => {
    expect(Object.values(ICON)).toEqual([11, 13, 15, 18, 22, 27, 40]);
    // Each step far enough from the last to be seen as one: 1.15 at least.
    const steps = Object.values(ICON);
    expect(steps.slice(1).every((v, i) => v / steps[i] >= 1.15)).toBe(true);
    // @ts-expect-error — 17 is between two steps.
    const off = <Glyph name="close" size={17} />;
    expect(off.props.size).toBe(17);
    // No size is caption's, where it was a 12 nothing else drew.
    const bare = render(<Glyph name="close" />);
    expect(drawn().getAttribute('data-size')).toBe(String(ICON.meta));
    bare.unmount();
    // `fit` wins over `size`: two fifths of a 41pt face.
    const fitted = render(<Glyph name="person-outline" size={ICON.action} fit={16.4} />);
    expect(drawn().getAttribute('data-size')).toBe('16.4');
    fitted.unmount();
    const face = render(<Avatar size={40} />);
    expect([drawn().getAttribute('data-icon'), drawn().getAttribute('data-size')]).toEqual(['person-outline', '16']);
    face.unmount();
  });
});

// A round control on a photograph under the finger (owner, 5 Dec 2026,
// from Threads' back and forward): it sinks to one figure for the whole
// family and its disc lightens while held, and the light goes when the
// finger lifts.
describe('a disc on a photograph, pressed', () => {
  const springs = () => vi.spyOn(Animated, 'spring');
  // react-native-web starts a press 50 ms after the finger lands.
  const down = (el: Element) => {
    fireEvent.mouseDown(el, { button: 0 });
    act(() => { vi.advanceTimersByTime(60); });
  };
  const up = (el: Element) => fireEvent.mouseUp(el, { button: 0 });
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('lights its whole disc while held, and only a control that asks', () => {
    const spring = springs();
    render(
      <>
        <PressableScale onPress={() => {}} pressTint scaleTo={PHOTO_PRESS_SCALE} contentStyle={photoDisc} testID="lit"><Text>×</Text></PressableScale>
        <PressableScale onPress={() => {}} testID="plain"><Text>go</Text></PressableScale>
      </>,
    );
    const lit = screen.getByTestId('lit');
    expect(within(lit).queryByTestId('press-tint')).toBeNull();
    down(lit);
    const tint = within(lit).getByTestId('press-tint');
    const at = getComputedStyle(tint);
    expect(at.backgroundColor).toBe('rgba(255, 255, 255, 0.18)');
    expect(at.position).toBe('absolute');
    // Under the glyph, not over it.
    expect(tint.nextElementSibling!.textContent).toBe('×');
    expect(spring.mock.calls.at(-1)![1]).toMatchObject({ toValue: 0.94 });
    up(lit);
    expect(within(lit).queryByTestId('press-tint')).toBeNull();
    expect(spring.mock.calls.at(-1)![1]).toMatchObject({ toValue: 1 });
    const plain = screen.getByTestId('plain');
    down(plain);
    expect(within(plain).queryByTestId('press-tint')).toBeNull();
    spring.mockRestore();
  });

  it('carries the bar’s disc inside the control, faded with the glass and lit with the press', () => {
    const spring = springs();
    const glass = new Animated.Value(0.5);
    render(<RoundIconButton icon="chevron-back" onPress={() => {}} glass={glass} glassTestID="disc" testID="back" />);
    const back = screen.getByTestId('back');
    const disc = screen.getByTestId('disc');
    // In the scaling view, so it sinks with the glyph.
    expect(back.contains(disc)).toBe(true);
    const at = getComputedStyle(disc);
    expect([at.width, at.height, at.left, at.top]).toEqual(['36px', '36px', '4px', '4px']);
    expect(at.backgroundColor).toBe('rgba(10, 11, 10, 0.58)');
    expect(at.opacity).toBe('0.5');
    // The 44 box around it is bare: the disc is the ground.
    expect(getComputedStyle(disc.parentElement!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(screen.queryByTestId('disc-lit')).toBeNull();
    down(back);
    expect(disc.contains(screen.getByTestId('disc-lit'))).toBe(true);
    expect(spring.mock.calls.at(-1)![1]).toMatchObject({ toValue: PHOTO_PRESS_SCALE });
    up(back);
    expect(screen.queryByTestId('disc-lit')).toBeNull();
    spring.mockRestore();
  });

  it('keeps the page’s own sink and no disc on a round control off the photograph', () => {
    const spring = springs();
    render(<RoundIconButton icon="chevron-back" onPress={() => {}} bare testID="back" />);
    const back = screen.getByTestId('back');
    down(back);
    expect(spring.mock.calls.at(-1)![1]).toMatchObject({ toValue: 0.92 });
    expect(within(back).queryByTestId('press-tint')).toBeNull();
    spring.mockRestore();
  });
});
