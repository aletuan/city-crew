// @vitest-environment jsdom
//
// A visit's note, or the line that asks its owner for one: which of the
// two is drawn, what a screen reader hears, and that a press on either
// asks to edit.

import React from 'react';
import { StyleSheet } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, propsWhere, render, screen, textStyleOf } from '../uitest/render';

vi.mock('../lib/i18n', () => ({ useI18n: () => ({ lang: 'en', t: (en: string) => en }) }));

import VisitNote from './VisitNote';

afterEach(cleanup);

describe('VisitNote', () => {
  it('reads a note back plainly, with "Edit" after it, and opens it for editing on a press anywhere', () => {
    const onEdit = vi.fn();
    render(<VisitNote note="Crisp sourdough." onEdit={onEdit} />);
    const row = screen.getByTestId('visit-note');
    expect(row.getAttribute('aria-label')).toBe('Your note: Crisp sourdough.. Edit');
    // The word, not the pencil alone (owner, 29 Nov 2026): on a line of
    // its own until the words are known to fit — `WordsThenEdit`.
    expect(screen.getByTestId('edit-own').textContent).toBe('Edit');
    expect(screen.getByTestId('edit-own').querySelector('[data-testid="pencil-glyph"]')).toBeTruthy();
    // Ink, not a control inside the control: the note is one press.
    expect(screen.getByTestId('edit-own').getAttribute('role')).toBeNull();
    expect(screen.queryByTestId('visit-note-add')).toBeNull();
    fireEvent.click(row);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it.each([null, undefined, ''])('asks for one in faint italic with the pencil when there is none (%s)', (note) => {
    const onEdit = vi.fn();
    render(<VisitNote note={note} onEdit={onEdit} />);
    const row = screen.getByTestId('visit-note-add');
    expect(row.getAttribute('aria-label')).toBe('Write a few lines about this visit');
    expect(textStyleOf(screen.getByText('Write a few lines about this visit'))?.fontStyle).toBe('italic');
    expect(screen.getByTestId('pencil-glyph')).toBeTruthy();
    expect(screen.queryByTestId('visit-note')).toBeNull();
    fireEvent.click(row);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});

// The card's lead reads at the card's size, four lines; a row of the
// Visited screen at its own, two. The words' face is the caller's.
describe('the note’s face', () => {
  const words = () => propsWhere((q) => q.numberOfLines !== undefined && q.testID === undefined && typeof q.children !== 'string');
  it('is the card’s reading size on four lines at its head', () => {
    render(<VisitNote note="Four lines of words." onEdit={() => {}} lead />);
    expect(words().numberOfLines).toBe(4);
    expect(StyleSheet.flatten(words().style as never)).toMatchObject({ fontSize: 16, lineHeight: 22 });
    expect((StyleSheet.flatten(propsWhere((q) => q.testID === 'visit-note').contentStyle as never) as Record<string, unknown>).alignItems).toBe('flex-start');
  });
  it('is the smaller line on two where the note is not the card’s lead', () => {
    render(<VisitNote note="Words." onEdit={() => {}} />);
    expect(words().numberOfLines).toBe(2);
    expect(StyleSheet.flatten(words().style as never)).toMatchObject({ fontSize: 14, lineHeight: 20 });
  });
});
