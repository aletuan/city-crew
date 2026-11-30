// @vitest-environment jsdom
//
// Profile has two personas and one loading gate, so what is pinned here is
// which persona a reader gets and what every door on it leads to. Guests:
// the sign-in promise, every locked row leading to SignIn, the quiet exit
// to Explore, the settings and legal cards they share with members.
// Members: the identity block (name falling back to the email's local
// part, handle, bio, hometown, member-since in each language, interests
// cleaned and chipped), the friends card's count and request dot, the
// level ring fed by *distinct* saved places, the settings sheets opening
// and closing, the temporary welcome switch writing storage, sign out with
// its spinner, and Delete account going to its own screen.
//
// Every door is found by role and name rather than by its words, so what
// a screen reader is told — that it is a button, and which — is pinned
// along with where it leads.
//
// The pure halves (`splitFriendships`, `cleanTaste`, `levelFromSaves`,
// `schemeLabel`) run for real; hooks and sheets are stood in for.

import type { Pref } from '../lib/look';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BaseNavigationContainer, createNavigationContainerRef, createNavigatorFactory, useNavigationBuilder } from '@react-navigation/core';
import { CommonActions, StackRouter, TabRouter } from '@react-navigation/routers';
import { act, cleanup, fireEvent, render, screen, textStyleOf, viewStyleOf, waitFor, within } from '../uitest/render';
import { colors, onPhoto } from '../theme';
import { CATEGORIES } from '../lib/categories';
import { useScrollToTop } from '@react-navigation/native';
import { navRef, type Nav } from '../nav';
import { SessionNavSync } from '../lib/sessionNavSync';
import MeScreen from './MeScreen';
import DeleteAccountScreen from './DeleteAccountScreen';

type NavigationAuth = {
  session: { user: { id: string } } | null;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};
const NavigationSession = React.createContext<NavigationAuth | undefined>(undefined);
vi.mock('../lib/takeout', () => ({ useTakeout: () => ({ busy: false, error: null, run: vi.fn() }) }));
// The person's presentation is outside these navigation tests. Keep its
// Account entry, while MeScreen chooses between this page and the guest hub.
vi.mock('./PersonScreen', () => ({
  default: ({ navigation }: { navigation: Nav }) =>
    <button onClick={() => navigation.navigate('Account')}>Open account</button>,
}));

const guide = vi.hoisted(() => ({ enabled: false, setEnabled: vi.fn(), replay: vi.fn(), notice: null as 'ready' | 'off' | null, noticeTop: null as number | null }));
vi.mock('../components/SignupTour', () => ({ useSignupTour: () => guide }));

type Lang = 'en' | 'vi' | 'ja';

// `Alert` from react-native-web is a silent no-op, so a failed sign-out is
// caught at the import the screen actually uses.
const alert = vi.hoisted(() => vi.fn<(title: string, body?: string) => void>());
// And a window with a height: jsdom's has none, and the sheet behind
// "Lv" takes a share of it (`HeroFace`'s `ROOM`).
vi.mock('react-native', async (orig) => {
  const real = await orig<typeof import('react-native')>();
  return {
    ...real,
    Alert: { alert },
    useWindowDimensions: () => ({ ...real.useWindowDimensions(), height: 852 }),
  };
});
// The root ref only; the route types stay real.
const goTo = vi.hoisted(() => vi.fn());
vi.mock('../nav', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  goTo,
  navRef: (await import('@react-navigation/core')).createNavigationContainerRef(),
}));

const state = vi.hoisted(() => ({
  guide: false,
  editor: false,
  lang: 'en' as 'en' | 'vi' | 'ja' | 'zh' | 'zh-Hant',
  scheme: 'dark' as 'dark' | 'light',
  pref: 'dark' as Pref,
  ready: true,
  session: { user: { id: 'me' } } as { user: { id: string } } | null,
  email: 'minh.le@example.com' as string | null,
  profile: {} as { full_name?: string; handle?: string; bio?: string; location?: string },
  memberSince: null as Date | null,
  ships: [] as { requester: string; addressee: string; status: string; created_at: string }[],
  categories: [] as string[],
  mine: [] as { members: { slug: string }[] }[],
  trips: [] as { id: string }[],
  // Loaded and fine unless a test says otherwise — the case every older
  // test assumes.
  // The check-ins and the friendships are the other two counts since 16
  // Nov 2026; a test that names neither has them loaded.
  counts: { mineLoaded: true, mineError: null, tripsLoaded: true, tripsError: null } as {
    mineLoaded: boolean; mineError: string | null; tripsLoaded: boolean; tripsError: string | null;
    visitsLoaded?: boolean; visitsError?: string | null; shipsLoaded?: boolean; shipsError?: string | null;
  },
  city: { short_en: 'Hanoi', short_vi: 'Hà Nội', short_ja: 'ハノイ' } as
    { short_en: string; short_vi: string; short_ja: string } | null,
  mode: 'manual' as 'auto' | 'manual',
  checkins: [] as { id: string; place_slug: string; city_id: string | null; at: string }[],
  /** Where a theme's restart left the reader, on the launch that is one. */
  resume: null as { tab: string; sheet?: 'theme'; y?: number; at: number } | null,
}));

const spies = vi.hoisted(() => ({
  signOut: vi.fn(async () => {}),
  reload: vi.fn(),
  prefsFor: vi.fn(),
  /** What the theme sheet is told about where the page is, when it asks. */
  returnTo: vi.fn(),
  /** The tab bar's scroll listener, when the screen has one. */
  duck: undefined as undefined | ((e: unknown) => void),
}));

// `t` answers in the language on state, so the member-since label and the
// language row can be read in each; everything else is asserted in English.
vi.mock('../lib/i18n', () => ({
  useI18n: () => ({
    lang: state.lang,
    setLang: () => {},
    t: (en: string, vi: string, ja?: string) =>
      (state.lang === 'vi' ? vi : state.lang === 'ja' ? (ja ?? en) : en),
  }),
}));
// The reader's standing, as the grant store would answer it.
vi.mock('../lib/useGuideGrant', () => ({
  useIsEditor: () => state.editor,
  useIsGuideAnywhere: () => state.guide,
}));
vi.mock('../lib/auth', () => {
  const m = {
    useAuth: () => {
      const context = React.useContext(NavigationSession);
      const session = context ? context.session : state.session;
      return {
        ready: state.ready,
        session,
        userId: session?.user.id ?? null,
        email: state.email,
        profile: state.profile,
        memberSince: state.memberSince,
        signOut: context?.signOut ?? spies.signOut,
        deleteAccount: context?.deleteAccount,
      };
    },
  };
  const all = () => (m as { useAuth: () => object }).useAuth();
  return { ...m, useSession: all, useProfile: all, useAuthActions: all, useAuthEvent: () => {} };
});
vi.mock('../lib/data', () => ({
  // Own collections carry their members, which is the only path the
  // screen relies on (it passes an empty catalog on purpose).
  membersOf: (c: { members: { slug: string }[] }) => c.members,
  useMyPreferences: (uid: string | null) => {
    spies.prefsFor(uid);
    return { data: { categories: state.categories }, reload: spies.reload };
  },
}));
vi.mock('../lib/checkins', () => ({
  useMyCheckins: () => ({ data: state.checkins, loaded: state.counts.visitsLoaded ?? true, error: state.counts.visitsError ?? null, reload: reloads.visits }),
}));
vi.mock('../lib/crew', () => ({
  useCrew: () => ({ ships: { data: state.ships, loaded: state.counts.shipsLoaded ?? true, error: state.counts.shipsError ?? null, reload: reloads.ships } }),
}));
const reloads = vi.hoisted(() => ({ mine: vi.fn(), trips: vi.fn(), visits: vi.fn(), ships: vi.fn() }));
vi.mock('../lib/save', () => {
  const useSave = () => ({ mine: { data: state.mine, loaded: state.counts.mineLoaded, error: state.counts.mineError, reload: reloads.mine } });
  return { useSave, useMyLists: () => (useSave() as { mine?: unknown }).mine, useSaveActions: () => useSave() };
});
vi.mock('../lib/mytrips', () => ({ useMyTrips: () => ({ data: state.trips, loaded: state.counts.tripsLoaded, error: state.counts.tripsError, reload: reloads.trips }) }));
vi.mock('../lib/city', () => {
  const m = { useCity: () => ({ city: state.city, mode: state.mode }) };
  const all = () => (m as { useCity: () => object }).useCity();
  return { ...m, useCurrentCity: all, useCityList: all };
});
vi.mock('../lib/theme', () => ({
  useScheme: () => ({ scheme: state.scheme, pref: state.pref, setPref: () => {}, ready: true, claimResume: () => state.resume }),
}));
vi.mock('../components/tabBarDuck', () => ({ useDuckOnScroll: () => spies.duck }));

// Sheets have their own suites. What Profile owes each is opening it and
// closing it, so every stand-in says which it is and offers a close.
type SheetProps = { visible: boolean; onClose: () => void };
vi.mock('../components/CitySwitcher', () => ({
  CitySwitcherModal: ({ visible, onClose }: SheetProps) =>
    (visible ? <button type="button" onClick={onClose}>close-city</button> : null),
}));
vi.mock('../components/LanguageSwitcher', () => ({
  LanguageSwitcherModal: ({ visible, onClose }: SheetProps) =>
    (visible ? <button type="button" onClick={onClose}>close-language</button> : null),
}));
// `schemeLabel` stays real: the words on the Appearance row are its.
vi.mock('../components/ThemeSwitcher', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  ThemeSwitcherModal: ({ visible, onClose, returnTo }: SheetProps & { returnTo?: () => unknown }) =>
    (visible ? (
      <>
        <button type="button" onClick={onClose}>close-theme</button>
        <button type="button" onClick={() => spies.returnTo(returnTo?.())}>return-to</button>
      </>
    ) : null),
}));
vi.mock('../components/LegalSheet', () => ({
  default: ({ id, onClose }: { id: string | null; onClose: () => void }) =>
    (id ? <button type="button" onClick={onClose}>{`close-legal-${id}`}</button> : null),
}));
vi.mock('../components/AboutSheet', () => ({
  default: ({ visible, onClose }: SheetProps) =>
    (visible ? <button type="button" onClick={onClose}>close-about</button> : null),
}));
vi.mock('../components/AvatarPicker', () => ({
  default: ({ showCamera }: { showCamera?: boolean }) => <div data-testid="avatar" data-camera={String(showCamera)} />,
}));
// The ring's drawing is its own business; the numbers it is handed are
// this screen's.
vi.mock('../components/EngagementRing', () => ({
  RING_OUT: 7.5,
  RING_OUT_ON_PHOTO: 5,
  default: ({ size, level, progress, fresh, onPhoto, onExplain, children }: { size: number; level: number; progress: number; fresh?: boolean; onPhoto?: boolean; onExplain: () => void; children: React.ReactNode }) => (
    <div data-testid="ring" data-size={size} data-photo={String(!!onPhoto)} data-level={level} data-progress={progress} data-fresh={String(!!fresh)}>
      {children}
      {/* The pill, which the real ring makes a press. */}
      <button type="button" data-testid="ring-explain" onClick={onExplain} />
    </div>
  ),
}));

