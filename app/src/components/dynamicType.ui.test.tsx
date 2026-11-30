// @vitest-environment jsdom
//
// Dynamic Type, and the three boxes that cannot grow with it.
//
// A reader's text size multiplies every `Text` in the app, and nearly
// every layout here takes that: buttons are `minHeight`, rows are padding
// around their words. Three boxes are fixed by their nature — the 60pt
// tab bar, the 20pt shut sash drawn across a photograph, the 21pt count
// badge. The sash and the badge cap their caption at `labelScaleCap` so
// it is smaller rather than clipped; the tab bar has carried no words
// since 11 Oct 2026, so there is nothing in it to grow. Everything else is left to scale, and
// that half of the rule is pinned here too: a cap that crept onto body
// copy would be the app deciding how big a reader's own words may be.
//
// react-native-web has no Dynamic Type and drops `maxFontSizeMultiplier`
// on the floor, so the prop is read on its way into `Text` rather than
// off the DOM: the module is wrapped once, and every caption's cap is
// recorded against its words.

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, textStyleOf } from '../uitest/render';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import type { Place } from '../lib/data';

/** What each run of words was rendered with. */
const caps = vi.hoisted(() => new Map<string, number | null | undefined>());
vi.mock('react-native', async (orig) => {
  const rn = await orig<typeof import('react-native')>();
  const R = await import('react');
  const words = (c: unknown): string => Array.isArray(c)
    ? c.map(words).join('')
    : (typeof c === 'string' || typeof c === 'number') ? String(c) : '';
  const Text = (props: React.ComponentProps<typeof rn.Text>) => {
    const w = words(props.children);
    if (w) caps.set(w, props.maxFontSizeMultiplier);
    return R.createElement(rn.Text, props);
  };
  return { ...rn, Text };
});
vi.mock('../lib/i18n', () => ({
  useI18n: () => ({ lang: 'en', setLang: () => {}, t: (en: string) => en }),
}));
vi.mock('../lib/save', () => {
  const useSave = () => ({ save: () => {}, isSaved: () => false });
  return { useSave, useMyLists: () => (useSave() as { mine?: unknown }).mine, useSaveActions: () => useSave(),
    // The bookmark's fill, a hook of its own — see `useIsSaved`.
    useIsSaved: () => false };
});
vi.mock('../lib/auth', () => {
  const m = { useAuth: () => ({ session: { user: { id: 'me' } } }) };
  const all = () => (m as { useAuth: () => object }).useAuth();
  return { ...m, useSession: all, useProfile: all, useAuthActions: all, useAuthEvent: () => {} };
});
vi.mock('../lib/crew', () => ({ useCrew: () => ({ ships: { data: [], reload: () => {}, loadedAt: Date.now() } }) }));
vi.mock('../lib/invitations', () => ({ useInvitations: () => ({ waiting: 0 }) }));
vi.mock('../lib/theme', () => ({ useScheme: () => ({ scheme: 'dark' }) }));

import { labelScaleCap } from '../theme';

// The badge's ink, made a value no other token has: in the look the
// runner wears it is the fill's ink to the digit, and a count drawn in
// `accentInk` again would pass.
vi.mock('../theme', async (actual) => {
  const m = await actual<typeof import('../theme')>();
  return { ...m, colors: { ...m.colors, badgeSolidInk: '#0B5ED7' } };
});
import { WordTabs } from './ui';
import PlaceCard from './PlaceCard';
import FloatingTabBar from './FloatingTabBar';
import { TabBarDuckProvider } from './tabBarDuck';

beforeEach(() => { caps.clear(); });
afterEach(() => { vi.useRealTimers(); });

describe('the three boxes that cannot grow', () => {
  // Glyphs only: the names are VoiceOver's, and no word is drawn that a
  // reader's text size could push out of the 60pt island.
  it('draws no words in the tab bar for a text size to grow', () => {
    const names = ['Ideas', 'Explore', 'Trips', 'Collections', 'Profile'];
    const props = {
      state: { index: 0, routes: names.map((name) => ({ key: `${name}-k`, name })) },
      descriptors: Object.fromEntries(names.map((name) => [`${name}-k`, { options: { title: name } }])),
      navigation: { emit: () => ({ defaultPrevented: false }), navigate: () => {} },
    } as unknown as BottomTabBarProps;
    render(<TabBarDuckProvider><FloatingTabBar {...props} /></TabBarDuckProvider>);

    for (const name of names) expect(caps.has(name)).toBe(false);
  });

  it('caps the shut sash, and leaves the card’s own words to scale', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-09T23:00:00Z')); // 06:00 in Hanoi, two hours before opening
    const week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
      .map((d) => `${d}: 8:00 AM – 10:00 PM`);
    render(<PlaceCard onPress={() => {}} place={{
      slug: 'cong-caphe', city_id: 'hanoi', name_en: 'Cong Caphe', name_vi: 'Cộng Cà Phê', name_ja: 'コンカフェ',
      is_published: true, review_status: 'approved', place_photos: [], vibe_tags: [], categories: [],
      neighborhood_en: 'Hoan Kiem', opening_hours: week,
    } as unknown as Place} />);

    expect(screen.getByText('Opens 08:00')).toBeTruthy();
    expect(caps.get('Opens 08:00')).toBe(labelScaleCap);
    // The name and the neighbourhood sit in a card that wraps.
    expect(caps.get('Cong Caphe')).toBeUndefined();
    expect(caps.get('Hoan Kiem')).toBeUndefined();
  });

  it('caps the number in a tab’s count badge, and not the tab’s name', () => {
    render(
      <WordTabs
        tabs={[
          { key: 'a', label: 'Crew', count: 3 },
          { key: 'b', label: 'Requests', count: 7 },
        ]}
        active="a"
        onChange={() => {}}
      />,
    );
    // Both wear the pill, chosen or not (`WordTabs`), and both are capped.
    expect(caps.get('7')).toBe(labelScaleCap);
    expect(caps.get('3')).toBe(labelScaleCap);
    expect(caps.get('Requests')).toBeUndefined();
    expect(caps.get('Crew')).toBeUndefined();
    // In the badge's own ink: `accentInk` is measured on the fill, and on
    // Rose's, Blush's and Slate's pale badge it was 1.2 to 1.6.
    expect(textStyleOf(screen.getByText('7'))?.color).toBe('#0B5ED7');
  });
});

describe('the cap itself', () => {
  // Where the Large sizes end and the accessibility sizes begin — the
  // biggest setting on the ordinary slider still reaches every caption
  // whole. A cap under it would shrink what a reader picked from the
  // slider; one over it would let AX2 clip the sash.
  it('is the last ordinary size', () => {
    expect(labelScaleCap).toBe(1.3);
  });
});
