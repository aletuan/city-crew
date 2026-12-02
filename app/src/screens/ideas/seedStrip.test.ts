import { describe, expect, it } from 'vitest';
import { chosenOf, named, STRIP_MOST, stripOf } from './seedStrip';
import type { Seed } from './useSeedLists';

const seed = (slug: string, places: string[] = [], over: Record<string, string> = {}): Seed => ({
  c: { slug, title_en: slug, title_vi: slug, title_ja: slug, ...over } as unknown as Seed['c'],
  members: places.map((p) => ({ slug: p })) as unknown as Seed['members'],
});
const slugs = (xs: Seed[]) => xs.map((x) => x.c.slug);

describe('stripOf', () => {
  const own = [seed('mine1'), seed('mine2')];
  const community = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => seed(k));

  it('puts yours before the community and stops at the most a strip holds', () => {
    const { all, shown, rest } = stripOf(own, community, []);
    expect(slugs(all)).toEqual(['mine1', 'mine2', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
    expect(slugs(shown)).toEqual(['mine1', 'mine2', 'a', 'b', 'c', 'd', 'e', 'f']);
    expect(shown).toHaveLength(STRIP_MOST);
    expect(rest).toBe(2);
  });

  it('leads with what was ticked out of its sight, in the lists’ own order', () => {
    const { all, shown, rest } = stripOf(own, community, ['h', 'mine2', 'gone']);
    expect(slugs(all).slice(0, 4)).toEqual(['mine2', 'h', 'mine1', 'a']);
    expect(slugs(shown)).toContain('h');
    expect(rest).toBe(2);
  });

  it('shows every list that leads, past the most if it must', () => {
    const { shown, rest } = stripOf(own, community, [...slugs(own), ...slugs(community)]);
    expect(shown).toHaveLength(10);
    expect(rest).toBe(0);
  });

  it('leaves nothing over when they all fit', () => {
    expect(stripOf(own, [], [])).toMatchObject({ rest: 0 });
    expect(stripOf([], [], [])).toEqual({ all: [], shown: [], rest: 0 });
  });
});

describe('chosenOf', () => {
  const all = [seed('a', ['p1', 'p2']), seed('b', ['p2', 'p3']), seed('c', ['p9'])];

  it('counts the ticked lists, and a place they share once', () => {
    expect(chosenOf(all, ['a', 'b'])).toEqual({ lists: 2, places: 3 });
    expect(chosenOf(all, ['c'])).toEqual({ lists: 1, places: 1 });
  });

  it('counts nothing for no tick, or for a tick on a list not offered here', () => {
    expect(chosenOf(all, [])).toEqual({ lists: 0, places: 0 });
    expect(chosenOf(all, ['elsewhere'])).toEqual({ lists: 0, places: 0 });
  });
});

describe('named', () => {
  const all = [
    seed('pho', [], { title_en: 'Pho run', title_vi: 'Chạy phở', title_ja: 'フォー巡り' }),
    seed('lakes', [], { title_en: 'Lakes', title_vi: 'Hồ', title_ja: '湖' }),
  ];

  it('keeps them all for an empty search, or one of spaces', () => {
    expect(named(all, '')).toBe(all);
    expect(named(all, '   ')).toBe(all);
  });

  it('finds a list by its name in any language, marks and case aside', () => {
    expect(slugs(named(all, 'CHAY PHO'))).toEqual(['pho']);
    expect(slugs(named(all, 'lake'))).toEqual(['lakes']);
    expect(slugs(named(all, '湖'))).toEqual(['lakes']);
    expect(named(all, 'zzz')).toEqual([]);
  });
});
