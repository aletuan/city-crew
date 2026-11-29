// @vitest-environment jsdom
//
// Somebody's own words and the word that edits them: where "Edit" stands
// when the words fit and when they do not, what presses, and the line
// that asks when nothing is written.

import React from 'react';
import { StyleSheet } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, propsWhere, render, screen, textStyleOf } from '../uitest/render';

vi.mock('../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));

import WordsThenEdit, { EditInvite } from './WordsThenEdit';

afterEach(cleanup);

const FACE = { fontSize: 13, lineHeight: 18 };
/** The unseen copy's count comes back: the words, with the tail, want this many lines. */
const counted = (n: number) => act(() => {
  (propsWhere((q) => q.testID === 'edit-count').onTextLayout as (e: unknown) => void)({ nativeEvent: { lines: Array.from({ length: n }, () => ({})) } });
});
const shown = () => propsWhere((q) => q.testID === 'words' && 'numberOfLines' in q);

describe('WordsThenEdit', () => {
  it('puts "Edit" on a line of its own until the words are known to fit', () => {
    render(<WordsThenEdit text="Five baristas chose these." style={FACE} lines={2} onEdit={() => {}} testID="words" />);
    expect(screen.getByTestId('words').textContent).toBe('Five baristas chose these.');
    expect(shown().numberOfLines).toBe(2);
    expect(screen.getByTestId('edit-own').textContent).toBe('Edit');
    expect(screen.queryByTestId('edit-tail')).toBeNull();
  });

  it('moves it to the end of the last word when they fit, and takes the line away', () => {
    render(<WordsThenEdit text="Five baristas chose these." style={FACE} lines={2} onEdit={() => {}} testID="words" />);
    counted(2);
    expect(screen.queryByTestId('edit-own')).toBeNull();
    // Inside the words' own text: no-break spaces, the pencil, the word.
    const words = screen.getByTestId('words');
    expect(words.textContent).toBe('Five baristas chose these.\u00A0\u00A0\u00A0Edit');
    expect(words.contains(screen.getByTestId('edit-tail'))).toBe(true);
    expect(screen.getByTestId('edit-tail').querySelector('[data-testid="pencil-glyph"]')).toBeTruthy();
  });

  it('keeps the line of its own for words that want more lines than they are shown', () => {
    render(<WordsThenEdit text="Long." style={FACE} lines={2} onEdit={() => {}} testID="words" />);
    counted(3);
    expect(screen.getByTestId('edit-own')).toBeTruthy();
    expect(screen.getByTestId('words').textContent).toBe('Long.');
    // And goes back to it when a narrower page makes fitting words spill.
    counted(2);
    expect(screen.queryByTestId('edit-own')).toBeNull();
    counted(3);
    expect(screen.getByTestId('edit-own')).toBeTruthy();
  });

  it('counts on a copy nobody sees, hears or presses, as wide as the words', () => {
    render(<WordsThenEdit text="Words." style={FACE} lines={2} testID="words" />);
    const copy = screen.getByTestId('edit-count');
    expect(copy.textContent).toBe('Words.\u00A0\u00A0\u00A0Edit');
    expect(propsWhere((q) => q.testID === 'edit-count').numberOfLines).toBeUndefined();
    const box = propsWhere((q) => q['aria-hidden'] === true);
    expect(StyleSheet.flatten(box.style as never)).toMatchObject({ position: 'absolute', left: 0, right: 0, opacity: 0 });
    expect(box.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(propsWhere((q) => q.testID === 'edit-count').style as never)).toMatchObject(FACE);
  });

  it('is a press of its own with onEdit, wherever it stands', () => {
    const onEdit = vi.fn();
    render(<WordsThenEdit text="Words." style={FACE} lines={2} onEdit={onEdit} testID="words" />);
    fireEvent.click(screen.getByTestId('edit-own'));
    expect(screen.getByTestId('edit-own').getAttribute('aria-label')).toBe('Edit');
    counted(1);
    fireEvent.click(screen.getByTestId('edit-tail'));
    expect(onEdit).toHaveBeenCalledTimes(2);
    // The words themselves are not it.
    expect(shown().onPress).toBeUndefined();
  });

  it('is only ink without one: whoever wraps the words takes the press', () => {
    render(<WordsThenEdit text="Words." style={FACE} lines={4} testID="words" />);
    expect(screen.getByTestId('edit-own').getAttribute('role')).toBeNull();
    counted(1);
    expect(screen.queryByTestId('edit-tail')).toBeNull();
    expect(screen.getByTestId('words').textContent).toBe('Words.\u00A0\u00A0\u00A0Edit');
  });
});

describe('EditInvite', () => {
  it('asks in faint italic with the pencil and no "Edit", and the sentence is the press', () => {
    const onEdit = vi.fn();
    render(<EditInvite ask="Write a few lines about this collection" onEdit={onEdit} testID="ask" />);
    const row = screen.getByTestId('ask');
    expect(row.textContent).toBe('Write a few lines about this collection');
    expect(row.getAttribute('aria-label')).toBe('Write a few lines about this collection');
    expect(textStyleOf(screen.getByText('Write a few lines about this collection'))?.fontStyle).toBe('italic');
    expect(row.querySelector('[data-testid="pencil-glyph"]')).toBeTruthy();
    fireEvent.click(row);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
