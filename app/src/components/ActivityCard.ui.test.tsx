// @vitest-environment jsdom
//
// What a card shows of its collection's thread (C3b): nothing at all
// where there is no thread to open, and the way in, with a figure once
// there is something to count. The rest of the
// card — its head, its photograph, its heart — is pinned where it is
// used, in the person page's test.

import React from 'react';
import { Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within, propsWhere } from '../uitest/render';
import type { Preview, PreviewComment } from '../lib/comments';

const state = vi.hoisted(() => ({ lang: 'en' as 'en' | 'vi' }));
vi.mock('../lib/i18n', () => ({
  useI18n: () => ({ lang: state.lang, t: (en: string, vi: string) => (state.lang === 'vi' ? vi : en) }),
}));

import ActivityCard from './ActivityCard';

const said = (id: string, over: Partial<PreviewComment> = {}): PreviewComment => ({
  id, body: `says ${id}`, created_at: '2026-11-18T00:00:00Z', author: `u-${id}`,
  handle: `@H${id}`, full_name: null, avatar_url: null, ...over,
});
const onComments = vi.fn();
const onHeart = vi.fn();
const show = (comments?: Preview, withThread = true) => render(
  <ActivityCard
    who="Lan" did=" created a collection" title="Old Quarter eats" meta="3 places"
    liked={false} likes={2} onOpen={() => {}} onHeart={onHeart}
    comments={comments} onComments={withThread ? onComments : undefined}
  />,
);
const bubble = () => screen.queryByTestId('activity-comments');
const base = { who: 'Lan', did: ' checked in', title: 'Old Quarter eats', meta: 'Cafés · Hanoi', liked: false, likes: 0, onOpen: () => {} };

beforeEach(() => { vi.clearAllMocks(); state.lang = 'en'; });
afterEach(cleanup);

describe('a card with no thread to open', () => {
  it('draws nothing about comments, whatever it was told of them', () => {
    show({ n: 3, latest: [said('a')], off: false }, false);
    expect(bubble()).toBeNull();
    expect(screen.queryByTestId('activity-previews')).toBeNull();
    // And the heart is as it was.
    expect(screen.getByTestId('activity-heart')).toBeTruthy();
  });
});

describe('the way into the thread', () => {
  it('stands after the heart with no figure while nobody has commented', () => {
    show();
    expect(bubble()!.getAttribute('aria-label')).toBe('Comments');
    expect(screen.queryByTestId('activity-comments-count')).toBeNull();
    expect(screen.queryByTestId('activity-previews')).toBeNull();
    const foot = bubble()!.parentElement!;
    expect(foot.contains(screen.getByTestId('activity-heart'))).toBe(true);
    expect(foot.lastElementChild!.contains(bubble())).toBe(true);
    // At the row's end, the heart still before the bubble (owner, 10 Dec 2026).
    expect(getComputedStyle(foot).justifyContent).toBe('flex-end');
    expect(foot.firstElementChild!.contains(screen.getByTestId('activity-heart'))
      || foot.firstElementChild === screen.getByTestId('activity-heart')).toBe(true);
  });

  it('counts the comments, one in the singular', () => {
    show({ n: 1, latest: [said('a')], off: false });
    expect(screen.getByTestId('activity-comments-count').textContent).toBe('1');
    expect(bubble()!.getAttribute('aria-label')).toBe('1 comment');
    cleanup();
    state.lang = 'vi';
    show({ n: 12, latest: [said('a'), said('b')], off: false });
    expect(screen.getByTestId('activity-comments-count').textContent).toBe('12');
    expect(bubble()!.getAttribute('aria-label')).toBe('12 bình luận');
  });

  it('opens the thread, and leaves the heart alone', () => {
    show({ n: 1, latest: [said('a')], off: false });
    fireEvent.click(bubble()!);
    expect(onComments).toHaveBeenCalledTimes(1);
    expect(onHeart).not.toHaveBeenCalled();
  });
});

