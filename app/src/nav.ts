import type { CoverFrom } from './lib/coverMorph';
import type { PlaceTrail } from './lib/placeTrail';
import type { WhereKind } from './lib/planHeading';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createNavigationContainerRef, type RouteProp } from '@react-navigation/native';
import { normalizeHandle } from './lib/handle';
import { returnTab, takeResume } from './lib/resume';
import type { Subject } from './lib/comments';
import type { Visibility } from './lib/shares';

/**
 * What the wizard asked, in the shape the two screens after it need.
 *
 * `where` and `district` are not a duplication. Only the wizard knows
 * whether the reader picked an area or dropped a pin, and the screens
 * after it have no business re-deciding that — so `where` is the sentence
 * to print, already resolved, and `district` is the datum to plan with,
 * null when there was no area to name.
 */
export type PlanAsk = {
  company: string | null;
  categories: string[];
  /** What to *print* for where the day starts — a district name, the
   *  name of the place the pin was set on, "a pin you dropped", or "near
   *  me". A label and nothing else: only the wizard
   *  knows which of the three the reader chose, and the screens after it
   *  have no business re-deciding that. It is not a location. */
  where: string | null;
  /** Which kind of start `where` names — a district, a place a pin was
   *  set on, a bare pin, the reader's own position, or the city — so the
   *  options heading's second line can say it ("Tây Hồ", "gần bạn")
   *  without parsing the words. Optional: a plan reached without the
   *  wizard reads what it can from `district` and `where`. */
  whereKind?: WhereKind;
  district: string | null;
  /**
   * Where the day starts, when the reader dropped a pin.
   *
   * Absent until this was added, which was a real bug rather than a gap:
   * `where` carried the *words* "A pin you dropped" while the coordinate
   * behind them had nowhere to ride, so every screen after the wizard
   * rebuilt the draft with `at: null` and the planner chose a first stop
   * as though the reader had said nothing. A pin on 29 Liễu Giai returned
   * three plans in Hoàn Kiếm, four kilometres away, past cafés three
   * hundred metres from the pin.
   *
   * Two numbers rather than a point, matching `startMin` here and
   * `at_lat`/`at_lng` on the `trips` table. Both or neither — see
   * `draftFrom`.
   */
  atLat?: number;
  atLng?: number;
  date: string;
  when: 'day' | 'evening';
  /**
   * What time the outing begins, minutes past midnight — resolved once, in
   * the wizard, by `startMinFor`.
   *
   * It rides here rather than being recomputed on each screen because all
   * three of them rebuild the same plan from these answers, and a value
   * read off the clock three times is three slightly different values. Two
   * minutes' drift across a quarter-hour boundary is enough to move a start
   * from 18:15 to 18:30, change which places are open, and hand the reader
   * a different evening from the card they tapped.
   *
   * Optional so a plan reached without the wizard still means something:
   * absent is "the hour this shape normally starts at".
   */
  startMin?: number;
  /** Collection slugs the reader chose to build from. */
  from: string[];
};

