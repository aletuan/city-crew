import { describe, expect, it } from 'vitest';
import { applyDraft, dropSlot, edgeSpeed, gridSlot, gridStepAside, moveItem, sameOrder, stepAside, gridLandTravel, landTravel } from './order';

const LIST = ['a', 'b', 'c', 'd'];

describe('moveItem', () => {
  it('moves one down and closes the gap', () => {
    expect(moveItem(LIST, 0, 1)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('moves one up', () => {
    expect(moveItem(LIST, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
  });

  it('moves across the middle without losing anything', () => {
    expect(moveItem(LIST, 1, 3)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveItem(LIST, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('leaves the original alone', () => {
    moveItem(LIST, 0, 3);
    expect(LIST).toEqual(['a', 'b', 'c', 'd']);
  });

  // The two buttons at the ends of the list press against these every time
  // somebody taps the one that cannot do anything.
  it('does nothing for a move that goes nowhere or off the end', () => {
    expect(moveItem(LIST, 1, 1)).toEqual(LIST);
    expect(moveItem(LIST, 0, -1)).toEqual(LIST);
    expect(moveItem(LIST, 3, 4)).toEqual(LIST);
    expect(moveItem(LIST, 9, 0)).toEqual(LIST);
  });

  it('has nothing to move in an empty list', () => {
    expect(moveItem([], 0, 0)).toEqual([]);
  });
});

describe('sameOrder', () => {
  it('is true for the same run', () => {
    expect(sameOrder(LIST, ['a', 'b', 'c', 'd'])).toBe(true);
  });

  it('is false once anything has swapped', () => {
    expect(sameOrder(LIST, moveItem(LIST, 0, 1))).toBe(false);
  });

  // Moved and moved back: nothing to write, and the Save button should say
  // so rather than firing four updates that change no row.
  it('is true again after a move is undone', () => {
    expect(sameOrder(LIST, moveItem(moveItem(LIST, 0, 2), 2, 0))).toBe(true);
  });

  it('is false for lists of different lengths', () => {
    expect(sameOrder(LIST, ['a', 'b', 'c'])).toBe(false);
  });

  it('is true for two empty lists', () => {
    expect(sameOrder([], [])).toBe(true);
  });
});

describe('applyDraft', () => {
  const m = (...slugs: string[]) => slugs.map((slug) => ({ slug }));
  const slugs = (list: { slug: string }[]) => list.map((p) => p.slug);

  it('is the members themselves when nothing is drafted', () => {
    const members = m('a', 'b');
    expect(applyDraft(members, null)).toBe(members);
  });

  it('puts the members in the drafted order', () => {
    expect(slugs(applyDraft(m('a', 'b', 'c'), ['c', 'a', 'b']))).toEqual(['c', 'a', 'b']);
  });

  // A reload landed while the write was waiting.
  it('appends a member that arrived after the draft, and drops one that left', () => {
    expect(slugs(applyDraft(m('a', 'c', 'new'), ['c', 'gone', 'a']))).toEqual(['c', 'a', 'new']);
  });

  it('hands back the members’ own objects, not copies', () => {
    const members = m('a', 'b');
    const out = applyDraft(members, ['b', 'a']);
    expect(out[0]).toBe(members[1]);
    expect(out[1]).toBe(members[0]);
  });
});

// Rows of different heights on purpose: a place with no neighbourhood is a
// line shorter, and a single row height put the drop a row off.
describe('dropSlot', () => {
  const pitches = [60, 40, 60, 60];

  it('stays put until the centre is past half the next row', () => {
    expect(dropSlot(pitches, 0, 0)).toBe(0);
    expect(dropSlot(pitches, 0, 19)).toBe(0);
    expect(dropSlot(pitches, 0, 20)).toBe(1);
  });

  it('counts the real height of each row it crosses', () => {
    // Past the 40 and half of the next 60: 40 + 30.
    expect(dropSlot(pitches, 0, 69)).toBe(1);
    expect(dropSlot(pitches, 0, 70)).toBe(2);
  });

  it('moves up the same way', () => {
    expect(dropSlot(pitches, 3, -29)).toBe(3);
    expect(dropSlot(pitches, 3, -30)).toBe(2);
    expect(dropSlot(pitches, 3, -80)).toBe(1);
  });

  it('stops at either end however far the finger goes', () => {
    expect(dropSlot(pitches, 1, 10_000)).toBe(3);
    expect(dropSlot(pitches, 2, -10_000)).toBe(0);
  });
});

describe('stepAside', () => {
  it('moves the rows passed on the way down up by the lifted pitch', () => {
    expect([0, 1, 2, 3].map((i) => stepAside(i, 0, 2, 60))).toEqual([0, -60, -60, 0]);
  });

  it('moves the rows passed on the way up down by it', () => {
    expect([0, 1, 2, 3].map((i) => stepAside(i, 3, 1, 60))).toEqual([0, 60, 60, 0]);
  });

  it('moves nothing while the row is over its own place', () => {
    expect([0, 1, 2].map((i) => stepAside(i, 1, 1, 60))).toEqual([0, 0, 0]);
  });
});

// A grid of 3 columns, cells 100 apart, 8 tiles:
//   0 1 2
//   3 4 5
//   6 7
describe('gridSlot', () => {
  const at = (from: number, dx: number, dy: number) => gridSlot(8, 3, 100, from, dx, dy);

  it('stays put until the tile is half a cell over, either way', () => {
    expect(at(4, 49, 0)).toBe(4);
    expect(at(4, 50, 0)).toBe(5);
    expect(at(4, -50, 0)).toBe(3);
    expect(at(4, 0, 49)).toBe(4);
    expect(at(4, 0, 50)).toBe(7);
    expect(at(4, 0, -50)).toBe(1);
  });

  it('reads the cell a diagonal reaches', () => {
    expect(at(0, 200, 100)).toBe(5);
    expect(at(7, -100, -200)).toBe(0);
  });

  it('keeps to the grid however far the finger goes', () => {
    expect(at(1, 10_000, 0)).toBe(2);
    expect(at(1, -10_000, 0)).toBe(0);
    expect(at(4, 0, -10_000)).toBe(1);
  });

  // The last row is short: below or beside its end is the last tile.
  it('lands on the last tile past the end of the list', () => {
    expect(at(0, 200, 200)).toBe(7);
    expect(at(4, 0, 10_000)).toBe(7);
  });
});

describe('gridStepAside', () => {
  const shift = (from: number, to: number) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => gridStepAside(i, from, to, 3, 100));
  const still = { dx: 0, dy: 0 };

  it('moves the tiles passed forward one cell back, wrapping to the row above', () => {
    expect(shift(1, 4)).toEqual([
      still, still,
      { dx: -100, dy: 0 }, { dx: 200, dy: -100 }, { dx: -100, dy: 0 },
      still, still, still,
    ]);
  });

  it('moves the tiles passed backward one cell on, wrapping to the row below', () => {
    expect(shift(5, 1)).toEqual([
      still,
      { dx: 100, dy: 0 }, { dx: -200, dy: 100 }, { dx: 100, dy: 0 }, { dx: 100, dy: 0 },
      still, still, still,
    ]);
  });

  it('moves nothing while the tile is over its own cell', () => {
    expect(shift(4, 4)).toEqual(Array(8).fill(still));
  });
});

// A list showing 100 to 700, the edges 80 deep, at most 20 a frame.
describe('edgeSpeed', () => {
  const at = (y: number) => edgeSpeed(y, 100, 700, 80, 20);

  it('scrolls nothing while the finger is clear of both edges', () => {
    expect([at(180), at(400), at(620)]).toEqual([0, 0, 0]);
  });

  it('scrolls back near the top and on near the foot, faster the deeper in', () => {
    expect(at(160)).toBe(-5);
    expect(at(120)).toBe(-15);
    expect(at(640)).toBe(5);
    expect(at(680)).toBe(15);
  });

  it('goes no faster than the most once past an edge', () => {
    expect([at(100), at(40)]).toEqual([-20, -20]);
    expect([at(700), at(800)]).toEqual([20, 20]);
  });
});

// What is left of a drag when it is let go (owner, 14 Dec 2026): the
// distance between where a row lifted and where it lands, for the hook
// to take off the finger's travel.
describe('landTravel', () => {
  const pitches = [60, 140, 100, 80];

  it('is nothing for a row put down where it lifted', () => {
    expect(landTravel(pitches, 2, 2)).toBe(0);
  });

  it('is the pitches of the rows passed going down, their own and not the held row’s', () => {
    expect(landTravel(pitches, 0, 1)).toBe(140);
    expect(landTravel(pitches, 0, 3)).toBe(140 + 100 + 80);
  });

  it('is the same going up, the other way', () => {
    expect(landTravel(pitches, 3, 2)).toBe(-100);
    expect(landTravel(pitches, 3, 0)).toBe(-(60 + 140 + 100));
  });
});

describe('gridLandTravel', () => {
  it('is the cells between, across and down, round a row’s end', () => {
    expect(gridLandTravel(4, 4, 3, 100)).toEqual({ dx: 0, dy: 0 });
    expect(gridLandTravel(0, 2, 3, 100)).toEqual({ dx: 200, dy: 0 });
    // From the second row's middle to the first row's start.
    expect(gridLandTravel(4, 0, 3, 100)).toEqual({ dx: -100, dy: -100 });
    // From a row's end to the next row's start: back across, one down.
    expect(gridLandTravel(2, 3, 3, 110)).toEqual({ dx: -220, dy: 110 });
  });
});