// The two newest stood under the foot for a day and were taken off
// (owner, 18 Nov 2026): the figure is the invitation, the thread a press.
// A thread its owner closed with nothing in it (owner, 19 Nov 2026):
// the bubble stays where it was, dimmed, and opens nothing.
describe('a closed, empty thread', () => {
  it('keeps the bubble, off, with no way in and no count', () => {
    render(
      <ActivityCard
        who="Lan" did=" created a collection" title="Old Quarter eats" meta="3 places"
        liked={false} likes={2} onOpen={() => {}} onHeart={onHeart}
        comments={{ n: 0 }} commentsOff
      />,
    );
    expect(bubble()!.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(bubble()!);
    expect(onComments).not.toHaveBeenCalled();
    expect(screen.queryByTestId('activity-comments-count')).toBeNull();
  });

  it('is off even where a way in was handed over, and on without the word', () => {
    render(
      <ActivityCard
        who="Lan" did=" created a collection" title="Old Quarter eats" meta="3 places"
        liked={false} likes={2} onOpen={() => {}} onHeart={onHeart}
        onComments={onComments} commentsOff
      />,
    );
    fireEvent.click(bubble()!);
    expect(onComments).not.toHaveBeenCalled();
    cleanup();
    show({ n: 0, latest: [], off: false });
    expect(bubble()!.getAttribute('aria-disabled')).not.toBe('true');
  });
});

describe('the newest comments', () => {
  it('are not drawn on the card, whatever came with the count', () => {
    render(
      <ActivityCard
        who="Lan" did=" created a collection" title="Old Quarter eats" meta="3 places"
        liked={false} likes={2} onOpen={() => {}} onHeart={onHeart}
        comments={{ n: 3, latest: [said('a'), said('b')] } as Preview} onComments={onComments}
      />,
    );
    expect(screen.getByTestId('activity-comments-count').textContent).toBe('3');
    expect(screen.queryByText(/says a/)).toBeNull();
    expect(screen.queryByTestId('activity-previews')).toBeNull();
  });
});

describe('what a card draws under its words', () => {
  it('draws it after the description’s place, inside the card’s press, and nothing when there is none', () => {
    const { rerender } = render(
      <ActivityCard
        who="Lan" did=" checked in" title="Cộng" meta="Cafés" liked={false} likes={0} onOpen={() => {}}
        under={<Text testID="under-it">a note to edit</Text>}
      />,
    );
    expect(screen.getByTestId('activity-open').contains(screen.getByTestId('under-it'))).toBe(true);
    expect(screen.queryByTestId('activity-desc')).toBeNull();
    rerender(<ActivityCard who="Lan" did=" checked in" title="Cộng" meta="Cafés" liked={false} likes={0} onOpen={() => {}} />);
    expect(screen.queryByTestId('under-it')).toBeNull();
  });
});

// Somebody's own words first, then the place as a row, then the picture
// (owner, 28 Nov 2026).
describe('a card in the place-first order', () => {
  it('draws the words after the head, then the row, then the picture, each outside the other', () => {
    render(<ActivityCard {...base} uri="https://img/c.jpg" lead={<Text>Crisp sourdough.</Text>} placeRow />);
    const lead = screen.getByTestId('activity-lead');
    const open = screen.getByTestId('activity-open');
    const cover = screen.getByTestId('activity-cover');
    expect(lead.textContent).toBe('Crisp sourdough.');
    expect(open.contains(lead)).toBe(false);
    expect(open.contains(cover)).toBe(false);
    expect(screen.getByTestId('activity-line').compareDocumentPosition(lead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lead.compareDocumentPosition(open) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(open.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cover.querySelector('img')!.getAttribute('src')).toBe('https://img/c.jpg');
  });

  it('puts the place in a row with its pin and its ›, the one thing a screen reader hears of the place', () => {
    const onOpen = vi.fn();
    render(<ActivityCard {...base} onOpen={onOpen} placeRow desc="never drawn here" />);
    const row = screen.getByTestId('activity-place-row');
    expect(row.textContent).toBe(`${base.title}${base.meta}`);
    expect(within(row).getByTestId('activity-goes')).toBeTruthy();
    expect(screen.getByTestId('activity-open').getAttribute('aria-label')).toBe(`${base.title}, ${base.meta}`);
    expect(screen.queryByTestId('activity-desc')).toBeNull();
    // The tint where there is no cover, and still a way into the place.
    expect(screen.getByTestId('activity-tint')).toBeTruthy();
    fireEvent.click(screen.getByTestId('activity-cover'));
    fireEvent.click(screen.getByTestId('activity-open'));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  // A visit whose words carry its picture already — a video's cover.
  it('wears no picture under the row when it is bare — neither the cover nor the tint — and still opens the place', () => {
    const onOpen = vi.fn();
    render(<ActivityCard {...base} onOpen={onOpen} uri="https://img/c.jpg" placeRow bare />);
    expect(screen.queryByTestId('activity-cover')).toBeNull();
    expect(screen.queryByTestId('activity-tint')).toBeNull();
    expect(document.querySelector('img[src="https://img/c.jpg"]')).toBeNull();
    fireEvent.click(screen.getByTestId('activity-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('wears its own photos all the same, bare or not', () => {
    render(<ActivityCard {...base} placeRow bare photo={{ pages: [{ uri: 'https://p/1.jpg', cacheKey: '1' }], onPress: vi.fn() }} />);
    expect(screen.getByTestId('activity-photo')).toBeTruthy();
  });

  it('wears a visit\'s own photos under the row, as their own press', () => {
    const onPress = vi.fn();
    render(<ActivityCard {...base} placeRow photo={{ pages: [{ uri: 'https://p/1.jpg', cacheKey: '1' }], onPress }} />);
    expect(screen.queryByTestId('activity-cover')).toBeNull();
    expect(screen.getByTestId('activity-open').compareDocumentPosition(screen.getByTestId('activity-photo')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByTestId('activity-photo'));
    expect(onPress).toHaveBeenCalledWith(0);
  });

  it('is the card it was without it', () => {
    render(<ActivityCard {...base} uri="https://img/c.jpg" />);
    expect(screen.queryByTestId('activity-lead')).toBeNull();
    expect(screen.queryByTestId('activity-place-row')).toBeNull();
    expect(screen.getByTestId('activity-open').querySelector('img')).toBeTruthy();
  });
});

describe('the ⋯ at the head', () => {
  it('is not drawn unless handed, and says what it was told to', () => {
    show();
    expect(screen.queryByTestId('activity-more')).toBeNull();
    cleanup();
    const onPress = vi.fn();
    render(
      <ActivityCard
        who="Lan" did=" checked in" title="Omu-Ba" meta=""
        liked={false} likes={0} onOpen={() => {}}
        onMore={{ onPress, label: 'More about this check-in' }}
      />,
    );
    const more = screen.getByTestId('activity-more');
    expect(more.getAttribute('aria-label')).toBe('More about this check-in');
    fireEvent.click(more);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('what kind, and where the press goes', () => {
  it('draws neither the kind’s glyph nor the › unless asked', () => {
    show();
    expect(screen.queryByTestId('activity-did-glyph')).toBeNull();
    expect(screen.queryByTestId('activity-goes')).toBeNull();
    cleanup();
    render(
      <ActivityCard
        who="Lan" did=" checked in" didGlyph="location-outline" title="Omu-Ba" meta=""
        liked={false} likes={0} onOpen={() => {}} goes
      />,
    );
    expect(screen.getByTestId('activity-did-glyph').getAttribute('data-icon')).toBe('location-outline');
    expect(screen.getByTestId('activity-goes').getAttribute('data-icon')).toBe('chevron-forward');
    expect(screen.getByText('Omu-Ba')).toBeTruthy();
  });
});

// Words are for reading; the line that asks stands only where there are
// none (owner, 29 Nov 2026) — `EditInvite`.
describe('a description, and the line that asks for one', () => {
  const invite = { onPress: vi.fn(), ask: 'Write a few lines about this collection' };

  it('is plain words on two lines, with or without an invitation to hand', () => {
    render(<ActivityCard {...base} desc="Where the broth is." invite={invite} />);
    expect(screen.getByTestId('activity-desc').textContent).toBe('Where the broth is.');
    expect(propsWhere((q) => q.testID === 'activity-desc' && 'numberOfLines' in q).numberOfLines).toBe(2);
    // Nothing in the words edits them, and nothing asks.
    expect(propsWhere((q) => q.testID === 'activity-desc' && 'numberOfLines' in q).onPress).toBeUndefined();
    expect(screen.queryByTestId('activity-desc-add')).toBeNull();
    expect(screen.queryByTestId('pencil-glyph')).toBeNull();
  });

  it('draws nothing in a description’s place on a card that is not the reader’s', () => {
    render(<ActivityCard {...base} desc={null} />);
    expect(screen.queryByTestId('activity-desc')).toBeNull();
    expect(screen.queryByTestId('activity-desc-add')).toBeNull();
  });

  it('asks for one where there is none, in the caller’s words, and leaves the card’s press alone', () => {
    const onOpen = vi.fn();
    render(<ActivityCard {...base} onOpen={onOpen} desc="" invite={invite} />);
    const add = screen.getByTestId('activity-desc-add');
    expect(add.textContent).toBe('Write a few lines about this collection');
    expect(screen.queryByTestId('activity-desc')).toBeNull();
    fireEvent.click(add);
    expect(invite.onPress).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