// Detail screens live inside each tab's own stack (Explore, Collections),
// so the bottom tab bar stays visible everywhere.
export type RootStackParamList = {
  ExploreHome: undefined;
  /** `addTo` is a list of the reader's own, when Search was opened from it
   *  to add places: each place then wears that list's ⊕ / ✓, and what
   *  Google finds goes into it. Registered in the Collections stack too,
   *  so the way back is to the list. */
  Search: { addTo?: string } | undefined;
  /** `tab` lands the screen on a specific half — Explore's "See all"
   *  points at the community shelf, Profile's counts at your library.
   *  `at` is the moment of the tap, so a repeat tap is a new param: it
   *  re-aims the half and scrolls back to the top. */
  CollectionsHome: { tab?: 'yours' | 'community'; at?: number } | undefined;
  /** One screen for three verbs: params absent means "new", `slug` means
   *  "rename this one", `copyFrom` means "save a copy of somebody else's". */
  CollectionForm: {
    slug?: string;
    title?: string;
    desc?: string;
    /** Set when the form was reached from a place's bookmark: the new
     *  collection takes this place as its first member. */
    addPlaceSlug?: string;
    /** Set when the form was opened to make a list from your own page's
     *  pill (`person/Create`): once made, the list's page takes the
     *  form's place, where "Find places" goes on. */
    then?: 'open';
    /** Set when the form is a copy being edited before it exists: the
     *  source list's facts, carried whole because the source belongs to
     *  somebody else and no query of "mine" can resolve it. The copy is
     *  created on submit; backing out creates nothing. */
    copyFrom?: {
      /** The original's row id, written onto the copy as `copied_from` so
       *  its curator hears about it — see `copies_of_mine`. Optional only
       *  because a list read from the launch cache may not carry its id. */
      sourceId?: string;
      cityId: string; title: string; desc: string; placeSlugs: string[];
      /** The original's chosen cover, while it is still of a place in the
       *  list (`chosenCoverOf`); absent, the copy wears its first place. */
      coverPhotoId?: string;
    };
  } | undefined;
  /**
   * `trail`: the list the place was opened from, as its reader had it —
   * a collection's places in the order on screen, the kinds chosen there
   * applied (29 Nov 2026). With it the place's photographs, on the whole
   * screen, offer the list's other places by name and picture and go
   * from one to the next in place (`placeDetail/Trail`). Absent from everywhere else a place opens:
   * Explore, a search, a link, a check-in. What a chip draws travels in
   * the params because a list can hold places the catalog in hand does
   * not — another city's.
   */
  PlaceDetail: { slug: string; trail?: PlaceTrail };
  /** The place's photographs, for the guide who brought the place in.
   *  Keyed by slug like the detail it opens from, and registered in every
   *  stack that has `PlaceDetail`: the door is on that screen, and a
   *  screen can only navigate to what its own stack has. */
  Gallery: { slug: string };
  /** Search Google for a place the catalog is missing, and suggest it.
   *  Reached from Explore's footer and its scroll offer; Search asks
   *  Google in place now rather than sending anyone here. */
  AddPlace: undefined;
  /** `seen`: who the collection form was told should see the list, done
   *  on arrival as the page's own sheet does it — Friends opens "Share
   *  with friends", whose friends are chosen here (owner, 20 Nov 2026;
   *  `collectionForm/formParts`' `leaveForm`). */
  CollectionDetail: { slug: string; seen?: Visibility; from?: CoverFrom };
  /** Who liked and who copied one of your lists, all time — the card's
   *  "View activity ›". By slug, like the page it opens from: the row is
   *  already in memory among your own lists, so only the key travels. */
  CollectionActivity: { slug: string };
  /** A list's places on a map (owner, 8 Dec 2026) — the card's "Map"
   *  button. By slug, for the reason `CollectionActivity` is; in every
   *  stack that has `CollectionDetail`, where its door is. */
  CollectionMap: { slug: string };
  /** A subject's thread of comments (C3 of `docs/comments-plan.md`) — a
   *  screen of its own, not a sheet: a nested thread and a keyboard want
   *  the height, and Activity's "replied to you" needs somewhere to land.
   *  A comment is written in the field at its foot.
   *  By the subject, which is all the screen knows of what is discussed;
   *  registered in every stack that has `CollectionDetail`, where its
   *  door is. */
  Comments: {
    subject: Subject;
    /** The comment a row of Activity was about (`screens/activity`): the
     *  one to land on. Carried from C7b; the thread opens at its top
     *  until landing on it is built. */
    focus?: string;
  };
  /** One of your lists' figures — opens, likes, copies, trips, all time
   *  and the last seven days — from its Activity page's "Statistics ›".
   *  By slug, for the reason `CollectionActivity` is. */
  CollectionStats: { slug: string };
  /** A person's page, opened by pressing their face (16 Nov 2026). By
   *  handle rather than id: a handle is what a link outside the app can
   *  carry later, and every row of people already holds one. */
  Person: { handle: string };
  /** `from` is a collection the planner should start from, ticked on
   *  arrival — the detail screen's "Plan a trip". `at` is the moment of
   *  the tap, so a repeat tap on the same list is a new param. */
  IdeasHome: { from?: string; at?: number } | undefined;
  /** The screen that does the work. Carries the answers rather than
   *  re-reading the draft, because the draft lives in the screen behind
   *  this one and a plan should be built from what was asked at the
   *  moment it was asked.
   *
   *  `seed` and `avoid` are absent on the way in from the wizard — a first
   *  visit draws its own seed and avoids nothing — and present when
   *  Regenerate sends the reader back through here for another set. That
   *  is the only way to ask for one: this screen is what a wait for plans
   *  looks like, and having a second, quieter one on `PlanOptions` meant
   *  maintaining the same hold twice. */
  Sketching: PlanAsk & { seed?: number; avoid?: string[] };
  /** The three drafts, and the button that asks for three more. Takes the
   *  same answers plus the draw, so the plans are rebuilt from pure inputs
   *  rather than carried through navigation as objects.
   *
   *  `avoid` arrives with them for the same reason: after a Regenerate the
   *  slugs already shown are part of what produced this set, and a rebuild
   *  without them is a different draw wearing the same seed. */
  PlanOptions: PlanAsk & { seed: number; avoid?: string[] };
  /** One of those drafts, opened for nudging. Named by the lens that
   *  produced it rather than by an index, so the plan the reader tapped is
   *  the plan they get even if a thin catalog returned fewer than three.
   *
   *  `avoid` rides along for the same reason the seed does: the next screen
   *  rebuilds the plan from pure inputs, and after Regenerate the slugs
   *  already shown are one of those inputs. Without it the rebuild is a
   *  different draw wearing the same lens. */
  PlanEdit: PlanAsk & { seed: number; lens: string; title?: string; avoid?: string[] };
  /** `at`, the moment of a tap from Profile's count: scroll to the top. */
  TripsHome: { at?: number } | undefined;
  /** A saved trip, whole. Carries only the id: the row is already in
   *  memory from the list, and re-reading it there rather than serialising
   *  it through navigation is what keeps one copy of a trip in the app —
   *  the same rule `SaveProvider` follows for collections. */
  TripDetail: { id: string };
  /** An invitation, whole, before it is answered. Carries only the trip id
   *  for the same reason `TripDetail` does — the row is already in memory,
   *  from the same `useMyTrips` list, because an invitee can read the trip
   *  from the moment they are asked.
   *
   *  A separate route rather than a mode on `TripDetail`: that screen is
   *  for a plan you are on, with a crew row and a delete button, and
   *  neither means anything for a day nobody has agreed to yet. */
  TripInvitation: { id: string };
  ProfileHome: undefined;
  /** The account's own page — settings, about you, the ways out. Under
   *  your person page since 19 Nov 2026 (docs/profile-home-plan.md). */
  Account: undefined;
  /** The crew list, and the screen that answers what happened while you
   *  were away. Both live in the Profile stack: friends are a fact about
   *  the account, not about any city. */
  Crew: undefined;
  Activity: undefined;
  /** The reader's own visits, by month. Under Profile with the two
   *  above: a fact about the account, and its rows open places from
   *  every city. */
  Visited: undefined;
  SignIn: undefined;
  SignUp: undefined;
  /** `email`: what Sign in already held, so the reader does not type it
   *  twice. Filled in, still editable, and nothing is sent until asked. */
  ForgotPassword: { email?: string } | undefined;
  /** `focus`: the field to open with the keyboard already in it — the
   *  bio, from Profile's "Write a few words about you" row, which is a promise to land the
   *  reader on that field and not at the top of a form. */
  EditProfile: { focus?: 'bio' } | undefined;
  /** Closing the account. A route rather than the two alerts it replaced:
   *  what makes a destructive tap deliberate here is having navigated to
   *  a screen that is about nothing else, and buttons this app lays out
   *  itself — a native alert decides its own button positions from string
   *  widths, which is to say from the language. */
  DeleteAccount: undefined;
};

