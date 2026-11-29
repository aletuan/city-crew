// @vitest-environment jsdom
//
// The line that asks its owner for words: what it says, and that the
// sentence is the press.

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, textStyleOf } from '../uitest/render';

import EditInvite from './EditInvite';

afterEach(cleanup);

describe('EditInvite', () => {
  it('asks in faint italic with the pencil and no "Edit", and the sentence is the press', () => {
    const onEdit = vi.fn();
    render(<EditInvite ask="Write a few lines about this collection" onEdit={onEdit} testID="ask" />);
    const row = screen.getByTestId('ask');
    expect(row.textContent).toBe('Write a few lines about this collection');
    expect(row.getAttribute('aria-label')).toBe('Write a few lines about this collection');
    expect(row.getAttribute('role')).toBe('button');
    expect(textStyleOf(screen.getByText('Write a few lines about this collection'))?.fontStyle).toBe('italic');
    expect(row.querySelector('[data-testid="pencil-glyph"]')).toBeTruthy();
    fireEvent.click(row);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