// The one copy of the reader's badges (`lib/rewards`): what this screen
// does with it is open its sheet, and say when it opened and closed.
const rewards = vi.hoisted(() => ({
  facts: null as Record<string, number> | null,
  unseen: [] as string[],
  wanted: false,
  opened: vi.fn(),
  closed: vi.fn(),
}));
vi.mock('../lib/rewards', async () => {
  const { NO_FACTS, earnedBadges } = await import('../lib/badges');
  return {
    useRewards: () => {
      const facts = { ...NO_FACTS, ...rewards.facts };
      return { facts, earned: earnedBadges(facts), unseen: rewards.unseen, wanted: rewards.wanted, opened: rewards.opened, closed: rewards.closed };
    },
  };
});

import ProfileScreen from './ProfileScreen';
import { Counts } from './profile/Counts';
import { OwnFace } from './person/OwnFace';
import { s } from './profile/styles';
import { StyleSheet } from 'react-native';

// `pushed`: the account's page over your own, as it is since 19 Nov
// 2026; not pushed, the tab's first page, which only the guest's hub is.
const nav = (pushed = false) => {
  const parent = { navigate: vi.fn() };
  const n = {
    navigate: vi.fn(), goBack: vi.fn(), getParent: vi.fn(() => parent), canGoBack: vi.fn(() => pushed), popToTop: vi.fn(),
    // The last tab's stack, where Account and its rooms are.
    getState: vi.fn(() => ({ index: pushed ? 1 : 0, routeNames: ['ProfileHome', 'Account', 'Crew', 'Visited', 'Activity', 'Person'] })),
  };
  return { n: n as unknown as Nav, raw: n, parent };
};

const draw = (pushed = false) => {
  const r = nav(pushed);
  render(<ProfileScreen navigation={r.n} />);
  return r;
};

/** A section's heading: the words where they are not a control's. */
const heading = (text: string) => screen.getAllByText(text).find((e) => !e.closest('[role="button"]'))!;

// A button whose accessible name *starts* with these words: rows carry a
// sentence or a value after their title, and that is part of the name.
const button = (start: string) =>
  screen.getByRole('button', { name: new RegExp(`^${start}`) });
const press = (start: string) => fireEvent.click(button(start));

beforeEach(async () => {
  rewards.facts = null; rewards.unseen = []; rewards.wanted = false;
  guide.enabled = false; guide.setEnabled.mockClear(); guide.replay.mockClear(); guide.notice = null; guide.noticeTop = null;
  vi.clearAllMocks();
  state.resume = null;
  state.guide = false;
  state.checkins = [];
  state.editor = false;
  state.trips = [];
  state.counts = { mineLoaded: true, mineError: null, tripsLoaded: true, tripsError: null };
  spies.signOut.mockImplementation(async () => {});
  Object.assign(state, {
    lang: 'en' as Lang,
    scheme: 'dark',
    pref: 'dark',
    ready: true,
    session: { user: { id: 'me' } },
    email: 'minh.le@example.com',
    profile: {},
    memberSince: null,
    ships: [],
    categories: [],
    mine: [],
    city: { short_en: 'Hanoi', short_vi: 'Hà Nội', short_ja: 'ハノイ' },
    mode: 'manual',
  });
});

describe('the gate', () => {
  // The tab is Account (owner, 17 Nov 2026): email, theme, language and
  // delete live here. "Profile" / "Trang cá nhân" is the page other
  // people open.
  it('is headed "Tài khoản" in Vietnamese, not the name of the page others see', () => {
    state.ready = false;
    state.lang = 'vi';
    draw();
    expect(screen.getByText('Tài khoản')).toBeTruthy();
    expect(screen.queryByText('Cá nhân')).toBeNull();
    expect(screen.queryByText('Trang cá nhân')).toBeNull();
  });

  it('shows only a spinner while auth is still being read, and neither persona', () => {
    state.ready = false;
    draw();
    expect(screen.getByText('Account')).toBeTruthy();
    expect(document.querySelector('[role="progressbar"]')).toBeTruthy();
    expect(screen.queryByText('Keep the places you love')).toBeNull();
    expect(screen.queryByText('Sign out')).toBeNull();
  });

  // The account's page over your own (19 Nov 2026): a way back, the
  // compact title every pushed page has, and on signing out, the tab's
  // first page — the guest's hub — since there is no account left.
  it('is a page over your own: a way back, and out to the tab’s first page on signing out', () => {
    const r = draw(true);
    fireEvent.click(screen.getByTestId('account-back'));
    expect(r.raw.goBack).toHaveBeenCalledTimes(1);
    expect(r.raw.popToTop).not.toHaveBeenCalled();
    cleanup();
    state.session = null;
    const out = draw(true);
    expect(out.raw.popToTop).toHaveBeenCalledTimes(1);
  });

  it('has no way back as the tab’s first page, and stays there signed out', () => {
    state.session = null;
    const r = draw();
    expect(screen.queryByTestId('account-back')).toBeNull();
    expect(r.raw.popToTop).not.toHaveBeenCalled();
  });

  it('keeps the newly mounted guest hub at root while the old Account stack is still settling', () => {
    state.session = null;
    const r = nav(true);
    const route = { key: 'ProfileHome-1', name: 'ProfileHome' as const };
    const page = render(<MeScreen navigation={r.n} route={route} />);
    expect(screen.getByTestId('profile-sign-in')).toBeTruthy();
    expect(screen.queryByTestId('account-back')).toBeNull();
    expect(r.raw.popToTop).not.toHaveBeenCalled();
    r.raw.getState.mockReturnValue({ index: 0, routeNames: ['ProfileHome', 'Account'] });
    page.rerender(<MeScreen navigation={r.n} route={route} />);
    expect(screen.queryByTestId('account-back')).toBeNull();
    expect(r.raw.popToTop).not.toHaveBeenCalled();
  });

  it('gives a reader with no session the guest hub, not the account', () => {
    state.session = null;
    draw();
    expect(screen.getByText('Keep the places you love')).toBeTruthy();
    expect(screen.getByText('Sign in to save places, build collections, and plan your trips')).toBeTruthy();
    expect(screen.queryByText('Sign out')).toBeNull();
    expect(screen.queryByText('Delete account')).toBeNull();
    expect(screen.queryByText('About me')).toBeNull();
  });

  it('gives a signed-in reader the account, not the guest hub', () => {
    draw();
    expect(screen.getByText('About me')).toBeTruthy();
    expect(screen.getByText('Sign out')).toBeTruthy();
    expect(screen.queryByText('Keep the places you love')).toBeNull();
    expect(screen.queryByText('Create a new account')).toBeNull();
  });
});