export type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * Leave auth for the pending task, or the Places home when none exists.
 *
 * `popToTop()` was not enough, and the reason is the trap `goTo` documents
 * below. A screen reached in a stack that had never mounted can be that
 * stack's *only* screen — and popping to the top of a stack whose top you
 * already are is silently nothing at all. So the reader pressed Sign in,
 * the server agreed, `onAuthStateChange` fired, every query re-ran as the
 * signed-in account — and the sign-in form stayed exactly where it was,
 * with no error to explain it. The obvious reading of that screen is that
 * the password was wrong.
 *
 * Two call sites created that stack (`CollectionsScreen`, `TripsScreen`,
 * both fixed), but a screen that cannot leave itself is a fault in the
 * screen. Every one of these lives only in `ProfileStack`, so the root to
 * fall back to is never in question.
 */
export function leaveAuth(navigation: Nav, fallback: 'Explore' | 'Profile' = 'Explore') {
  const r = takeResume(Date.now());
  const deep = (navigation.getState()?.routes.length ?? 1) > 1;
  if (deep && r?.tab === 'Profile') navigation.goBack();
  else if (deep) navigation.popToTop();
  else navigation.replace('ProfileHome');
  // Then whatever the sheet sent the reader here in the middle of — see
  // `lib/resume`. Taken here and not on the session: a new account has
  // its session a step before the welcome page this is called from.
  //
  // A frame for the tab, and a frame after that for the act. Coming from
  // the sign-in form, this line runs in the same tick the session lands,
  // before the tree has re-rendered as the new account; the act re-reads
  // who is asking through its screen's latest render, and a frame is what
  // gives that render the time to happen. Run any sooner and the act sees
  // a guest, and raises the sheet it is meant to be finishing.

  requestAnimationFrame(() => {
    if (r?.tab) {
      const tab = returnTab(r);
      if (tab && navRef.isReady()) (navRef.navigate as (name: string) => void)(tab);
    } else if (fallback === 'Explore') {
      // A fresh visit to Places, not a detail left in that tab earlier.
      goTo('Explore', { screen: 'ExploreHome' });
    }
    if (r?.run) requestAnimationFrame(r.run);
  });
}
export type RootRoute<T extends keyof RootStackParamList> = RouteProp<RootStackParamList, T>;