describe('guest hub', () => {
  beforeEach(() => { state.session = null; });

  it('sends the primary button to SignIn', () => {
    const { raw } = draw();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(raw.navigate).toHaveBeenCalledWith('SignIn');
    expect(raw.navigate).not.toHaveBeenCalledWith('SignUp');
  });

  // The way in for somebody new, one tap and no detour through Sign in.
  // It took the place of "Keep exploring", which the tab bar already is.
  it('opens Sign up straight from the line under the button, and offers no way back to Explore', () => {
    const { raw, parent } = draw();
    press('Create a new account');
    expect(raw.navigate).toHaveBeenCalledWith('SignUp');
    expect(raw.navigate).not.toHaveBeenCalledWith('SignIn');
    expect(screen.queryByText('Keep exploring')).toBeNull();
    expect(parent.navigate).not.toHaveBeenCalled();
  });

  it.each(['Saved places', 'Collections', 'Trips', 'Connect with friends'])(
    'the locked "%s" row leads to signing in',
    (title) => {
      const { raw } = draw();
      press(title);
      expect(raw.navigate).toHaveBeenCalledWith('SignIn');
    },
  );

  it('explains each locked feature in a sentence', () => {
    draw();
    expect(screen.getByText('Sign in to save your favorite places.')).toBeTruthy();
    expect(screen.getByText('Create and organize your collections.')).toBeTruthy();
    expect(screen.getByText('Plan trips and invite your friends.')).toBeTruthy();
    expect(screen.getByText('Find friends and share unforgettable trips.')).toBeTruthy();
  });

  // The same headings as the member view over the same cards, and one
  // for what an account opens, in the order the screen reads.
  it('heads its cards the way the member view does', () => {
    draw();
    const heads = ['With an account', 'Preferences', 'App'].map((h) => screen.getByText(h));
    for (let i = 1; i < heads.length; i++) {
      expect(heads[i - 1].compareDocumentPosition(heads[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByText('Current city')).toBeTruthy();
    expect(screen.getByText('Terms of Service')).toBeTruthy();
    expect(screen.queryByText('Legal')).toBeNull();
  });

  it('heads them in Vietnamese too', () => {
    state.lang = 'vi';
    draw();
    for (const h of ['Khi có tài khoản', 'Tuỳ chọn', 'Ứng dụng']) expect(screen.getByText(h)).toBeTruthy();
  });

  // Friends is one more thing an account opens: a fourth locked row with
  // the other three, not a card stranded after the documents.
  it('keeps friends with the other things an account opens', () => {
    draw();
    const rows = ['Saved places', 'Collections', 'Trips', 'Connect with friends'].map((name) => button(name));
    expect(new Set(rows.map((r) => r.parentElement)).size).toBe(1);
    expect(rows[3].compareDocumentPosition(screen.getByText('Preferences')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // News needs an account to have happened to; a guest has no lists to
  // be liked and no trips to come up.
  it('offers no activity feed to a guest', () => {
    draw();
    expect(screen.queryByText('Activity')).toBeNull();
  });

  it('never says "guest"', () => {
    draw();
    expect(document.body.textContent?.toLowerCase()).not.toContain('guest');
  });

  it("closes on the tagline and its author, under the app's own mark", () => {
    draw();
    expect(screen.getByText(/We do not remember days/)).toBeTruthy();
    expect(screen.getByText('— Cesare Pavese')).toBeTruthy();
    // A glyph, not an emoji: the platform used to choose the shape and
    // nothing gave it the theme's colour.
    expect(document.querySelector('[data-icon="paw"]')).toBeTruthy();
    expect(document.body.textContent).not.toContain('\u2728');
  });
});

// The picture, name and role left this page for an afternoon on 19 Nov
// 2026 (P3) and came back the same day: the owner wanted them copied to
// your own page, not moved. These are the tests they had before.
describe('account identity', () => {
  // The bio left the hero on 16 Nov 2026: that line is cut at two, and a
  // bio is a paragraph. It is the first row of About me, whole.
  it('shows the name and the handle in the hero, and the bio whole in About me', () => {
    const long = 'Coffee first. '.repeat(11).trim();
    state.profile = { full_name: 'Le Minh', handle: 'leminh', bio: long };
    draw();
    expect(screen.getByText('Le Minh')).toBeTruthy();
    const handle = screen.getByText('@leminh');
    // The handle stands alone: no dot, and nothing of the bio beside it.
    expect(handle.textContent).toBe('@leminh');
    expect(handle.parentElement!.textContent).not.toContain('Coffee');
    expect(screen.queryByText(/·/)).toBeNull();
    // Said once on the page, in the card, before the facts — and not cut.
    expect(screen.getAllByText(long)).toHaveLength(1);
    const bio = screen.getByTestId('profile-bio');
    expect(bio.textContent).toBe(long);
    const card = bio.closest('[data-testid="bio-row"]')!;
    // On the card's glyph column like the facts under it: one mark, the
    // feather (owner, 17 Nov 2026; a pair of quotation marks the day
    // before, and a speech bubble for that morning): a few lines the
    // person wrote. The bubble is left to mean a message.
    expect(card.querySelectorAll('[data-testid="row-glyph"]')).toHaveLength(1);
    expect(card.querySelector('[data-testid="row-glyph"] [data-icon="reader-outline"]')).toBeTruthy();
    expect(card.querySelector('[data-icon="quote"], [data-icon="speech"], [data-icon^="chatbubble"]')).toBeNull();
    const email = screen.getByTestId('profile-email');
    expect(card.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId('bio-add')).toBeNull();
  });

  it('offers "Write a few words about you" where the bio would be, and opens the editor on that field', () => {
    state.profile = { full_name: 'Le Minh', handle: 'leminh' };
    const { raw } = draw();
    expect(screen.queryByTestId('bio-row')).toBeNull();
    const add = screen.getByTestId('bio-add');
    // The mark the filled row wears, so filling it in does not change it.
    expect(add.querySelector('[data-testid="row-glyph"] [data-icon="reader-outline"]')).toBeTruthy();
    const email = screen.getByTestId('profile-email');
    expect(add.compareDocumentPosition(email) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByText('Write a few words about you'));
    expect(raw.navigate).toHaveBeenCalledWith('EditProfile', { focus: 'bio' });
  });

  // The page's second heading (owner, 14 Nov 2026): under "Profile" at
  // 30, the name at 20, in the system face's bold.
  it('sets the name at 20, a step under the tab\'s title', () => {
    state.profile = { full_name: 'Le Minh', handle: 'leminh' };
    draw();
    expect(textStyleOf(screen.getByText('Le Minh'))).toMatchObject({ fontSize: 20, lineHeight: 25 });
    // And no heading on the page stands over that name, or over the
    // page's own title, both 20 (owner, 1 Dec 2026): they were 22.
    for (const head of ['About me', 'Interests', 'Check-ins', 'Friends', 'Preferences', 'App']) {
      expect(textStyleOf(screen.getByText(head))?.fontSize, head).toBe(18);
    }
  });

  it('falls back to the local part of the email when there is no name, and draws no empty handle', () => {
    draw();
    expect(screen.getByText('minh.le')).toBeTruthy();
    expect(screen.queryByText(/^@/)).toBeNull();
  });

  it('lists the email in About me', () => {
    draw();
    expect(screen.getByText('Email')).toBeTruthy();
    expect(screen.getByText('minh.le@example.com')).toBeTruthy();
  });

  it('shows City and Member since only when they are known', () => {
    draw();
    expect(screen.queryByText('City')).toBeNull();
    expect(screen.queryByText('Member since')).toBeNull();
  });

  it('shows City and an English month for Member since', () => {
    state.profile = { location: 'Da Nang' };
    state.memberSince = new Date(2025, 2, 14);
    draw();
    expect(screen.getByText('City')).toBeTruthy();
    expect(screen.getByText('Da Nang')).toBeTruthy();
    expect(screen.getByText('March 2025')).toBeTruthy();
  });

  // Every row leads with the same bare glyph, as the place's address and
  // phone do on PlaceDetail — no coral well anywhere on the screen. The
  // chevron already says which rows go somewhere.
  it('leads every row with a bare glyph and wears no well anywhere', () => {
    state.profile = { location: 'Da Nang' };
    state.memberSince = new Date(2025, 2, 14);
    draw();
    expect(document.querySelector('[data-testid="round-icon"]')).toBeNull();
    // Three facts, the crew card, and the settings rows — each with one glyph.
    const about = screen.getByText('City').closest('[data-testid="about-row"]');
    expect(about?.querySelectorAll('[data-testid="row-glyph"]')).toHaveLength(1);
    const friends = screen.getByText('Connect with friends').closest('[data-testid="feature-row"]');
    expect(friends?.querySelectorAll('[data-testid="row-glyph"]')).toHaveLength(1);
    expect(screen.getAllByTestId('row-glyph').length).toBeGreaterThanOrEqual(4);
  });

  // Level with the first line, as the detail screen sets its glyphs
  // against a label — the owner caught the glyph floating to the middle
  // of label-plus-value the day the wells came off. Asserted the way the
  // detail screen's test does: the slot's middle is the first line's.
  it('sets the glyph level with the row’s first line, on facts and on the crew card', () => {
    state.profile = { location: 'Da Nang' };
    state.memberSince = new Date(2025, 2, 14);
    draw();
    const slotOf = (text: string, row: string) =>
      getComputedStyle(screen.getByText(text).closest(`[data-testid="${row}"]`)!.querySelector('[data-testid="row-glyph"]')!);
    const about = slotOf('City', 'about-row');
    expect(parseFloat(about.height)).toBeGreaterThan(19);
    expect(parseFloat(about.marginTop) + parseFloat(about.height) / 2).toBeCloseTo(15 / 2, 5);
    const friends = slotOf('Connect with friends', 'feature-row');
    expect(parseFloat(friends.marginTop) + parseFloat(friends.height) / 2).toBeCloseTo(19 / 2, 5);
  });

  it.each([
    ['vi' as const, 'Thành viên từ', 'Tháng 3, 2025'],
    ['ja' as const, '登録日', '2025年3月'],
    // The label has no Chinese yet and reads in English; the date is
    // written the Chinese way already.
    ['zh' as const, 'Member since', '2025年3月'],
    ['zh-Hant' as const, 'Member since', '2025年3月'],
  ])('writes Member since the %s way', (lang, label, value) => {
    state.lang = lang;
    state.memberSince = new Date(2025, 2, 14);
    draw();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText(value)).toBeTruthy();
  });

  it('opens Edit profile, with the avatar drawn without its camera badge', () => {
    const { raw } = draw();
    expect(screen.getByTestId('avatar').getAttribute('data-camera')).toBe('false');
    press('Edit profile');
    expect(raw.navigate).toHaveBeenCalledWith('EditProfile');
  });
});

describe('interests', () => {
  it('asks for the reader own preferences and reloads them on focus', () => {
    draw();
    expect(spies.prefsFor).toHaveBeenCalledWith('me');
    expect(spies.reload).toHaveBeenCalledTimes(1);
  });

  it('draws known categories as chips, dropping unknown words and duplicates', () => {
    state.categories = ['cafes', 'Nitendo', 'eats', 'cafes'];
    draw();
    expect(screen.getByText('Cafés')).toBeTruthy();
    expect(screen.getByText('Eats')).toBeTruthy();
    expect(screen.getAllByText('Cafés')).toHaveLength(1);
    expect(screen.queryByText('Nitendo')).toBeNull();
    expect(screen.queryByText('Edit profile to add your interests.')).toBeNull();
  });

  // Its glyph over its name, as a fact (owner, 18 Nov 2026): the glyph
  // at the About rows' size and in their ink, the name 8pt under it. No
  // pill, and not a control.
  it('draws each interest as its glyph over its name, centred, as a fact', () => {
    state.categories = ['cafes', 'views'];
    draw();
    const item = screen.getByTestId('interest-cafes');
    expect(item.getAttribute('role')).toBeNull();
    expect(getComputedStyle(item).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    const envelope = document.querySelector('[data-icon="mail-outline"]')!;
    const glyph = item.querySelector('[data-icon]')!;
    expect(Number(glyph.getAttribute('data-size'))).toBe(Number(envelope.getAttribute('data-size')));
    expect(glyph.getAttribute('data-icon')).toBe(CATEGORIES.cafes.icon);
    // In the column's own ink, as the envelope is — neutral, as Search's
    // category glyphs are at rest.
    expect(glyph.getAttribute('data-color')).toBe(envelope.getAttribute('data-color'));
    expect(glyph.getAttribute('data-color')).not.toBe(CATEGORIES.cafes.color);
    // The glyph first and the name under it, both on the middle.
    expect([...item.children].map((c) => (c.hasAttribute('data-icon') ? 'glyph' : c.textContent))).toEqual(['glyph', 'Cafés']);
    const laid = getComputedStyle(item);
    expect([laid.flexDirection, laid.alignItems, laid.rowGap || laid.gap]).toEqual(['column', 'center', '8px']);
    expect(getComputedStyle(within(item).getByText('Cafés')).textAlign).toBe('center');
    expect(within(screen.getByTestId('interest-views')).getByText('Views')).toBeTruthy();
  });

  // Thirds (owner, 18 Nov 2026, from his drawing): three to a row, so a
  // second row's interests stand under the first's. Flowing, they did
  // not; in two columns they did and read as a table.
  it('lays the interests out three to a row, a third of the card each, with no rule between them', () => {
    state.categories = ['cafes', 'eats', 'views', 'heritage', 'nature'];
    draw();
    const items = ['cafes', 'eats', 'views', 'heritage', 'nature'].map((k) => screen.getByTestId(`interest-${k}`));
    const row = items[0].parentElement!;
    expect([...row.children]).toEqual(items);
    expect([getComputedStyle(row).flexDirection, getComputedStyle(row).flexWrap, getComputedStyle(row).rowGap]).toEqual(['row', 'wrap', '16px']);
    // No inset: a centred third keeps no column of the card above.
    expect(parseFloat(getComputedStyle(row).paddingLeft) || 0).toBe(0);
    for (const item of items) {
      expect(parseFloat(getComputedStyle(item).width)).toBeCloseTo(100 / 3, 3);
      expect(getComputedStyle(item).width.endsWith('%')).toBe(true);
      // Nothing in it but its glyph and its name.
      expect(item.children).toHaveLength(2);
    }
    expect(screen.queryByTestId('interest-rule')).toBeNull();
    // A name keeps to one line and gives way before its third does.
    const name = within(items[4]).getByText('Nature');
    expect(getComputedStyle(name).flexShrink).toBe('1');
    expect(getComputedStyle(name).whiteSpace).toBe('nowrap');
  });

  // The picker's order, not the order pressed: the same choice read in
  // two orders on two screens.
  it('shows the interests in the picker’s order, whatever order they were chosen in', () => {
    state.categories = ['nature', 'eats', 'heritage', 'views'];
    draw();
    const row = screen.getByTestId('interest-eats').parentElement!;
    expect([...row.children].map((c) => c.getAttribute('data-testid')))
      .toEqual(['interest-eats', 'interest-views', 'interest-heritage', 'interest-nature']);
  });

  it('points at Edit profile when nothing usable is stored', () => {
    state.categories = ['Sleep'];
    draw();
    expect(screen.getByText('Edit profile to add your interests.')).toBeTruthy();
  });

  // A section of their own, headed — not a row of the facts card behind a
  // heart glyph, and with no Edit of its own: Edit profile, four lines up,
  // is the one way to the picker.
  it('stands under its own heading, with no second way to the editor', () => {
    state.categories = ['cafes'];
    draw();
    expect(screen.getByText('Interests')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Edit interests/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Edit profile' })).toHaveLength(1);
    expect(document.querySelector('[data-icon="heart-outline"]')).toBeNull();
  });
});

// The reader's standing, as a small disc after the name (owner, 17 Nov
// 2026; on the avatar's top-right corner before that). Editor outranks
// guide and is shown alone; a reader with neither wears none; a tap
// explains the grant in the desk's words.
describe('the role badge', () => {
  const badge = (name: RegExp | string) => screen.getByRole('button', { name });
  // The disc: the box the glyph stands in.
  const discOf = (name: string) => badge(name).querySelector('[data-icon]')!.parentElement!;

  it('is absent for a reader with no grant, and the name stands as it does with one', () => {
    state.profile = { full_name: 'Le Minh', handle: 'leminh' };
    draw();
    expect(screen.queryByRole('button', { name: /Local Guide|Super User/ })).toBeNull();
    expect(screen.queryByTestId('role-badge')).toBeNull();
    expect(screen.queryByTestId('role-mark')).toBeNull();
    // The row is there before the answer is, so a disc arriving a round
    // trip late is added after the name and moves nothing.
    expect(screen.getByTestId('role-row').contains(screen.getByText('Le Minh'))).toBe(true);
  });

  it('stands after the name, on its first line, and not on the picture', () => {
    state.guide = true;
    state.profile = { full_name: 'Le Minh', handle: 'leminh' };
    draw();
    const disc = badge('Local Guide');
    expect(screen.getByTestId('avatar-box').contains(disc)).toBe(false);
    // One row: the name, then the mark, 6 apart, from the top so a
    // second line of name falls under the first.
    const row = screen.getByTestId('role-row');
    const name = screen.getByText('Le Minh');
    expect(row.contains(name)).toBe(true);
    expect(row.contains(disc)).toBe(true);
    expect(name.compareDocumentPosition(disc) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const lay = viewStyleOf(row);
    expect([lay.flexDirection, lay.alignItems, lay.gap]).toEqual(['row', 'flex-start', 6]);
    // The handle is under the row, not in it.
    expect(row.contains(screen.getByText('@leminh'))).toBe(false);
    // A long name gives way; the mark does not.
    expect(viewStyleOf(row.firstElementChild!).flexShrink).toBe(1);
    expect(viewStyleOf(screen.getByTestId('role-mark')).flexShrink).toBeUndefined();
    // In the middle of the name's first line: the line is 25 here.
    const mark = viewStyleOf(screen.getByTestId('role-mark'));
    expect([mark.height, mark.justifyContent, mark.position]).toEqual([25, 'center', undefined]);
    expect(textStyleOf(name)?.lineHeight).toBe(25);
    // 20, not the 24 it was on the picture, and its glyph in proportion.
    const box = viewStyleOf(discOf('Local Guide'));
    expect([box.width, box.height, box.borderRadius]).toEqual([20, 20, 10]);
    expect(disc.querySelector('[data-icon="star"]')!.getAttribute('data-size')).toBe('11');
    // And the thumb is still owed 44 of it: the press's own slop, read
    // off the component that set it.
    type Fiber = { memoizedProps?: { hitSlop?: unknown }; return?: Fiber };
    let f: Fiber | undefined = (disc as unknown as Record<string, Fiber>)[Object.keys(disc).find((k) => k.startsWith('__reactFiber'))!];
    while (f && typeof f.memoizedProps?.hitSlop !== 'number') f = f.return;
    expect(20 + 2 * (f!.memoizedProps!.hitSlop as number)).toBe(44);
    // A mark, not a message: its name is not written on the page.
    expect(screen.queryByText('Local Guide')).toBeNull();
  });

  it('names a local guide, and says what the grant lets them do', () => {
    state.guide = true;
    draw();
    fireEvent.click(badge('Local Guide'));
    // In the sheet the level opens too (16 Nov 2026), not a system alert:
    // the disc that was pressed, its name, then what it lets them do.
    expect(alert).not.toHaveBeenCalled();
    const head = screen.getByTestId('badge-sheet-head');
    expect(head.textContent).toBe('Local Guide');
    expect(head.querySelector('[data-icon="star"]')).toBeTruthy();
    expect(screen.getByTestId('badge-sheet-body').textContent)
      .toBe('You can edit, and add photos to, places in your collections and places you imported.');
    // A role's sheet draws no level: no bar, no steps.
    expect(screen.queryByTestId('level-bar')).toBeNull();
    expect(screen.queryByTestId('level-steps')).toBeNull();
  });

  it('names an editor as Super User, and only that, even when also a guide', () => {
    state.guide = true;
    state.editor = true;
    draw();
    expect(screen.queryByRole('button', { name: 'Local Guide' })).toBeNull();
    const disc = badge('Super User');
    expect(disc.querySelector('[data-icon="medal"]')).toBeTruthy();
    fireEvent.click(disc);
    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByTestId('badge-sheet-head').textContent).toBe('Super User');
    expect(screen.getByTestId('badge-sheet-head').querySelector('[data-icon="medal"]')).toBeTruthy();
    expect(screen.getByTestId('badge-sheet-body').textContent).toMatch(/every place in the app/);
    // Its sentence justified in the box, as a list's description is
    // (owner, 17 Nov 2026): ragged, it read as weighted to one side.
    expect(textStyleOf(screen.getByTestId('badge-sheet-body').firstElementChild as HTMLElement)?.textAlign).toBe('justify');
  });

  // Two roles, two colours: the disc's edge and glyph follow the role,
  // and an editor who is also a guide wears the editor's, not the guide's.
  // react-native-web writes colours as classes, which jsdom's computed
  // style does not resolve, so the class list is what is compared.
  it('wears a different colour for each role, the editor’s when both apply', () => {
    const dress = (name: string) => discOf(name).className;
    state.guide = true;
    draw();
    const guideDress = dress('Local Guide');
    cleanup();
    state.editor = true;
    draw();
    expect(dress('Super User')).not.toBe(guideDress);
    expect(guideDress).toMatch(/borderColor/);
  });

  // Words only on Edit profile: the pencil it wore was not wanted.
  it('keeps Edit profile to its words, with no glyph', () => {
    draw();
    const edit = screen.getByRole('button', { name: 'Edit profile' });
    expect(edit.querySelector('[data-icon]')).toBeNull();
  });
});

// On your own person page since 19 Nov 2026 (`Counts`, drawn by
// `MeScreen`); read here with the hooks this file already mocks.
describe('the four doors', () => {
  const draw = () => {
    const r = nav();
    render(<Counts navigation={r.n} />);
    return r;
  };
  const p = (slug: string) => ({ slug });
  const edge = (requester: string, addressee: string, status: string) =>
    ({ requester, addressee, status, created_at: '2026-01-01' });

  it('counts collections, places checked in at, friends and trips, in that order', () => {
    state.mine = [{ members: [p('a'), p('b')] }, { members: [p('a'), p('c')] }];
    state.trips = [{ id: 't1' }, { id: 't2' }, { id: 't3' }];
    // Two evenings at one place and one at another: two places.
    state.checkins = [
      { id: 'a', place_slug: 'cong', city_id: 'hanoi', at: '2026-10-08T03:00:00Z' },
      { id: 'b', place_slug: 'cong', city_id: 'hanoi', at: '2026-10-01T03:00:00Z' },
      { id: 'c', place_slug: 'pizza', city_id: 'saigon', at: '2026-09-20T03:00:00Z' },
    ];
    // Accepted, and this account's: not a request, not strangers' edges.
    state.ships = [
      edge('me', 'a', 'accepted'), edge('b', 'me', 'accepted'), edge('f', 'me', 'accepted'), edge('g', 'me', 'accepted'),
      edge('me', 'c', 'pending'), edge('x', 'y', 'accepted'),
    ];
    draw();
    const tiles = ['2 Collections', '2 Check-ins', '4 Friends', '3 Trips'].map((name) => screen.getByRole('button', { name }));
    expect(new Set(tiles.map((x) => x.parentElement!.parentElement)).size).toBe(1);
    for (let i = 1; i < tiles.length; i++) {
      expect(tiles[i - 1].compareDocumentPosition(tiles[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // Not drawn, though the level is still made of it (`the level ring`).
    expect(screen.queryByText('Saved places')).toBeNull();
    // No review count: there is no review feature.
    expect(screen.queryByText(/Reviews/)).toBeNull();
  });

  // UX-09: a bare `navigate(tab)` restored the tab where it was left, so
  // "48 Saved places" opened whichever collection had been open. Each
  // door now lands on its tab's list — popped back to, aimed at Yours for
  // the two collection counts, with a fresh `at` that scrolls it to the top.
  // 22 was the section headings' size, and four of them in a row were
  // the loudest thing on the page (owner, 16 Nov 2026).
  // The headings came down to 18 on 1 Dec 2026, so the numbers stand
  // level with them, a weight over, and no longer a size under.
  it('sets the numbers no larger than the headings and over their labels', () => {
    state.mine = [{ members: [p('a')] }];
    draw();
    const tile = screen.getByRole('button', { name: '1 Collections' });
    const [n, label] = [...tile.querySelectorAll('[dir]')].map((e) => Number(textStyleOf(e as HTMLElement)?.fontSize));
    expect(n).toBe(18);
    expect(n).toBeLessThanOrEqual(Number(StyleSheet.flatten(s.section)?.fontSize));
    expect(n).toBeGreaterThan(label);
  });

  it('opens the list each number lives in, at its top, whatever was open there', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1234);
    const { raw, parent } = draw();
    const toList = { screen: 'CollectionsHome', params: { tab: 'yours', at: 1234 }, pop: true };
    fireEvent.click(screen.getByRole('button', { name: '0 Collections' }));
    expect(parent.navigate).toHaveBeenLastCalledWith('Collections', toList);
    fireEvent.click(screen.getByRole('button', { name: '0 Trips' }));
    expect(parent.navigate).toHaveBeenLastCalledWith('Trips', { screen: 'TripsHome', params: { at: 1234 }, pop: true });
    expect(parent.navigate).toHaveBeenCalledTimes(2);
    // The two tabs, and nothing pushed over this page for them.
    expect(raw.navigate).not.toHaveBeenCalled();
  });

  // Check-ins and Friends are pages pushed over this one, the pages the
  // rows further down open: each lists exactly what its number counts.
  it('opens the check-ins and the crew from their numbers, each its own page', () => {
    const { raw, parent } = draw();
    fireEvent.click(screen.getByRole('button', { name: '0 Check-ins' }));
    expect(raw.navigate).toHaveBeenCalledExactlyOnceWith('Visited');
    fireEvent.click(screen.getByRole('button', { name: '0 Friends' }));
    expect(raw.navigate).toHaveBeenLastCalledWith('Crew');
    expect(raw.navigate).toHaveBeenCalledTimes(2);
    expect(parent.navigate).not.toHaveBeenCalled();
  });

  // Your page opened in another tab has the same counts (19 Nov 2026),
  // and those two rooms are only in the last tab: a press changes tab,
  // with the room over the tab's first page.
  it('opens the check-ins and the crew through the last tab from another tab', () => {
    const r = nav();
    r.raw.getState.mockReturnValue({ index: 0, routeNames: ['CollectionsHome', 'CollectionDetail', 'Person'] });
    render(<Counts navigation={r.n} />);
    fireEvent.click(screen.getByRole('button', { name: '0 Check-ins' }));
    expect(r.parent.navigate).toHaveBeenLastCalledWith('Profile', { screen: 'Visited', initial: false });
    fireEvent.click(screen.getByRole('button', { name: '0 Friends' }));
    expect(r.parent.navigate).toHaveBeenLastCalledWith('Profile', { screen: 'Crew', initial: false });
    expect(r.raw.navigate).not.toHaveBeenCalled();
  });

  it('says the four in Vietnamese', () => {
    state.lang = 'vi';
    draw();
    for (const name of ['0 Bộ sưu tập', '0 Check-in', '0 Bạn bè', '0 Chuyến đi']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByText('Địa điểm đã lưu')).toBeNull();
  });

  it('takes the same door through the root when there is no parent', () => {
    const r = nav();
    r.raw.getParent.mockReturnValue(undefined as never);
    render(<Counts navigation={r.n} />);
    fireEvent.click(screen.getByRole('button', { name: '0 Trips' }));
    expect(goTo).toHaveBeenCalledWith('Trips', expect.objectContaining({ screen: 'TripsHome', pop: true }));
  });

  // What `pop` buys, read off the router itself rather than assumed: in
  // React Navigation 7 a `navigate` to a screen already beneath the top
  // of a stack pushes a second copy of it, and only `pop` goes back to it.
  it('relies on `pop` to close the collection that was open', () => {
    const router = StackRouter({});
    const options = { routeNames: ['CollectionsHome', 'CollectionDetail'], routeParamList: {}, routeGetIdList: {} };
    const inDetail = router.getStateForAction(router.getInitialState(options), CommonActions.navigate('CollectionDetail', { slug: 'thao-dien' }), options)!;
    const go = (pop: boolean) => router.getStateForAction(
      inDetail as never,
      CommonActions.navigate({ name: 'CollectionsHome', params: { tab: 'yours', at: 1 }, pop }),
      options,
    ) as { routes: { name: string }[] };
    expect(go(true).routes.map((r) => r.name)).toEqual(['CollectionsHome']);
    expect(go(false).routes.map((r) => r.name)).toEqual(['CollectionsHome', 'CollectionDetail', 'CollectionsHome']);
  });

  // UX-14: these read `data.length` off fetches still in flight, and a
  // reader with 11 lists and 55 trips signed in to three zeros. Not known
  // yet is a dash; a zero is only ever an answer.
  it('shows a dash, not a zero, for a count that has not loaded', () => {
    state.counts = { mineLoaded: false, mineError: null, tripsLoaded: false, tripsError: null, visitsLoaded: false, shipsLoaded: false };
    state.checkins = [{ id: 'k', place_slug: 'cong', city_id: 'hanoi', at: '2026-10-08T03:00:00Z' }];
    draw();
    for (const name of ['Collections', 'Check-ins', 'Friends', 'Trips']) {
      const tile = screen.getByRole('button', { name: `${name}, loading` });
      expect(tile.textContent).toBe(`—${name}`);
    }
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.queryByTestId('stats-failed')).toBeNull();
  });

  it('shows each count as its own fetch lands', () => {
    state.trips = [{ id: 't1' }];
    state.counts = { mineLoaded: false, mineError: null, tripsLoaded: true, tripsError: null };
    draw();
    expect(screen.getByRole('button', { name: 'Collections, loading' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1 Trips' })).toBeTruthy();
  });

  it('says a failed load failed, and retries only what is missing', () => {
    state.counts = { mineLoaded: true, mineError: null, tripsLoaded: false, tripsError: 'offline' };
    draw();
    expect(screen.getByText("Couldn't load your counts.")).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloads.trips).toHaveBeenCalledOnce();
    expect(reloads.mine).not.toHaveBeenCalled();
    cleanup();
    reloads.trips.mockClear();
    state.counts = { mineLoaded: false, mineError: 'offline', tripsLoaded: true, tripsError: null };
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloads.mine).toHaveBeenCalledOnce();
    expect(reloads.trips).not.toHaveBeenCalled();
    expect(reloads.visits).not.toHaveBeenCalled();
    expect(reloads.ships).not.toHaveBeenCalled();
  });

  // The two counts that joined the row fail the same way.
  it.each(['visits', 'ships'] as const)('says so when the %s could not be loaded, and asks for them alone', (which) => {
    state.counts = { mineLoaded: true, mineError: null, tripsLoaded: true, tripsError: null, [`${which}Loaded`]: false, [`${which}Error`]: 'offline' };
    draw();
    expect(screen.getByTestId('stats-failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloads[which]).toHaveBeenCalledOnce();
    for (const other of ['mine', 'trips', 'visits', 'ships'] as const) {
      if (other !== which) expect(reloads[other]).not.toHaveBeenCalled();
    }
    cleanup();
    // A refresh failing over a count already shown says nothing.
    state.counts = { mineLoaded: true, mineError: null, tripsLoaded: true, tripsError: null, [`${which}Error`]: 'offline' };
    draw();
    expect(screen.queryByTestId('stats-failed')).toBeNull();
  });

  it('says nothing when a refresh fails over counts already shown', () => {
    state.counts = { mineLoaded: true, mineError: 'offline', tripsLoaded: true, tripsError: 'offline' };
    draw();
    expect(screen.queryByTestId('stats-failed')).toBeNull();
    expect(screen.getByRole('button', { name: '0 Trips' })).toBeTruthy();
  });

  // On the person page's photograph (28 Nov 2026) the row is drawn in
  // the photograph's ink, which does not turn with the scheme: figures,
  // labels, a dash still loading and the words of a failure alike. The
  // hairline under the row goes, the sheet's edge is there instead.
  it('draws in the photograph’s light ink when asked to, and in the page’s otherwise', () => {
    state.counts = { mineLoaded: true, mineError: null, tripsLoaded: false, tripsError: 'offline' };
    const r = nav();
    render(<Counts navigation={r.n} light />);
    const lists = screen.getByRole('button', { name: '0 Collections' });
    expect(textStyleOf(within(lists).getByText('0'))?.color).toBe(onPhoto.text);
    expect(textStyleOf(within(lists).getByText('Collections'))?.color).toBe(onPhoto.textSecondary);
    const dash = screen.getByRole('button', { name: 'Trips, loading' });
    expect(textStyleOf(within(dash).getByText('—'))?.color).toBe(onPhoto.textSecondary);
    expect(viewStyleOf(lists.parentElement!).borderBottomWidth).toBe(0);
    expect(viewStyleOf(lists.nextElementSibling!).backgroundColor).toBe(onPhoto.line);
    expect(textStyleOf(screen.getByText("Couldn't load your counts."))?.color).toBe(onPhoto.textSecondary);
    cleanup();
    draw();
    const plain = screen.getByRole('button', { name: '0 Collections' });
    expect(textStyleOf(within(plain).getByText('0'))?.color).toBe(colors.text);
    expect(textStyleOf(within(plain).getByText('Collections'))?.color).toBe(colors.textTertiary);
    expect(viewStyleOf(plain.nextElementSibling!).backgroundColor).toBe(colors.borderGlassSoft);
  });

});

// Said once, on your own page (19 Nov 2026): not here as well.
describe('the account page', () => {
  it('no longer carries the four counts', () => {
    draw(true);
    for (const name of ['Collections', 'Check-ins', 'Friends', 'Trips']) {
      expect(screen.queryByRole('button', { name: `0 ${name}` })).toBeNull();
    }
    expect(screen.getByText('About me')).toBeTruthy();
  });
});

describe('the level ring', () => {
  // On your own person page since 19 Nov 2026 (`person/OwnFace`), read
  // here with the hooks this file already mocks.
  const draw = () => {
    const r = nav();
    render(<OwnFace size={88} />);
    return r;
  };
  it('counts a place saved into two lists once', () => {
    const p = (slug: string) => ({ slug });
    state.mine = [
      { members: [p('a'), p('b'), p('c')] },
      { members: [p('a'), p('d'), p('e'), p('f')] },
    ];
    draw();
    // Six distinct places: level 2, one fifth of the way to 3.
    const ring = screen.getByTestId('ring');
    expect(ring.getAttribute('data-level')).toBe('2');
    expect(Number(ring.getAttribute('data-progress'))).toBeCloseTo(0.2);
  });

  // The person page's face went onto the cover's photograph and took a
  // smaller picture and a thinner ring for it (28 Nov 2026). The owner
  // asked that Account's be checked: it stands on the page, and is the
  // 88 in the page's ring it was.
  it('dresses the ring for a photograph on your own person page, and leaves Account’s as it was', () => {
    draw();
    const own = screen.getByTestId('ring');
    expect(own.getAttribute('data-photo')).toBe('true');
    // The ring spreads 5 from the picture there, not the page's 7.5.
    expect(viewStyleOf(screen.getByTestId('person-own-face')).margin).toBe(-5);
    cleanup();
    state.profile = { full_name: 'Le Minh', handle: 'leminh' };
    render(<ProfileScreen navigation={nav().n} />);
    const account = screen.getByTestId('ring');
    expect([account.getAttribute('data-size'), account.getAttribute('data-photo')]).toEqual(['88', 'false']);
  });

  // The pill says what the level is (owner, 16 Nov 2026), in the
  // reader's own numbers — the distinct places, not the lists' sizes
  // added up.
  //
  // In a sheet, drawn. Since 17 Nov 2026 as the owner's reference drew
  // it: the sheet is headed for what it is, and the level's card is a
  // mark, the level, how far through it, one sentence, and the bar.
  it('opens a sheet that draws the level when the pill is pressed, with the reader’s own count', () => {
    const p = (slug: string) => ({ slug });
    state.mine = [
      { members: [p('a'), p('b'), p('c')] },
      { members: [p('a'), p('d'), p('e'), p('f')] },
    ];
    draw();
    expect(screen.queryByTestId('badge-sheet-head')).toBeNull();
    fireEvent.click(screen.getByTestId('ring-explain'));
    expect(alert).not.toHaveBeenCalled();
    // No title drawn (22 Nov 2026): "Level 2" under the grabber says
    // what the sheet is. The name is kept for VoiceOver.
    const head = screen.getByTestId('badge-sheet-head');
    expect(head.textContent).toBe('');
    expect(head.getAttribute('aria-label')).toBe('Achievements');
    expect(head.getAttribute('role')).toBe('heading');
    // Six distinct places: level 2, one of its five, four to go — and
    // no third line saying the total. On the sheet itself, no card.
    const body = screen.getByTestId('badge-sheet-body');
    expect([viewStyleOf(body).borderWidth, viewStyleOf(body).backgroundColor]).toEqual([undefined, undefined]);
    expect(body.textContent).toBe('Level 2' + '1 / 5' + 'Save 4 more places to reach Level 3.');
    expect(screen.getByTestId('level-steps').textContent).toBe('1 / 5');
    expect(body.querySelector('[data-icon="trophy-outline"]')).toBeTruthy();
    // The words first, the bar last, across the card under them.
    const [words, bar] = [...body.children];
    expect(body.children).toHaveLength(2);
    expect(bar).toBe(screen.getByTestId('level-bar'));
    expect(viewStyleOf(words).flexDirection).toBe('row');
    // The steps ride the level's own line, so the sentence has the
    // whole width under them.
    const title = screen.getByText('Level 2');
    const steps = screen.getByTestId('level-steps');
    expect(title.parentElement!.contains(steps)).toBe(true);
    const next = screen.getByText('Save 4 more places to reach Level 3.');
    expect(title.parentElement!.contains(next)).toBe(false);
    // Under that line, in the one column beside the mark.
    expect(next.parentElement).toBe(title.parentElement!.parentElement);
    expect(viewStyleOf(next.parentElement!).flexDirection).not.toBe('row');
    expect(textStyleOf(title)?.fontSize).toBe(18);
  });

  // The bar is the ring's fraction — one fifth here, as the ring's
  // progress is — not the count over the next level's (6 of 10).
  it('fills the bar as far as the ring is turned', () => {
    const p = (slug: string) => ({ slug });
    state.mine = [{ members: ['a', 'b', 'c', 'd', 'e', 'f'].map(p) }];
    draw();
    fireEvent.click(screen.getByTestId('ring-explain'));
    const bar = screen.getByTestId('level-bar');
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(bar.getAttribute('aria-label')).toBe('1 of 5 places toward the next level');
    expect(viewStyleOf(screen.getByTestId('level-bar-fill')).width).toBe('20%');
    expect(Number(screen.getByTestId('ring').getAttribute('data-progress'))).toBeCloseTo(0.2);
    expect(bar.firstElementChild).toBe(screen.getByTestId('level-bar-fill'));
  });

  it('says it in Vietnamese', () => {
    state.lang = 'vi';
    draw();
    fireEvent.click(screen.getByTestId('ring-explain'));
    expect(screen.getByTestId('badge-sheet-head').getAttribute('aria-label')).toBe('Thành tích');
    expect(screen.getByTestId('badge-sheet-body').textContent)
      .toBe('Level 1' + '0 / 5' + 'Lưu thêm 5 địa điểm để đạt Level 2.');
  });

  // One sheet for the two badges: it is about whichever was pressed, and
  // closes by its backdrop as every sheet in the app does.
  // The role's sheet went with the role's mark to your person page (19
  // Nov 2026); what is left here is the level's: it opens on the pill,
  // closes by the backdrop, and opens again the same.
  it('opens on the pill, closes by the backdrop, and opens again the same', async () => {
    const shut = async () => {
      fireEvent.click(screen.getByLabelText('Close'));
      document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
      await waitFor(() => expect(screen.queryByTestId('badge-sheet-head')).toBeNull());
    };
    draw();
    fireEvent.click(screen.getByTestId('ring-explain'));
    expect(screen.getByTestId('badge-sheet-body').textContent).toContain('Level 1');
    await shut();
    fireEvent.click(screen.getByTestId('ring-explain'));
    expect(screen.getByTestId('badge-sheet-head').getAttribute('aria-label')).toBe('Achievements');
  });

  it('starts a new account at level 1', () => {
    draw();
    expect(screen.getByTestId('ring').getAttribute('data-level')).toBe('1');
  });
});

// The nine badges, in the sheet behind "Lv" and nowhere else on the tab
// (owner, 17 Nov 2026) — `components/BadgeShelf` draws them, and
// `lib/rewards` holds them.
describe('the badges, under the level', () => {
  // On your own person page since 19 Nov 2026 (`person/OwnFace`), read
  // here with the hooks this file already mocks.
  const draw = () => {
    const r = nav();
    render(<OwnFace size={88} />);
    return r;
  };
  const shut = async () => {
    fireEvent.click(screen.getByLabelText('Close'));
    document.querySelectorAll('[class*="r-animationKeyframes"]').forEach((el) => fireEvent.animationEnd(el));
    await waitFor(() => expect(screen.queryByTestId('badge-sheet-head')).toBeNull());
  };

  it('are not on the tab itself', () => {
    draw();
    expect(screen.queryByTestId('badge-shelf')).toBeNull();
  });

  it('are the sheet’s second card, after the level’s, with the reader’s own', () => {
    rewards.facts = { saved: 2, trips: 1 };
    draw();
    fireEvent.click(screen.getByTestId('ring-explain'));
    const level = screen.getByTestId('badge-sheet-body');
    const shelf = screen.getByTestId('badge-shelf');
    expect(level.compareDocumentPosition(shelf) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(level.parentElement).toBe(shelf.parentElement);
    // The reader's own: what they have done is what is held.
    expect(screen.getAllByRole('button', { name: /, earned$/ })).toHaveLength(2);
    // The level's card is still the level's alone.
    expect(level.contains(shelf)).toBe(false);
    // No card round either (22 Nov 2026): a hairline between the two,
    // 16 either side of it.
    expect([viewStyleOf(shelf).borderWidth, viewStyleOf(shelf).backgroundColor]).toEqual([undefined, undefined]);
    const rule = screen.getByTestId('badge-sheet-rule');
    expect(level.nextElementSibling).toBe(rule);
    expect(rule.nextElementSibling).toBe(shelf);
    expect(viewStyleOf(level.parentElement!).gap).toBe(16);
    // And nothing under the badges but the phone's inset (none here):
    // the names' two-line room already ends the last row on a space.
    let sheet: HTMLElement | null = shelf;
    while (sheet && viewStyleOf(sheet).paddingBottom === undefined) sheet = sheet.parentElement;
    expect(viewStyleOf(sheet!).paddingBottom).toBe(0);
  });

  // A phone too short for both cards scrolls them, and leaves the page
  // showing above the sheet to close it by. The window here is 852 tall.
  it('scrolls the two cards within seven tenths of the screen', () => {
    draw();
    fireEvent.click(screen.getByTestId('ring-explain'));
    const scroll = screen.getByTestId('badge-shelf').parentElement!.parentElement!;
    expect(viewStyleOf(scroll).maxHeight).toBe(596);
    expect(Math.round(852 * 0.7)).toBe(596);
  });

  it('says when the sheet opened and when it closed, once each', async () => {
    draw();
    expect(rewards.opened).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('ring-explain'));
    expect(rewards.opened).toHaveBeenCalledTimes(1);
    expect(rewards.closed).not.toHaveBeenCalled();
    await shut();
    expect(rewards.closed).toHaveBeenCalledTimes(1);
    expect(rewards.opened).toHaveBeenCalledTimes(1);
  });

  // One bell (owner, 20 Nov 2026): a new badge marks itself in the
  // sheet, and the pill wears nothing for it.
  it('tells the pill nothing when a badge is new', () => {
    rewards.unseen = ['beenThere'];
    draw();
    expect(screen.getByTestId('ring').getAttribute('data-fresh')).toBe('false');
  });

  // The banner was pressed somewhere else in the app: it brought the
  // reader here and asks for the sheet.
  it('opens the sheet by itself when the banner asked for it', () => {
    rewards.wanted = true;
    draw();
    expect(screen.getByTestId('badge-sheet-body').textContent).toContain('Level 1');
    expect(screen.getByTestId('badge-shelf')).toBeTruthy();
    expect(rewards.opened).toHaveBeenCalledTimes(1);
  });

  // Account is a page pushed over your own, so both rings can be up for
  // one press of the banner: Account's leaves it to the page under it,
  // or two sheets would rise.
  it('does not answer the banner from Account, where the pill still opens it', () => {
    rewards.wanted = true;
    render(<ProfileScreen navigation={nav().n} />);
    expect(screen.queryByTestId('badge-sheet-head')).toBeNull();
    expect(rewards.opened).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('ring-explain'));
    expect(screen.getByTestId('badge-sheet-body').textContent).toContain('Level 1');
    expect(rewards.opened).toHaveBeenCalledTimes(1);
  });

  it('stays shut when nothing asked', () => {
    draw();
    expect(screen.queryByTestId('badge-sheet-head')).toBeNull();
    expect(rewards.opened).not.toHaveBeenCalled();
  });
});

describe('friends card', () => {
  const edge = (requester: string, addressee: string, status: string) =>
    ({ requester, addressee, status, created_at: '2026-01-01' });

  it('opens the crew', () => {
    const { raw } = draw();
    // The heading, not the number under the hero that says the same word.
    fireEvent.click(heading('Friends'));
    expect(raw.navigate).not.toHaveBeenCalled();
    press('Connect with friends');
    expect(raw.navigate).toHaveBeenCalledWith('Crew');
    expect(screen.getByText('Make friends and plan together.')).toBeTruthy();
  });

  // Activity hung under the friends row from 6 Oct 2026, left for the
  // bell on your own page for half of 19 Nov, and came back the same
  // day: the owner wants both ways in.
  it('opens Activity from the row under the friends row, with no count on it', () => {
    const { raw } = draw();
    const friends = screen.getByText('Connect with friends').closest('[data-testid="feature-row"]')!;
    const rows = [...friends.parentElement!.querySelectorAll('[data-testid="feature-row"]')];
    expect(rows.map((r) => r.textContent)).toEqual([
      'Connect with friendsMake friends and plan together.',
      "ActivityWhat's new between you and others.",
    ]);
    expect(raw.navigate).not.toHaveBeenCalledWith('Activity');
    press('Activity');
    expect(raw.navigate).toHaveBeenLastCalledWith('Activity');
  });

  // The number of friends was a pill at this row's end until 16 Nov
  // 2026. It is a number under the hero now (`the four doors`), and a
  // figure said twice on one page is one of them wasted.
  // Counted on your own page since 19 Nov 2026 (`Counts`), and under
  // the hero here before that: never on the row.
  it('carries no number: the friends are counted on your own page', () => {
    state.ships = [edge('me', 'a', 'accepted'), edge('b', 'me', 'accepted')];
    draw();
    const row = screen.getByText('Connect with friends').closest('[data-testid="feature-row"]')!;
    expect(row.querySelector('[data-testid="count-badge"]')).toBeNull();
    expect(row.textContent).toBe('Connect with friends' + 'Make friends and plan together.');
  });

  // Ringed in the card's own colour, picked in JS by the app's scheme: a
  // `dyn` pair on a border follows the phone, so a light app on a dark
  // phone cut the dot out of a white card with a charcoal ring.
  it('rings the request dot in the card\u2019s colour for the app\u2019s theme', () => {
    const ring = () => {
      const card = screen.getByText('Connect with friends').parentElement!.parentElement!;
      return [...card.firstElementChild!.children].map((d) => (d as HTMLElement).style.borderTopColor).find(Boolean);
    };
    state.ships = [edge('x', 'me', 'pending')];
    const { unmount } = render(<ProfileScreen navigation={nav().n} />);
    expect(ring()).toBe('rgb(21, 22, 20)'); // bgElevatedHex.dark, the charcoal sheet
    unmount();
    state.scheme = 'light';
    render(<ProfileScreen navigation={nav().n} />);
    expect(ring()).toBe('rgb(255, 255, 255)'); // bgElevatedHex.light
  });

  it('marks a waiting request with a dot beside the icon, and only then', () => {
    const dotCount = () => {
      const card = screen.getByText('Connect with friends').parentElement!.parentElement!;
      return card.firstElementChild!.children.length;
    };
    const { unmount } = render(<ProfileScreen navigation={nav().n} />);
    expect(dotCount()).toBe(1);
    unmount();
    state.ships = [edge('z', 'me', 'pending')];
    draw();
    expect(dotCount()).toBe(2);
  });
});

describe('settings card', () => {
  it('names the current city, and only the city, whichever way it was chosen', () => {
    const { unmount } = render(<ProfileScreen navigation={nav().n} />);
    // `getByText` matches whole strings, so a suffix or a second line
    // ("Hanoi · from your location", "By location") would fail this.
    expect(screen.getByText('Hanoi')).toBeTruthy();
    expect(screen.queryByText(/location|chosen/i)).toBeNull();
    unmount();
    state.mode = 'auto';
    draw();
    expect(screen.getByText('Hanoi')).toBeTruthy();
    expect(screen.queryByText(/location|chosen/i)).toBeNull();
    // Where the city came from is the sheet's to say, so the row is the
    // same height in both modes: the value is one Text, a sibling of the
    // label, with nothing stacked under it.
    const city = screen.getByText('Hanoi');
    expect(city.parentElement).toBe(screen.getByText('Current city').parentElement);
    expect(city.childElementCount).toBe(0);
  });

  it('holds a place for a city not loaded yet', () => {
    state.city = null;
    draw();
    expect(screen.getByText('…')).toBeTruthy();
  });

  it('opens and closes the city sheet', () => {
    draw();
    expect(screen.queryByText('close-city')).toBeNull();
    press('Current city');
    fireEvent.click(screen.getByText('close-city'));
    expect(screen.queryByText('close-city')).toBeNull();
  });

  it('names the language in itself and opens the language sheet', () => {
    state.lang = 'vi';
    draw();
    expect(screen.getByText('Tiếng Việt')).toBeTruthy();
    press('Ngôn ngữ');
    fireEvent.click(screen.getByText('close-language'));
    expect(screen.queryByText('close-language')).toBeNull();
  });

  // The third case carries the rule: on Auto the words follow the setting
  // while the glyph follows the ground the phone picked, so the row reads
  // "Automatic" beside a moon. The looks wear their own mark — a cup
  // is not a moon, though Coffee stands on the dark ground.
  it.each([
    ['dark' as const, 'dark' as const, 'Dark', 'moon-outline'],
    ['light' as const, 'light' as const, 'Light', 'sunny-outline'],
    ['system' as const, 'dark' as const, 'Automatic', 'moon-outline'],
    ['coffee' as const, 'dark' as const, 'Coffee', 'cafe-outline'],
    ['rose' as const, 'light' as const, 'Rose', 'flower-outline'],
    ['navy' as const, 'dark' as const, 'Navy', 'boat-outline'],
  ])('shows the %s setting with its glyph and opens the theme sheet', (pref, scheme, label, glyph) => {
    state.pref = pref;
    state.scheme = scheme;
    draw();
    const row = screen.getByText('Theme').parentElement!;
    expect(row.textContent).toContain(label);
    expect(row.querySelector(`[data-icon="${glyph}"]`)).toBeTruthy();
    press('Theme');
    fireEvent.click(screen.getByText('close-theme'));
    expect(screen.queryByText('close-theme')).toBeNull();
  });

  // The launch after a theme's restart: the sheet the reader chose from
  // is up again from the first frame, in the new colours, with nothing
  // to tap to get back to it.
  it('reopens the theme sheet from the first frame after a theme’s restart', () => {
    state.resume = { tab: 'Profile', sheet: 'theme', y: 300, at: Date.now() };
    draw();
    expect(screen.getByText('close-theme')).toBeTruthy();
  });

  // The card is rendered by both personas, so signing in or out replaces
  // it. The record is for the first frame of the run and must not reopen
  // the sheet on the next persona — which it did, every time.
  it('does not reopen the theme sheet when the card is replaced by a sign-out or sign-in', () => {
    state.resume = { tab: 'Profile', sheet: 'theme', y: 300, at: Date.now() };
    const r = nav();
    const { rerender } = render(<ProfileScreen navigation={r.n} />);
    fireEvent.click(screen.getByText('close-theme'));
    expect(screen.queryByText('close-theme')).toBeNull();

    state.session = null;
    rerender(<ProfileScreen navigation={r.n} />);
    expect(screen.getByText('Theme')).toBeTruthy();
    expect(screen.queryByText('close-theme')).toBeNull();

    state.session = { user: { id: 'other' } };
    rerender(<ProfileScreen navigation={r.n} />);
    expect(screen.queryByText('close-theme')).toBeNull();
  });

  it('opens no sheet on an ordinary launch, nor on one that came back to another tab', () => {
    draw();
    expect(screen.queryByText('close-theme')).toBeNull();
    cleanup();
    state.resume = { tab: 'Trips', at: Date.now() };
    draw();
    expect(screen.queryByText('close-theme')).toBeNull();
  });

  // Back to where the page was, once the content is tall enough to hold
  // it — and only once: a later growth is the reader's own page now.
  // jsdom lays nothing out, so the size change is reached where the screen
  // passes its handler.
  it('scrolls back to where the restart left the page, once the page is tall enough', () => {
    state.resume = { tab: 'Profile', sheet: 'theme', y: 300, at: Date.now() };
    draw();
    const el = screen.getByTestId('profile-scroll');
    const sized = (h: number) => {
      type Fiber = { child: Fiber | null; sibling: Fiber | null; memoizedProps: Record<string, unknown> | null };
      const host = document.body.firstElementChild as unknown as Record<string, { stateNode: { current: Fiber } }>;
      const key = Object.keys(host).find((k) => k.startsWith('__reactContainer'))!;
      const stack: Fiber[] = [host[key].stateNode.current];
      while (stack.length) {
        const f = stack.pop()!;
        const p = f.memoizedProps;
        if (p && p.testID === 'profile-scroll' && typeof p.onContentSizeChange === 'function') {
          act(() => { (p.onContentSizeChange as (w: number, h: number) => void)(390, h); });
          return;
        }
        if (f.sibling) stack.push(f.sibling);
        if (f.child) stack.push(f.child);
      }
      throw new Error('no scroll view');
    };
    sized(200);
    expect(el.scrollTop).toBe(0);
    sized(500);
    expect(el.scrollTop).toBe(300);
    el.scrollTop = 40;
    sized(900);
    expect(el.scrollTop).toBe(40);
  });

  // What the sheet is told when it asks: this tab, this sheet, and how far
  // down the page is at that moment — read off the scroll as it happens,
  // and still handed on to the tab bar's own listener.
  // The account's page is pushed over your own since 19 Nov 2026, so the
  // restart lands on it with your page under it; the guest's hub is still
  // the tab's first page and names no stack.
  it('tells the theme sheet where the page is, at the moment it asks', () => {
    spies.duck = vi.fn();
    draw(true);
    const el = screen.getByTestId('profile-scroll');
    el.scrollTop = 260;
    fireEvent.scroll(el);
    expect(spies.duck).toHaveBeenCalledTimes(1);
    press('Theme');
    fireEvent.click(screen.getByText('return-to'));
    expect(spies.returnTo).toHaveBeenCalledWith({ tab: 'Profile', stack: ['ProfileHome', 'Account'], sheet: 'theme', y: 260 });
    spies.duck = undefined;
  });

  it('names no stack for the guest’s hub, the tab’s first page', () => {
    state.session = null;
    draw();
    press('Theme');
    fireEvent.click(screen.getByText('return-to'));
    expect(spies.returnTo).toHaveBeenCalledWith({ tab: 'Profile', sheet: 'theme', y: 0 });
  });

  // "Giao diện" in Vietnamese since 17 Oct 2026 (UX-07); the loanword
  // "Theme" was the one English word left heading a Vietnamese screen.
  it('names the row Giao diện in Vietnamese', () => {
    state.lang = 'vi';
    draw();
    expect(screen.getByText('Giao diện')).toBeTruthy();
    expect(screen.queryByText('Theme')).toBeNull();
  });

  it('heads the members settings "Preferences" and the app card "App"', () => {
    draw();
    expect(screen.getByText('Preferences')).toBeTruthy();
    expect(screen.getByText('App')).toBeTruthy();
    expect(screen.queryByText('Legal')).toBeNull();
  });

  it('says "Ứng dụng" over the app card in Vietnamese', () => {
    state.lang = 'vi';
    draw();
    expect(screen.getByText('Ứng dụng')).toBeTruthy();
    expect(screen.queryByText('Pháp lý')).toBeNull();
  });
});

// The welcome's always-show switch was here while the sheet was being
// worked on. It went with the rule that the welcome is for guests alone:
// a reader cannot be shown it twice, so there is nothing to switch.
describe('settings, without the welcome switch', () => {
  it('has no always-show-welcome row', () => {
    draw();
    expect(screen.queryByText('Always show welcome')).toBeNull();
    // The one switch on the page is the tips' (17 Oct 2026).
    expect(screen.getAllByRole('switch').map((el) => el.getAttribute('aria-label'))).toEqual(['Show guide']);
  });
});

describe('app card', () => {
  it.each([
    ['Terms of Service', 'close-legal-terms'],
    ['Privacy Policy', 'close-legal-privacy'],
  ])('"%s" raises its own document and closes it', (row, closer) => {
    state.session = null;
    draw();
    expect(screen.queryByText(/close-legal/)).toBeNull();
    press(row);
    fireEvent.click(screen.getByText(closer));
    expect(screen.queryByText(/close-legal/)).toBeNull();
  });
});

// The third row of the app card, on both views: which copy of the app
// this is, for the reader asked "which version are you on?". One card
// with the documents, not a card of its own, which read as a stray.
describe('about row', () => {
  it.each([['signed in', true], ['a guest', false]])('sits under the two documents in the same card, %s', (_who, signedIn) => {
    if (!signedIn) state.session = null;
    draw();
    const rows = ['Terms of Service', 'Privacy Policy', 'Version info'].map((name) => button(name));
    expect(new Set(rows.map((r) => r.parentElement)).size).toBe(1);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1].compareDocumentPosition(rows[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it.each([['signed in', true], ['a guest', false]])('opens the about sheet and closes it, %s', (_who, signedIn) => {
    if (!signedIn) state.session = null;
    draw();
    expect(screen.queryByText('close-about')).toBeNull();
    press('Version info');
    fireEvent.click(screen.getByText('close-about'));
    expect(screen.queryByText('close-about')).toBeNull();
  });
});

describe('highlight settings', () => {
  it('shows the guide switch without a subtitle', () => {
    draw();
    expect(screen.getByRole('switch', { name: 'Show guide' })).toBeTruthy();
    expect(screen.getByTestId('profile-tips').textContent).not.toContain('Short how-tos');
    fireEvent.click(screen.getByRole('switch', { name: 'Show guide' }));
    expect(guide.setEnabled).toHaveBeenCalledWith(true);
  });
  // The invitation floats above the tab bar; the page scrolls the switch
  // above it when it would be covered, and leaves the page alone when not.
  it('scrolls the guide switch above the invitation, and only when it is covered', async () => {
    guide.enabled = true; guide.notice = 'ready'; guide.noticeTop = 600;
    const rect = (top: number) => ({ top, left: 0, width: 300, height: 52, bottom: top + 52, right: 300, x: 0, y: top, toJSON: () => ({}) });
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect(580) as DOMRect);
    const scroll = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scroll', { value: scroll, configurable: true, writable: true });
    try {
      draw();
      await waitFor(() => expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: 580 + 52 + 12 - 600 })));
      cleanup(); scroll.mockClear();
      spy.mockReturnValue(rect(300) as DOMRect);
      draw();
      await new Promise((r) => setTimeout(r, 20));
      expect(scroll).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      delete (HTMLElement.prototype as unknown as { scroll?: unknown }).scroll;
    }
  });
  it('offers replay when enabled, and can turn guidance off', () => {
    guide.enabled = true;
    draw();
    press('Replay guide');
    expect(guide.replay).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('switch', { name: 'Show guide' }));
    expect(guide.setEnabled).toHaveBeenCalledWith(false);
  });
  it('uses the Vietnamese label', () => {
    state.lang = 'vi'; draw();
    expect(screen.getByText('Hiện hướng dẫn')).toBeTruthy();
  });
});

// An account with no email the session can read — a sign-in by a
// provider that keeps it — is still an account: its name is the one it
// gave, and the row says nothing rather than a blank.
describe('an account with no email', () => {
  it('draws the page with an empty email and the name it gave', () => {
    state.email = null;
    draw(true);
    expect(screen.getByText('About me')).toBeTruthy();
    expect(screen.queryByText('minh.le@example.com')).toBeNull();
  });
});

describe('ways out', () => {
  it('calls signOut, with a spinner in place of the word until it settles', async () => {
    let finish!: () => void;
    spies.signOut.mockImplementation(() => new Promise<void>((r) => { finish = r; }));
    draw();
    press('Sign out');
    expect(spies.signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Sign out')).toBeNull();
    expect(document.querySelector('[role="progressbar"]')).toBeTruthy();
    await act(async () => { finish(); });
    expect(screen.getByText('Sign out')).toBeTruthy();
  });

  it('ignores a second tap while the first sign-out is in flight', async () => {
    let finish!: () => void;
    spies.signOut.mockImplementation(() => new Promise<void>((r) => { finish = r; }));
    draw();
    press('Sign out');
    // Still findable by name with the spinner in the word's place.
    expect(button('Sign out').getAttribute('aria-disabled')).toBe('true');
    press('Sign out');
    press('Sign out');
    expect(spies.signOut).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    press('Sign out');
    expect(spies.signOut).toHaveBeenCalledTimes(2);
  });

  it('gives the word back when signing out fails', async () => {
    let fail!: (e: Error) => void;
    spies.signOut.mockImplementation(() => new Promise<void>((_, rej) => { fail = rej; }));
    // Listened for rather than tolerated: a failure that escapes the
    // handler is one the reader never hears about.
    const onUnhandled = vi.fn();
    process.on('unhandledRejection', onUnhandled);
    draw();
    press('Sign out');
    expect(screen.queryByText('Sign out')).toBeNull();
    await act(async () => { fail(new Error('offline')); });
    await waitFor(() => expect(screen.getByText('Sign out')).toBeTruthy());
    await new Promise((r) => setTimeout(r, 0));
    process.off('unhandledRejection', onUnhandled);
    expect(alert).toHaveBeenCalledWith('Could not sign out', 'offline');
    expect(onUnhandled).not.toHaveBeenCalled();
  });

  it('opens the Delete account screen rather than deleting anything here', () => {
    const { raw } = draw();
    press('Delete account');
    expect(raw.navigate).toHaveBeenCalledWith('DeleteAccount');
    expect(spies.signOut).not.toHaveBeenCalled();
  });

  // The trip's delete control, worn here too: a destructive act looks the
  // same wherever the app offers one — a small outlined pill, centred,
  // never the breadth of an offer.
  it('wears the trip’s delete control: a centred, outlined pill', () => {
    draw();
    // `PressableScale` puts `style` on the animated view inside the
    // pressable, which is where the pill is drawn.
    const style = getComputedStyle(screen.getByTestId('profile-delete-account').firstElementChild!);
    expect(style.alignSelf).toBe('center');
    expect(style.flexDirection).toBe('row');
    expect(style.borderTopWidth).toBe('1px');
  });
});

// Its tab pressed again at this root scrolls back to the top. The press
// is React Navigation's to hear; what is this screen's is the ref, and a
// ref left off the list would hand over null and scroll nothing.
describe('its tab, pressed again', () => {
  it('hands the scroll to the top the screen’s own list', async () => {
    draw();
    const ref = vi.mocked(useScrollToTop).mock.calls.at(-1)?.[0] as { current: unknown };
    expect(ref.current).toHaveProperty('scrollTo');
  });
});

// ── the visits ──
//
// A row of its own section, between Interests and Friends — the places a
// person has been are a fact about who they are, not about who they go
// with. Their number is under the hero since 16 Nov 2026 (`the four
// doors`) and no longer at the row's end.
describe('visited places', () => {
  it('opens the visits, with no number on the row', () => {
    state.checkins = [
      { id: 'a', place_slug: 'cong', city_id: 'hanoi', at: '2026-10-08T03:00:00Z' },
      { id: 'b', place_slug: 'cong', city_id: 'hanoi', at: '2026-10-01T03:00:00Z' },
      { id: 'c', place_slug: 'pizza', city_id: 'saigon', at: '2026-09-20T03:00:00Z' },
    ];
    const { raw } = draw();
    const row = screen.getByText('Places you checked in at').closest('[data-testid="feature-row"]')!;
    expect(row.textContent).toBe('Places you checked in at' + "A record of the places you've been.");
    expect(row.querySelector('[data-testid="count-badge"]')).toBeNull();
    fireEvent.click(row);
    expect(raw.navigate).toHaveBeenCalledWith('Visited');
  });

  it('shows no number before the first visit', () => {
    draw();
    const row = screen.getByText('Places you checked in at').closest('[data-testid="feature-row"]')!;
    expect(row.textContent).toBe('Places you checked in at' + "A record of the places you've been.");
  });

  it('sits under Interests and above Friends', () => {
    draw();
    const title = screen.getByText('Places you checked in at');
    expect(screen.getByText('Interests').compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(title.compareDocumentPosition(heading('Friends')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// ── the numbers at the rows' ends ──
//
// A pill, not a bare figure: on the phone "30" and "6" floated between
// the text and the chevron with nothing to say they were counts rather
// than values. One tone and one width for every row, because the number
// means one thing on all of them — the size of what is behind the row.
// Activity's count was the one pill on this page (16 Oct to 19 Nov 2026);
// Activity is the bell on your own page now, which wears a dot, not a
// number. No row here carries one.
describe('the badges', () => {
  it('draws no count on any row', () => {
    state.ships = [{ requester: 'me', addressee: 'a', status: 'accepted', created_at: '2026-09-01T00:00:00Z' }];
    draw(true);
    expect(screen.queryAllByTestId('count-badge')).toHaveLength(0);
  });
});

// Real routers preserve the difference between a root stack and tab history.
function ProfileTestStack({ children }: { children: React.ReactNode }) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter, { children });
  return <NavigationContent>{descriptors[state.routes[state.index].key].render()}</NavigationContent>;
}
function ProfileTestTabs({ children }: { children: React.ReactNode }) {
  const { state, descriptors, NavigationContent } = useNavigationBuilder(TabRouter, { children });
  return <NavigationContent>{state.routes.map((route, index) => (
    <section key={route.key} hidden={index !== state.index}>{descriptors[route.key].render()}</section>
  ))}</NavigationContent>;
}
const ProfileStack = createNavigatorFactory(ProfileTestStack)();
const ProfileTabs = createNavigatorFactory(ProfileTestTabs)();

it('keeps the guest hub at the stack root when the parent tab can go back', () => {
  state.session = null;
  const ref = createNavigationContainerRef<{ Explore: undefined; Profile: undefined }>();
  const unhandled = vi.fn();
  let profileNavigation: Nav;
  function Guest({ navigation }: { navigation: Nav }) {
    React.useEffect(() => { profileNavigation = navigation; }, [navigation]);
    return <ProfileScreen navigation={navigation} />;
  }
  function Profile() {
    return <ProfileStack.Navigator><ProfileStack.Screen name="ProfileHome" component={Guest} /></ProfileStack.Navigator>;
  }
  const Explore = () => <div>Explore home</div>;
  render(<BaseNavigationContainer ref={ref} onUnhandledAction={unhandled}>
    <ProfileTabs.Navigator>
      <ProfileTabs.Screen name="Explore" component={Explore} />
      <ProfileTabs.Screen name="Profile" component={Profile} />
    </ProfileTabs.Navigator>
  </BaseNavigationContainer>);
  act(() => ref.navigate('Profile'));
  expect(profileNavigation!.canGoBack()).toBe(true);
  expect(profileNavigation!.getState().index).toBe(0);
  expect(screen.getByTestId('profile-sign-in')).toBeTruthy();
  expect(unhandled).not.toHaveBeenCalled();
  expect(screen.queryByTestId('account-back')).toBeNull();
  expect(ref.getCurrentRoute()?.name).toBe('ProfileHome');
});

it('does not pop again when session navigation has already reset the stack', () => {
  state.session = null;
  const r = nav();
  r.raw.getState.mockReturnValueOnce({ ...r.raw.getState(), index: 1 });
  render(<ProfileScreen navigation={r.n} />);
  expect(r.raw.popToTop).not.toHaveBeenCalled();
});

function AccountTestRoutes() {
  return <ProfileStack.Navigator>
    <ProfileStack.Screen name="ProfileHome" component={MeScreen} />
    <ProfileStack.Screen name="Account" component={ProfileScreen} />
    <ProfileStack.Screen name="DeleteAccount" component={DeleteAccountScreen} />
  </ProfileStack.Navigator>;
}
const ExploreTestHome = () => <h1>Explore home</h1>;
const ExploreTestDetail = () => <h1>Place detail</h1>;
function ExploreTestRoutes() {
  return <ProfileStack.Navigator>
    <ProfileStack.Screen name="ExploreHome" component={ExploreTestHome} />
    <ProfileStack.Screen name="PlaceDetail" component={ExploreTestDetail} />
  </ProfileStack.Navigator>;
}
function mountAccountNavigation() {
  const unhandled = vi.fn();
  const api = { signOut: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}) };
  state.profile = { handle: 'reader', full_name: 'Reader' };
  function Harness() {
    const [session, setSession] = React.useState<NavigationAuth['session']>({ user: { id: 'me' } });
    const endSession = async (operation: () => Promise<void>) => {
      await operation();
      setSession(null);
    };
    return <NavigationSession.Provider value={{
      session,
      signOut: () => endSession(api.signOut),
      deleteAccount: () => endSession(api.deleteAccount),
    }}>
      <BaseNavigationContainer ref={navRef} onUnhandledAction={unhandled}>
        <SessionNavSync />
        <ProfileTabs.Navigator>
          <ProfileTabs.Screen name="Explore" component={ExploreTestRoutes} />
          <ProfileTabs.Screen name="Profile" component={AccountTestRoutes} />
        </ProfileTabs.Navigator>
      </BaseNavigationContainer>
    </NavigationSession.Provider>;
  }
  render(<Harness />);
  act(() => navRef.dispatch(CommonActions.navigate('Explore', { screen: 'PlaceDetail', params: { slug: 'coffee' } })));
  expect(screen.getByRole('heading', { name: 'Place detail' })).toBeTruthy();
  act(() => navRef.dispatch(CommonActions.navigate('Profile')));
  fireEvent.click(screen.getByRole('button', { name: 'Open account' }));
  expect(navRef.getCurrentRoute()?.name).toBe('Account');
  return { api, unhandled };
}

it.each(['sign out', 'delete account'] as const)(
  'returns to the guest root after %s and clears the retained stacks',
  async action => {
    const { api, unhandled } = mountAccountNavigation();
    // A tab round trip retains Account, so a local stack push and a parent
    // back history are both present when the session ends.
    act(() => navRef.dispatch(CommonActions.navigate('Explore')));
    expect(screen.getByRole('heading', { name: 'Place detail' })).toBeTruthy();
    act(() => navRef.dispatch(CommonActions.navigate('Profile')));
    expect(navRef.getCurrentRoute()?.name).toBe('Account');
    if (action === 'sign out') {
      fireEvent.click(screen.getByTestId('profile-sign-out'));
    } else {
      fireEvent.click(screen.getByTestId('profile-delete-account'));
      expect(navRef.getCurrentRoute()?.name).toBe('DeleteAccount');
      fireEvent.click(screen.getByTestId('delete-account-confirm'));
    }
    await screen.findByTestId('profile-sign-in');
    await waitFor(() => expect(navRef.getCurrentRoute()?.name).toBe('ProfileHome'));
    expect(screen.queryByTestId('account-back')).toBeNull();
    expect(api.signOut).toHaveBeenCalledTimes(action === 'sign out' ? 1 : 0);
    expect(api.deleteAccount).toHaveBeenCalledTimes(action === 'delete account' ? 1 : 0);
    // Two round trips after ending the session must keep the guest at root.
    for (let visit = 0; visit < 2; visit += 1) {
      act(() => navRef.dispatch(CommonActions.navigate('Explore')));
      expect(screen.getByRole('heading', { name: 'Explore home' })).toBeTruthy();
      act(() => navRef.dispatch(CommonActions.navigate('Profile')));
      expect(screen.getByTestId('profile-sign-in')).toBeTruthy();
      expect(screen.queryByTestId('account-back')).toBeNull();
      expect(navRef.getCurrentRoute()?.name).toBe('ProfileHome');
    }
    expect(unhandled).not.toHaveBeenCalled();
  },
);