/**
 * The container ref, for navigating from outside a screen.
 *
 * `SaveProvider` sits above the navigators — it has to, because its sheets
 * belong to no one screen — so it has no `navigation` prop to use. This is
 * the supported way out of that, not a shortcut around passing props.
 */
export const navRef = createNavigationContainerRef<RootStackParamList>();

/**
 * A room only the last tab's stack has — Account, Activity, Friends,
 * Check-ins —
 * from anywhere your own page is drawn (19 Nov 2026,
 * docs/profile-home-plan.md). In that stack, pushed. From any other tab,
 * the last tab with the room over its first page (`initial: false`), so
 * Back from the room is your page there. Through the parent as
 * `AccountProfile`'s `hop` does it, and through the container where a
 * page is read with no navigator above it.
 */
export function toProfileRoom(navigation: Nav, room: 'Account' | 'Activity' | 'Crew' | 'Visited') {
  if (navigation.getState?.()?.routeNames.includes(room)) {
    navigation.navigate(room);
    return;
  }
  const params = { screen: room, initial: false };
  const tabs = navigation.getParent();
  if (tabs) tabs.navigate('Profile', params);
  else goTo('Profile', params);
}

/** The Trips tab, from a page of another: where an invitation is answered. */
export function toTrips(navigation: Nav) {
  const params = { screen: 'TripsHome', initial: false };
  const tabs = navigation.getParent();
  if (tabs) tabs.navigate('Trips', params);
  else goTo('Trips', params);
}

/**
 * A person's page — or, for your own inside the last tab, that tab's
 * first page, which *is* your page since 19 Nov 2026
 * (docs/profile-home-plan.md). Pushed there, it was a second copy of the
 * page under it, with a way back to the first. `mine` is your handle
 * where the caller knows it; without it, every face is somebody's page.
 */
export function toPerson(navigation: Nav, handle: string, mine?: string | null) {
  const first = navigation.getState?.()?.routes[0]?.name;
  if (mine && first === 'ProfileHome' && normalizeHandle(handle) === normalizeHandle(mine)) navigation.popToTop();
  else navigation.navigate('Person', { handle });
}

/** Jump to a screen inside another tab's stack. Silently does nothing
 *  before the container has mounted, which is only ever true at launch.
 *
 *  A caller naming a screen that is not the stack's first must also pass
 *  `initial: false` beside `screen`. Without it, React Navigation makes
 *  the named screen the *initial* route of a stack that has not mounted
 *  yet — nothing beneath it to go back to, and the tab keeps showing it.
 *  That is how a bookmark tapped before the Collections tab was ever
 *  opened left the tab stuck on "New collection" with every list
 *  seemingly gone. */
export function goTo(tab: string, params: object) {
  if (!navRef.isReady()) return;
  // The tab route names are not in RootStackParamList — that type covers
  // the screens inside the stacks, which is what every other caller needs.
  (navRef.navigate as (name: string, params: object) => void)(tab, params);
}
