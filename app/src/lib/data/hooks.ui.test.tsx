// @vitest-environment jsdom
//
// The launch, as the reader's own queries see it.
//
// Two things used to make a cold start look like it loaded twice. The
// catalog was asked for as a guest while the session was still being
// read and again as the reader once it landed — two ~900 KB fetches,
// and a key change between them that put the hydrated list back to
// skeletons. And the reader's own answers — their lists, their likes,
// their preferences — were not remembered at all, so the list the cache
// had drawn re-sorted itself a round trip later as their taste arrived,
// and bookmarks filled in one by one.
//
// The queries are stood in for; what is under test is which question each
// hook asks, when, and under which key its answer is kept.

import React, { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, cleanup, render, waitFor } from '../../uitest/render';
import { cacheKey, packCache } from './cache';
import { type Fetch, forgetSharedFetches } from './fetch';
import { profileByHandle } from './people';
import { fetchPlaceGlance } from './glance';

const q = vi.hoisted(() => ({
  fetchPlaces: vi.fn(),
  fetchMyCollections: vi.fn(),
  fetchSharedWithMe: vi.fn(),
  fetchMyLikes: vi.fn(),
  fetchPreferences: vi.fn(),
  fetchMyListShares: vi.fn(),
  fetchLikeCounts: vi.fn(),
  fetchLikesOnList: vi.fn(),
  fetchCopiesOfList: vi.fn(),
  fetchPlacesInCommon: vi.fn(),
  fetchListsLikedInCommon: vi.fn(),
  fetchRoleOf: vi.fn(),
  fetchCollectionStats: vi.fn(),
  fetchListUse: vi.fn(),
  fetchVideoPreview: vi.fn(),
  askForCover: vi.fn(),
  onCoverAnswer: vi.fn(),
  coverBeingMade: vi.fn(),
}));
// The count, as a plain function rather than a `vi.fn`: a spy attaches
// its own handler to every promise it returns, to record how it settled,
// and so would quietly catch the refusal the hook is meant to catch.
const views = vi.hoisted(() => ({ counted: [] as string[], refuse: false }));
vi.mock('../city', () => {
  const m = { useCity: () => ({ city: { id: 'hcmc' } }) };
  const all = () => (m as { useCity: () => object }).useCity();
  return { ...m, useCurrentCity: all, useCityList: all };
});
vi.mock('./places', () => ({
  fetchPlaces: q.fetchPlaces, fetchCategoryTerms: vi.fn(), fetchPlaceBySlug: vi.fn(),
}));
vi.mock('./collections', () => ({
  fetchMyCollections: q.fetchMyCollections, fetchMyLikes: q.fetchMyLikes, fetchSharedWithMe: q.fetchSharedWithMe,
  fetchCollections: vi.fn(), fetchLikeCounts: q.fetchLikeCounts,
}));
vi.mock('./preferences', async () => ({
  fetchPreferences: q.fetchPreferences,
  NO_PREFERENCES: { categories: [], budget_vnd: null, history_on: true },
}));
vi.mock('./people', () => ({
  fetchCuratorAvatars: vi.fn(), profileByHandle: vi.fn(), fetchLikesOnList: q.fetchLikesOnList, fetchCopiesOfList: q.fetchCopiesOfList,
  fetchPlacesInCommon: q.fetchPlacesInCommon, fetchListsLikedInCommon: q.fetchListsLikedInCommon, fetchRoleOf: q.fetchRoleOf,
}));
vi.mock('./shares', () => ({ fetchMyListShares: q.fetchMyListShares }));
vi.mock('./glance', () => ({ fetchPlaceGlance: vi.fn() }));
vi.mock('./videoPreviews', () => ({ fetchVideoPreview: q.fetchVideoPreview, askForCover: q.askForCover, onCoverAnswer: q.onCoverAnswer, coverBeingMade: q.coverBeingMade }));
vi.mock('./stats', () => ({
  fetchCollectionStats: q.fetchCollectionStats,
  fetchListUse: q.fetchListUse,
  recordCollectionView: (id: string) => {
    views.counted.push(id);
    return views.refuse ? Promise.reject(new Error('offline')) : Promise.resolve();
  },
}));

import {
  type ListActivityQuery, useCollectionStatsQuery, useCountView, useLikeCountsQuery, useListUseQuery, usePersonPageQuery, usePlaceGlance, prefetchPlaceGlance, useInCommonQuery, useRoleOfQuery, useListActivityOfQuery, useMyCollections, usePrefetchOwnListActivity, useMyLikesQuery, useMyListShares, useMyPreferences, usePlacesQuery, useSharedWithMe, useVideoPreview,
} from './hooks';

/** A request the test answers when it chooses — or never. */
function held<T>() {
  let answer!: (v: T) => void;
  const promise = new Promise<T>((r) => { answer = r; });
  return { promise, answer };
}

// What each hook last handed back, written from an effect so the probes
// stay pure components.
const seen: Record<string, Fetch<unknown>> = {};
function Probe<T>({ name, use }: { name: string; use: () => Fetch<T> }) {
  const f = use();
  useEffect(() => { seen[name] = f as Fetch<unknown>; });
  return null;
}

const place = (slug: string) => ({ slug });
const list = (slug: string) => ({ slug, collection_places: [] });

beforeEach(async () => {
  for (const f of Object.values(q)) f.mockReset();
  for (const k of Object.keys(seen)) delete seen[k];
  for (const kind of ['places', 'mine', 'shared', 'likes', 'prefs']) {
    for (const who of [null, 'u1', 'u2']) {
      await AsyncStorage.removeItem(cacheKey(kind, kind === 'places' ? 'hcmc' : 'all', who));
    }
  }
  vi.mocked(AsyncStorage.getItem).mockClear();
  vi.mocked(AsyncStorage.setItem).mockClear();
});

describe('the catalog, before and after the reader is known', () => {
  function Places({ me }: { me: string | null | undefined }) {
    const f = usePlacesQuery(me);
    useEffect(() => { seen.places = f as Fetch<unknown>; });
    return null;
  }

  it('asks nothing, and reads no cache, while the reader is unknown', async () => {
    render(<Places me={undefined} />);
    await act(async () => {});
    expect(q.fetchPlaces).not.toHaveBeenCalled();
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(seen.places.loaded).toBe(false);
  });

  // The launch this fixes: unknown, then the remembered reader, then the
  // session agreeing with it. One question, asked once.
  it('asks once, as the reader, when the session agrees with the one remembered', async () => {
    q.fetchPlaces.mockResolvedValue([place('cong-caphe')]);
    const view = render(<Places me={undefined} />);
    view.rerender(<Places me="u1" />);
    await waitFor(() => expect(seen.places.data).toEqual([place('cong-caphe')]));
    view.rerender(<Places me="u1" />);
    await act(async () => {});
    expect(q.fetchPlaces).toHaveBeenCalledOnce();
    expect(q.fetchPlaces).toHaveBeenCalledWith('hcmc', 'u1');
  });

  it('asks as a guest once it is known there is nobody', async () => {
    q.fetchPlaces.mockResolvedValue([]);
    render(<Places me={null} />);
    await waitFor(() => expect(q.fetchPlaces).toHaveBeenCalledWith('hcmc', null));
  });

  it('opens on the reader’s own cached catalog, not the guest’s', async () => {
    await AsyncStorage.setItem(cacheKey('places', 'hcmc', null), packCache([place('guest-view')], Date.now()));
    await AsyncStorage.setItem(cacheKey('places', 'hcmc', 'u1'), packCache([place('with-mine')], Date.now()));
    q.fetchPlaces.mockReturnValue(held().promise);
    const view = render(<Places me={undefined} />);
    view.rerender(<Places me="u1" />);
    await waitFor(() => expect(seen.places.data).toEqual([place('with-mine')]));
    expect(seen.places.fromCache).toBe(true);
  });
});

describe('the reader’s own answers, remembered per account', () => {
  it('opens with their lists from the last launch, then the network’s', async () => {
    await AsyncStorage.setItem(cacheKey('mine', 'all', 'u1'), packCache([list('weekend')], Date.now()));
    const net = held<unknown[]>();
    q.fetchMyCollections.mockReturnValue(net.promise);
    render(<Probe name="mine" use={() => useMyCollections('u1')} />);
    await waitFor(() => expect(seen.mine.data).toEqual([list('weekend')]));
    expect(seen.mine.fromCache).toBe(true);
    await act(async () => { net.answer([list('weekend'), list('near-work')]); });
    expect(seen.mine.data).toEqual([list('weekend'), list('near-work')]);
    expect(await AsyncStorage.getItem(cacheKey('mine', 'all', 'u1'))).toContain('near-work');
  });

  // Under a key of their own, beside `mine`: one account's lists and the
  // lists friends gave it are two answers, and one must never be read as
  // the other.
  it('opens with the lists shared with them from the last launch, under their own key', async () => {
    await AsyncStorage.setItem(cacheKey('shared', 'all', 'u1'), packCache([list('from-lan')], Date.now()));
    await AsyncStorage.setItem(cacheKey('mine', 'all', 'u1'), packCache([list('my-own')], Date.now()));
    const net = held<unknown[]>();
    q.fetchSharedWithMe.mockReturnValue(net.promise);
    render(<Probe name="shared" use={() => useSharedWithMe('u1')} />);
    await waitFor(() => expect(seen.shared.data).toEqual([list('from-lan')]));
    expect(q.fetchSharedWithMe).toHaveBeenCalledWith('u1');
    await act(async () => { net.answer([list('from-minh')]); });
    expect(seen.shared.data).toEqual([list('from-minh')]);
    expect(await AsyncStorage.getItem(cacheKey('shared', 'all', 'u1'))).toContain('from-minh');
  });

  // The owner's shares, under a key of their own: a shared list drawn as
  // Private for a round trip and Friends after it is a lock opening on a
  // list the owner already shared.
  it('opens with the shares on their lists from the last launch, under their own key', async () => {
    const row = (user_id: string) => ({ collection_id: 'c1', user_id, created_at: 'x' });
    await AsyncStorage.setItem(cacheKey('shares', 'all', 'u1'), packCache([row('lan')], Date.now()));
    const net = held<unknown[]>();
    q.fetchMyListShares.mockReturnValue(net.promise);
    render(<Probe name="shares" use={() => useMyListShares('u1')} />);
    await waitFor(() => expect(seen.shares.data).toEqual([row('lan')]));
    expect(q.fetchMyListShares).toHaveBeenCalledWith('u1');
    await act(async () => { net.answer([row('minh')]); });
    expect(seen.shares.data).toEqual([row('minh')]);
  });

  it('opens with their likes from the last launch', async () => {
    await AsyncStorage.setItem(cacheKey('likes', 'all', 'u1'), packCache(['c-1', 'c-2'], Date.now()));
    q.fetchMyLikes.mockReturnValue(held().promise);
    render(<Probe name="likes" use={() => useMyLikesQuery('u1')} />);
    await waitFor(() => expect(seen.likes.data).toEqual(['c-1', 'c-2']));
    expect(q.fetchMyLikes).toHaveBeenCalledWith('u1');
  });

  it('never opens on another account’s answers', async () => {
    await AsyncStorage.setItem(cacheKey('mine', 'all', 'u2'), packCache([list('theirs')], Date.now()));
    await AsyncStorage.setItem(cacheKey('likes', 'all', 'u2'), packCache(['theirs'], Date.now()));
    q.fetchMyCollections.mockReturnValue(held().promise);
    q.fetchMyLikes.mockReturnValue(held().promise);
    render(<>
      <Probe name="mine" use={() => useMyCollections('u1')} />
      <Probe name="likes" use={() => useMyLikesQuery('u1')} />
    </>);
    await act(async () => {});
    expect(seen.mine.data).toEqual([]);
    expect(seen.likes.data).toEqual([]);
  });

  // Signed out there is no key, so nothing is read and nothing written:
  // an empty answer is not an answer worth keeping, and a guest's key
  // would be one every guest on the device shared.
  it('keeps nothing for nobody', async () => {
    render(<>
      <Probe name="mine" use={() => useMyCollections(null)} />
      <Probe name="likes" use={() => useMyLikesQuery(null)} />
      <Probe name="prefs" use={() => useMyPreferences(null)} />
      <Probe name="shared" use={() => useSharedWithMe(null)} />
      <Probe name="shares" use={() => useMyListShares(null)} />
    </>);
    await waitFor(() => expect(seen.prefs?.loaded).toBe(true));
    await waitFor(() => expect(seen.shared?.loaded).toBe(true));
    expect(seen.shared.data).toEqual([]);
    expect(q.fetchSharedWithMe).not.toHaveBeenCalled();
    await waitFor(() => expect(seen.shares?.loaded).toBe(true));
    expect(seen.shares.data).toEqual([]);
    expect(q.fetchMyListShares).not.toHaveBeenCalled();
    expect(seen.mine.data).toEqual([]);
    expect(seen.likes.data).toEqual([]);
    expect(seen.prefs.data).toEqual({ categories: [], budget_vnd: null, history_on: true });
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(q.fetchMyCollections).not.toHaveBeenCalled();
  });
});

describe('preferences, which are one row rather than a list', () => {
  const prefs = { categories: ['cafes'], budget_vnd: null, history_on: false };

  it('opens with the stored row, handed back as the row and not as a list', async () => {
    await AsyncStorage.setItem(cacheKey('prefs', 'all', 'u1'), packCache([prefs], Date.now()));
    q.fetchPreferences.mockReturnValue(held().promise);
    render(<Probe name="prefs" use={() => useMyPreferences('u1')} />);
    await waitFor(() => expect(seen.prefs.data).toEqual(prefs));
    expect(seen.prefs.fromCache).toBe(true);
    expect(q.fetchPreferences).toHaveBeenCalledWith('u1');
  });

  it('keeps what the network said as a list of one, which is what the cache reads back', async () => {
    q.fetchPreferences.mockResolvedValue(prefs);
    render(<Probe name="prefs" use={() => useMyPreferences('u1')} />);
    await waitFor(() => expect(seen.prefs.data).toEqual(prefs));
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
    const stored = JSON.parse((await AsyncStorage.getItem(cacheKey('prefs', 'all', 'u1')))!);
    expect(stored.data).toEqual([prefs]);
  });

  // A list that parsed but held no row — nothing this code writes, but the
  // cache is trusted only as far as its envelope. The screens read
  // `.categories` off whatever this returns.
  it('reads an empty stored list as the empty preferences, not as nothing', async () => {
    await AsyncStorage.setItem(cacheKey('prefs', 'all', 'u1'), packCache([], Date.now()));
    q.fetchPreferences.mockReturnValue(held().promise);
    render(<Probe name="prefs" use={() => useMyPreferences('u1')} />);
    await waitFor(() => expect(seen.prefs.fromCache).toBe(true));
    expect(seen.prefs.data).toEqual({ categories: [], budget_vnd: null, history_on: true });
  });
});

// The like counts (13 Nov 2026): your own lists and the ones shared with
// you are counted for you alone, so the counts are a question per reader.
// Fetched once for the app's life, a launch that asked before the session
// landed kept a private list's kept likes blank until a tap refetched.
describe('the like counts, per reader', () => {
  function Counts({ me }: { me: string | null | undefined }) {
    const f = useLikeCountsQuery(me);
    useEffect(() => { seen.counts = f as Fetch<unknown>; });
    return null;
  }
  const tally = (n: number) => ({ shown: { mine: n }, ranked: { mine: n } });

  it('asks again when the reader changes, and not on a render that changes nothing', async () => {
    q.fetchLikeCounts.mockResolvedValueOnce(tally(0)).mockResolvedValueOnce(tally(3)).mockResolvedValueOnce(tally(0));
    const view = render(<Counts me={null} />);
    await waitFor(() => expect(seen.counts.data).toEqual(tally(0)));
    view.rerender(<Counts me="u1" />);
    await waitFor(() => expect(seen.counts.data).toEqual(tally(3)));
    view.rerender(<Counts me="u1" />);
    await act(async () => {});
    expect(q.fetchLikeCounts).toHaveBeenCalledTimes(2);
    // Signed out again: asked again, and the reader's count goes with them.
    view.rerender(<Counts me={null} />);
    await waitFor(() => expect(seen.counts.data).toEqual(tally(0)));
    expect(q.fetchLikeCounts).toHaveBeenCalledTimes(3);
  });
});

// One list's activity (13 Nov 2026; one question for owner and reader
// since 15 Nov): every like and copy on the list, asked by its id and
// kept for its activity page — and asked ahead from the collection page
// for its owner, so the tap opens on the answer.
// `useSharedFetch`'s own rules are `fetch.ui.test`'s; these pin what this
// hook asks, under which keys, and that its two halves stay apart.
describe('a list’s activity, kept and shared', () => {
  const LIST = 'c1';
  const likeRow = (h: string) => ({ collection_id: 'c1', liked_at: '2026-11-13T10:00:00Z', liker_handle: h, liker_name: null });
  const copyRow = (h: string) => ({ collection_id: 'c1', copied_at: '2026-11-13T09:00:00Z', copier_handle: h, copier_name: null });
  const got: { q?: ListActivityQuery; frames: string[] } = { frames: [] };
  /** Every render's halves and whether both are settled, so a test can
   *  say what the very first one drew — written from render, not an
   *  effect, because the first frame is the point. */
  const record = (a: ListActivityQuery) => {
    got.q = a;
    got.frames.push(`${a.likes.data.map((l) => l.liker_handle).join(',')}/${a.copies.data.map((c) => c.copier_handle).join(',')}|${a.likes.loaded && a.copies.loaded}`);
  };
  function Activity({ owner }: { owner: string | null }) {
    record(useListActivityOfQuery(owner, LIST));
    return null;
  }
  /** The list as the collection page holds it; `u1`'s unless said. */
  type Held = { id?: string; owner_id?: string | null } | null;
  function Prefetch({ owner, list = { id: LIST, owner_id: 'u1' } }: { owner: string | null; list?: Held }) {
    usePrefetchOwnListActivity(owner, list);
    return null;
  }

  beforeEach(async () => {
    forgetSharedFetches();
    got.q = undefined;
    got.frames = [];
    for (const who of ['u1', 'u2']) {
      await AsyncStorage.removeItem(cacheKey('likesonlist', 'c1', who));
      await AsyncStorage.removeItem(cacheKey('copiesoflist', 'c1', who));
    }
  });

  it('asks both functions for the list, once each, and keeps each answer under the list and the asker', async () => {
    q.fetchLikesOnList.mockResolvedValue([likeRow('lan')]);
    q.fetchCopiesOfList.mockResolvedValue([copyRow('minh')]);
    render(<Activity owner="u1" />);
    await waitFor(() => expect(got.q!.likes.data).toEqual([likeRow('lan')]));
    await waitFor(() => expect(got.q!.copies.data).toEqual([copyRow('minh')]));
    expect(q.fetchLikesOnList).toHaveBeenCalledExactlyOnceWith(LIST);
    expect(q.fetchCopiesOfList).toHaveBeenCalledExactlyOnceWith(LIST);
    await waitFor(async () => {
      expect(JSON.parse((await AsyncStorage.getItem(cacheKey('likesonlist', 'c1', 'u1')))!).data).toEqual([likeRow('lan')]);
      expect(JSON.parse((await AsyncStorage.getItem(cacheKey('copiesoflist', 'c1', 'u1')))!).data).toEqual([copyRow('minh')]);
    });
  });

  it('on a miss, settles only once both halves have answered', async () => {
    const likes = held<unknown[]>();
    q.fetchLikesOnList.mockReturnValue(likes.promise);
    q.fetchCopiesOfList.mockResolvedValue([copyRow('minh')]);
    render(<Activity owner="u1" />);
    await waitFor(() => expect(got.q!.copies.loaded).toBe(true));
    expect(got.q!.likes.loaded).toBe(false);
    await act(async () => { likes.answer([likeRow('lan')]); });
    expect(got.frames.at(-1)).toBe('lan/minh|true');
  });

  it('on a hit, draws the kept answer on the first render and refreshes it behind', async () => {
    q.fetchLikesOnList.mockResolvedValueOnce([likeRow('lan')]);
    q.fetchCopiesOfList.mockResolvedValueOnce([copyRow('minh')]);
    const first = render(<Activity owner="u1" />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('lan/minh|true'));
    first.unmount();
    got.frames = [];

    const likes = held<unknown[]>();
    q.fetchLikesOnList.mockReturnValueOnce(likes.promise);
    q.fetchCopiesOfList.mockResolvedValueOnce([copyRow('minh')]);
    render(<Activity owner="u1" />);
    expect(got.frames[0]).toBe('lan/minh|true');
    // The refresh is out, behind the rows.
    expect(got.q!.likes.loading).toBe(true);
    await act(async () => { likes.answer([likeRow('lan'), likeRow('an')]); });
    expect(got.frames.at(-1)).toBe('lan,an/minh|true');
    expect(q.fetchLikesOnList).toHaveBeenCalledTimes(2);
  });

  it('opens a launch on the phone’s answer for this owner, and never another owner’s', async () => {
    await AsyncStorage.setItem(cacheKey('likesonlist', 'c1', 'u2'), packCache([likeRow('theirs')], Date.now()));
    await AsyncStorage.setItem(cacheKey('likesonlist', 'c1', 'u1'), packCache([likeRow('kept')], Date.now()));
    await AsyncStorage.setItem(cacheKey('copiesoflist', 'c1', 'u1'), packCache([], Date.now()));
    q.fetchLikesOnList.mockReturnValue(new Promise(() => {}));
    q.fetchCopiesOfList.mockReturnValue(new Promise(() => {}));
    render(<Activity owner="u1" />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('kept/|true'));
    expect(got.q!.likes.fromCache).toBe(true);
  });

  it('keeps one half when the other fails, and says which failed', async () => {
    q.fetchLikesOnList.mockRejectedValue(new Error('offline'));
    q.fetchCopiesOfList.mockResolvedValue([copyRow('minh')]);
    render(<Activity owner="u1" />);
    await waitFor(() => expect(got.q!.likes.error).toBe('offline'));
    await waitFor(() => expect(got.q!.copies.data).toEqual([copyRow('minh')]));
    expect(got.q!.copies.error).toBeNull();
  });

  it('asks both halves again on reload', async () => {
    q.fetchLikesOnList.mockResolvedValue([]);
    q.fetchCopiesOfList.mockResolvedValue([]);
    render(<Activity owner="u1" />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('/|true'));
    await act(async () => { got.q!.reload(); });
    expect(q.fetchLikesOnList).toHaveBeenCalledTimes(2);
    expect(q.fetchCopiesOfList).toHaveBeenCalledTimes(2);
  });

  it('asks nothing with no owner', async () => {
    render(<Activity owner={null} />);
    await act(async () => {});
    expect(q.fetchLikesOnList).not.toHaveBeenCalled();
    expect(q.fetchCopiesOfList).not.toHaveBeenCalled();
    expect(got.frames.at(-1)).toBe('/|true');
  });

  it('keeps each owner’s answer apart', async () => {
    q.fetchLikesOnList.mockResolvedValueOnce([likeRow('ones')]).mockResolvedValueOnce([likeRow('twos')]);
    q.fetchCopiesOfList.mockResolvedValue([]);
    const view = render(<Activity owner="u1" />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('ones/|true'));
    view.rerender(<Activity owner="u2" />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('twos/|true'));
  });

  describe('asked ahead', () => {
    it('asks both from the epoch for the owner, and the page that opens after draws them at once', async () => {
      q.fetchLikesOnList.mockResolvedValue([likeRow('lan')]);
      q.fetchCopiesOfList.mockResolvedValue([copyRow('minh')]);
      const page = render(<Prefetch owner="u1" />);
      await act(async () => {});
      expect(q.fetchLikesOnList).toHaveBeenCalledExactlyOnceWith(LIST);
      expect(q.fetchCopiesOfList).toHaveBeenCalledExactlyOnceWith(LIST);
      page.unmount();
      render(<Activity owner="u1" />);
      expect(got.frames[0]).toBe('lan/minh|true');
    });

    it('is joined by the page when the tap beats the answer', async () => {
      const likes = held<unknown[]>();
      const copies = held<unknown[]>();
      q.fetchLikesOnList.mockReturnValue(likes.promise);
      q.fetchCopiesOfList.mockReturnValue(copies.promise);
      render(<><Prefetch owner="u1" /><Activity owner="u1" /></>);
      expect(q.fetchLikesOnList).toHaveBeenCalledTimes(1);
      expect(q.fetchCopiesOfList).toHaveBeenCalledTimes(1);
      await act(async () => { likes.answer([likeRow('lan')]); copies.answer([]); });
      expect(got.frames.at(-1)).toBe('lan/|true');
    });

    it('asks nothing for nobody, and asks when the owner becomes known', async () => {
      q.fetchLikesOnList.mockResolvedValue([]);
      q.fetchCopiesOfList.mockResolvedValue([]);
      const view = render(<Prefetch owner={null} />);
      await act(async () => {});
      expect(q.fetchLikesOnList).not.toHaveBeenCalled();
      view.rerender(<Prefetch owner="u1" />);
      await act(async () => {});
      expect(q.fetchLikesOnList).toHaveBeenCalledTimes(1);
      expect(q.fetchCopiesOfList).toHaveBeenCalledTimes(1);
    });

    // The owner alone (15 Nov 2026): a reader's would be one ask per list
    // opened, for a page most never open. Somebody else's list, a list
    // not found, and one from the launch cache with no id ask nothing.
    it('asks nothing ahead for a list that is not the asker’s, is not there, or has no id', async () => {
      q.fetchLikesOnList.mockResolvedValue([]);
      q.fetchCopiesOfList.mockResolvedValue([]);
      for (const list of [{ id: LIST, owner_id: 'u2' }, { id: LIST, owner_id: null }, null, { owner_id: 'u1' }] as Held[]) {
        const view = render(<Prefetch owner="u1" list={list} />);
        await act(async () => {});
        view.unmount();
      }
      expect(q.fetchLikesOnList).not.toHaveBeenCalled();
      expect(q.fetchCopiesOfList).not.toHaveBeenCalled();
    });
  });
});

// One open of a list's page, one count (owner, 13 Nov 2026): per mount,
// once the list's id is known, and never a word to the reader if the
// count fails.
// The mark a person wears on their page (16 Nov 2026).
// A page opened again draws the last answer first (owner's recording, 2
// Dec 2026). `useSharedFetch`'s rules are `fetch.ui.test`'s; these hold
// what this hook asks, and under whose name it keeps the answer.
describe('a person’s page, kept per reader', () => {
  const ask = vi.mocked(profileByHandle);
  const LAN = { id: 'p1', handle: 'lan', full_name: 'Lan', avatar_url: '' };
  const frames: string[] = [];
  function Page({ handle, reader }: { handle: string | null; reader: string | null }) {
    const f = usePersonPageQuery(handle, reader);
    frames.push(`${f.data?.full_name ?? '-'}|${f.loading}`);
    return null;
  }
  beforeEach(async () => {
    forgetSharedFetches();
    ask.mockReset();
    frames.length = 0;
    for (const who of [null, 'u1', 'u2']) await AsyncStorage.removeItem(cacheKey('personpage', 'lan', who));
  });

  it('asks by the handle as normalised, and the second opening draws the answer on its first frame', async () => {
    ask.mockResolvedValue(LAN);
    const first = render(<Page handle="@Lan" reader="u1" />);
    expect(frames[0]).toBe('-|true');
    await waitFor(() => expect(frames.at(-1)).toBe('Lan|false'));
    expect(ask).toHaveBeenCalledExactlyOnceWith('lan');
    first.unmount();

    frames.length = 0;
    ask.mockResolvedValue({ ...LAN, full_name: 'Lan Anh' });
    render(<Page handle="lan" reader="u1" />);
    // The last answer at once, and the question asked again behind it.
    expect(frames[0]).toBe('Lan|false');
    await waitFor(() => expect(frames.at(-1)).toBe('Lan Anh|false'));
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('keeps one reader’s answer from the next, a guest’s under nobody’s name', async () => {
    ask.mockResolvedValue(LAN);
    render(<Page handle="lan" reader="u1" />);
    await waitFor(() => expect(frames.at(-1)).toBe('Lan|false'));
    cleanup();
    for (const reader of ['u2', null]) {
      frames.length = 0;
      ask.mockResolvedValue(null);
      render(<Page handle="lan" reader={reader} />);
      expect(frames[0]).toBe('-|true');
      await waitFor(() => expect(frames.at(-1)).toBe('-|false'));
      cleanup();
    }
  });

  it('asks nothing for no handle', async () => {
    render(<Page handle={null} reader="u1" />);
    render(<Page handle="@" reader="u1" />);
    await act(async () => {});
    expect(frames.every((f) => f === '-|false')).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('the mark a person wears', () => {
  const role = () => seen.role as Fetch<string | null>;
  function Page({ me, person }: { me: string | null; person: string | null }) {
    const f = useRoleOfQuery(me, person);
    useEffect(() => { seen.role = f as Fetch<unknown>; });
    return null;
  }

  it('asks about the person, and answers with their mark', async () => {
    q.fetchRoleOf.mockResolvedValue('guide');
    render(<Page me="u1" person="lan" />);
    await waitFor(() => expect(role().data).toBe('guide'));
    expect(q.fetchRoleOf).toHaveBeenCalledExactlyOnceWith('lan');
  });

  // Your own page wears your own mark, as other people see it.
  it('asks about yourself too', async () => {
    q.fetchRoleOf.mockResolvedValue('editor');
    render(<Page me="u1" person="u1" />);
    await waitFor(() => expect(role().data).toBe('editor'));
    expect(q.fetchRoleOf).toHaveBeenCalledExactlyOnceWith('u1');
  });

  it('asks nothing for nobody signed in, or nobody to ask about', async () => {
    for (const [me, person] of [[null, 'lan'], ['u1', null]] as [string | null, string | null][]) {
      const view = render(<Page me={me} person={person} />);
      await act(async () => {});
      expect(role().data).toBeNull();
      view.unmount();
    }
    expect(q.fetchRoleOf).not.toHaveBeenCalled();
  });

  it('answers no mark when the question fails', async () => {
    q.fetchRoleOf.mockRejectedValue(new Error('timeout'));
    render(<Page me="u1" person="lan" />);
    await waitFor(() => expect(role().error).toBeTruthy());
    expect(role().data).toBeNull();
  });
});

// What the reader and one other person have in common (16 Nov 2026):
// both halves in one answer, for the one pair.
describe('what two people have in common', () => {
  type Common = { places: { slug: string }[]; lists: string[] };
  const common = () => seen.common as Fetch<Common>;
  function Page({ me, other }: { me: string | null; other: string | null }) {
    const f = useInCommonQuery(me, other);
    useEffect(() => { seen.common = f as Fetch<unknown>; });
    return null;
  }

  it('asks both functions about the other person, and answers with both', async () => {
    q.fetchPlacesInCommon.mockResolvedValue([{ slug: 'banh' }]);
    q.fetchListsLikedInCommon.mockResolvedValue(['eats']);
    render(<Page me="u1" other="lan" />);
    await waitFor(() => expect(common().data).toEqual({ places: [{ slug: 'banh' }], lists: ['eats'] }));
    expect(q.fetchPlacesInCommon).toHaveBeenCalledExactlyOnceWith('lan');
    expect(q.fetchListsLikedInCommon).toHaveBeenCalledExactlyOnceWith('lan');
    expect(common().error).toBeNull();
  });

  it('asks nothing for nobody signed in, nobody to ask about, or yourself', async () => {
    for (const [me, other] of [[null, 'lan'], ['u1', null], ['u1', 'u1']] as [string | null, string | null][]) {
      const view = render(<Page me={me} other={other} />);
      await act(async () => {});
      expect(common().data).toEqual({ places: [], lists: [] });
      view.unmount();
    }
    expect(q.fetchPlacesInCommon).not.toHaveBeenCalled();
    expect(q.fetchListsLikedInCommon).not.toHaveBeenCalled();
  });

  // Half an answer is not shown as the whole of what two people share.
  it('answers nothing, and says it failed, when either half fails', async () => {
    q.fetchPlacesInCommon.mockResolvedValue([{ slug: 'banh' }]);
    q.fetchListsLikedInCommon.mockRejectedValue(new Error('timeout'));
    render(<Page me="u1" other="lan" />);
    await waitFor(() => expect(common().error).toBeTruthy());
    expect(common().data).toEqual({ places: [], lists: [] });
  });

  it('asks again for another person', async () => {
    q.fetchPlacesInCommon.mockResolvedValue([]);
    q.fetchListsLikedInCommon.mockResolvedValue([]);
    const view = render(<Page me="u1" other="lan" />);
    await waitFor(() => expect(q.fetchPlacesInCommon).toHaveBeenCalledWith('lan'));
    view.rerender(<Page me="u1" other="minh" />);
    await waitFor(() => expect(q.fetchPlacesInCommon).toHaveBeenCalledWith('minh'));
  });
});

describe('an open of a list, counted', () => {
  beforeEach(() => { views.counted = []; views.refuse = false; });
  function Page({ id, tick }: { id: string | null | undefined; tick?: number }) {
    useCountView(id);
    void tick;
    return null;
  }

  it('counts the list once for the mount, whatever re-renders after', async () => {
    const view = render(<Page id="c1" tick={0} />);
    view.rerender(<Page id="c1" tick={1} />);
    view.rerender(<Page id="c1" tick={2} />);
    await act(async () => {});
    expect(views.counted).toEqual(['c1']);
  });

  it('waits for the id, and counts when it arrives', async () => {
    const view = render(<Page id={undefined} />);
    view.rerender(<Page id={null} />);
    await act(async () => {});
    expect(views.counted).toEqual([]);
    view.rerender(<Page id="c1" />);
    await act(async () => {});
    expect(views.counted).toEqual(['c1']);
  });

  it('counts another list opened on the same page, and a new mount again', async () => {
    const view = render(<Page id="c1" />);
    view.rerender(<Page id="c2" />);
    view.unmount();
    render(<Page id="c2" />);
    await act(async () => {});
    expect(views.counted).toEqual(['c1', 'c2', 'c2']);
  });

  // React's development build runs a mount's effects twice; the open is
  // still one open.
  it('counts once under React’s double effect', async () => {
    render(<React.StrictMode><Page id="c1" /></React.StrictMode>);
    await act(async () => {});
    expect(views.counted).toEqual(['c1']);
  });

  it('says nothing when the count is refused', async () => {
    views.refuse = true;
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      render(<Page id="c1" />);
      await act(async () => {});
      await new Promise((r) => setTimeout(r, 10));
      expect(views.counted).toEqual(['c1']);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

// A list's figures, for its owner (owner, 13 Nov 2026): kept and shared
// like the activity, one entry per list and owner. The Activity page draws
// them itself since 10 Dec 2026, so nothing asks ahead any more.
describe('a list’s statistics, kept and shared', () => {
  const row = (views: number) => ({
    views_total: views, views_7d: 1, likes_total: 0, likes_7d: 0, copies_total: 0, copies_7d: 0, trips_total: 0, trips_7d: 0,
  });
  const got: { frames: string[] } = { frames: [] };
  function Stats({ owner, list }: { owner: string | null; list: string | null }) {
    const f = useCollectionStatsQuery(owner, list);
    got.frames.push(`${f.data.map((r) => r.views_total).join(',')}|${f.loaded}`);
    return null;
  }
  beforeEach(async () => {
    forgetSharedFetches();
    got.frames = [];
    for (const l of ['c1', 'c2']) await AsyncStorage.removeItem(cacheKey('liststats', l, 'u1'));
  });

  it('asks for the list by its id and keeps the answer under the list and the owner', async () => {
    q.fetchCollectionStats.mockResolvedValue([row(7)]);
    render(<Stats owner="u1" list="c1" />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('7|true'));
    expect(q.fetchCollectionStats).toHaveBeenCalledExactlyOnceWith('c1');
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith(cacheKey('liststats', 'c1', 'u1'), expect.any(String)));
  });

  it('asks nothing without an owner or a list', async () => {
    render(<><Stats owner={null} list="c1" /><Stats owner="u1" list={null} /></>);
    await act(async () => {});
    expect(q.fetchCollectionStats).not.toHaveBeenCalled();
  });

  it('keeps one list’s answer apart from another’s', async () => {
    q.fetchCollectionStats.mockImplementation(async (id: string) => [row(id === 'c1' ? 1 : 2)]);
    render(<><Stats owner="u1" list="c1" /><Stats owner="u1" list="c2" /></>);
    await waitFor(() => expect(got.frames.filter((f) => f.endsWith('|true')).map((f) => f[0])).toEqual(expect.arrayContaining(['1', '2'])));
    expect(q.fetchCollectionStats.mock.calls.map(([id]) => id).sort()).toEqual(['c1', 'c2']);
  });
});

// What a public shelf is ranked by, beside its likes (`lib/listRank`):
// one answer for the device, whoever is reading.
describe('how the public lists were used', () => {
  const row = (slug: string, uses: number) => ({ slug, uses, views: 0, liked: 0 });
  const got: { frames: string[] } = { frames: [] };
  function Use() {
    const f = useListUseQuery();
    got.frames.push(`${f.data.map((r) => `${r.slug}:${r.uses}`).join(',')}|${f.loaded}`);
    return null;
  }

  beforeEach(async () => {
    forgetSharedFetches();
    got.frames = [];
    await AsyncStorage.removeItem(cacheKey('listuse', 'all'));
  });

  it('asks once for every screen that ranks, and keeps the answer for the next launch', async () => {
    q.fetchListUse.mockResolvedValue([row('a', 2)]);
    render(<><Use /><Use /><Use /></>);
    await waitFor(() => expect(got.frames.at(-1)).toBe('a:2|true'));
    expect(q.fetchListUse).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith(cacheKey('listuse', 'all'), expect.any(String)));
  });

  it('is empty, and settled, on a server that cannot answer', async () => {
    q.fetchListUse.mockRejectedValue(new Error('Could not find the function public.collection_use_counts'));
    render(<Use />);
    await waitFor(() => expect(got.frames.at(-1)).toBe('|true'));
  });
});

// ── a video's cover ──
//
// Asked by the video, shared by every card that links it, remembered
// between launches — and asked of nobody when there is no video.
describe('useVideoPreview', () => {
  const VIDEO = { provider: 'tiktok' as const, creator: 'damdalat_', id: '7710571301353606408', kind: 'video' as const, url: 'https://www.tiktok.com/@damdalat_/video/7710571301353606408' };
  const COVER = { title: '1 ngày thật ĐẬM lạt', uri: 'https://storage.test/video-thumbs/tiktok/7710571301353606408.jpg', width: 960, height: 540 };
  const frames: string[] = [];
  function Card({ video }: { video: typeof VIDEO | null }) {
    const f = useVideoPreview(video);
    frames.push(`${f.data?.title ?? '-'}|${f.loading}`);
    return null;
  }
  beforeEach(async () => {
    forgetSharedFetches();
    q.fetchVideoPreview.mockReset(); q.askForCover.mockReset(); q.onCoverAnswer.mockReset(); q.coverBeingMade.mockReset();
    frames.length = 0;
    await AsyncStorage.removeItem(cacheKey('videopreview', `tiktok-${VIDEO.id}`));
  });

  it('asks about the video once for two cards that link it, and draws it at once the next time', async () => {
    q.fetchVideoPreview.mockResolvedValue(COVER);
    const first = render(<><Card video={VIDEO} /><Card video={{ ...VIDEO, creator: 'someone_else' }} /></>);
    await waitFor(() => expect(frames.at(-1)).toBe('1 ngày thật ĐẬM lạt|false'));
    expect(q.fetchVideoPreview).toHaveBeenCalledExactlyOnceWith('tiktok', VIDEO.id);
    first.unmount();

    frames.length = 0;
    render(<Card video={VIDEO} />);
    // The last answer on the first frame, and the question asked again behind it.
    expect(frames[0]).toBe('1 ngày thật ĐẬM lạt|false');
    await waitFor(() => expect(q.fetchVideoPreview).toHaveBeenCalledTimes(2));
    // It has its cover: nobody is asked to make one.
    expect(q.askForCover).not.toHaveBeenCalled();
  });

  // A check-in older than covers, or one whose cover failed when it was
  // saved: whoever reads it asks, by the video's address.
  // The asks, as `./videoPreviews` holds them: who listens, and whether
  // one is out. `say(true)` is an ask going out, `say(false)` its answer.
  const asks = { out: false, heard: new Set<() => void>() };
  const say = (out: boolean) => act(() => { asks.out = out; for (const l of [...asks.heard]) l(); });
  const wire = () => {
    asks.out = false; asks.heard.clear();
    q.coverBeingMade.mockImplementation(() => asks.out);
    q.onCoverAnswer.mockImplementation((_url: string, l: () => void) => { asks.heard.add(l); return () => { asks.heard.delete(l); }; });
  };
  const made: boolean[] = [];
  function Waiting({ video }: { video: typeof VIDEO | null }) {
    const f = useVideoPreview(video);
    made.push(f.making);
    frames.push(`${f.data?.title ?? '-'}|${f.making}`);
    return null;
  }

  // The answer to an ask is when the cover is there (or is not): the
  // hook looks again then, and stops listening when its card has gone.
  it('says a cover is being made from the ask to the row, and looks for the row at the answer', async () => {
    wire(); made.length = 0;
    let land!: (v: typeof COVER | null) => void;
    q.fetchVideoPreview.mockResolvedValueOnce(null).mockImplementationOnce(() => new Promise((r) => { land = r; }));
    const page = render(<Waiting video={VIDEO} />);
    await waitFor(() => expect(q.fetchVideoPreview).toHaveBeenCalledTimes(1));
    expect(made.at(-1)).toBe(false);
    expect(q.onCoverAnswer).toHaveBeenCalledWith(VIDEO.url, expect.any(Function));

    say(true);
    expect(made.at(-1)).toBe(true);
    // Out is not answered: nothing is looked for yet.
    expect(q.fetchVideoPreview).toHaveBeenCalledTimes(1);

    say(false);
    await waitFor(() => expect(q.fetchVideoPreview).toHaveBeenCalledTimes(2));
    // Answered, the row not read yet: still on its way — never a frame
    // that says "no cover, nothing coming" between the two.
    expect(made.at(-1)).toBe(true);
    const from = frames.length;
    await act(async () => { land(COVER); });
    await waitFor(() => expect(made.at(-1)).toBe(false));
    expect(frames.slice(from)).not.toContain('-|false');
    expect(frames.at(-1)).toBe(`${COVER.title}|false`);

    page.unmount();
    expect(asks.heard.size).toBe(0);
  });

  it('stops saying so when the answer brought no cover', async () => {
    wire(); made.length = 0;
    q.fetchVideoPreview.mockResolvedValue(null);
    render(<Waiting video={VIDEO} />);
    await waitFor(() => expect(q.fetchVideoPreview).toHaveBeenCalledTimes(1));
    say(true);
    say(false);
    await waitFor(() => expect(q.fetchVideoPreview).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(made.at(-1)).toBe(false));
    expect(frames.at(-1)).toBe('-|false');
  });

  it('draws the wait from the first frame for a card that mounts while its cover is asked for', async () => {
    wire(); made.length = 0; asks.out = true;
    q.fetchVideoPreview.mockResolvedValue(null);
    render(<Waiting video={VIDEO} />);
    expect(made[0]).toBe(true);
    await waitFor(() => expect(q.fetchVideoPreview).toHaveBeenCalledTimes(1));
  });

  it('listens for no answer, and waits for none, where there is no video', () => {
    wire(); made.length = 0; asks.out = true;
    render(<Waiting video={null} />);
    expect(q.onCoverAnswer).not.toHaveBeenCalled();
    expect(q.coverBeingMade).not.toHaveBeenCalled();
    expect(made).toEqual([false]);
  });

  it('asks for the cover of a video found without one', async () => {
    q.fetchVideoPreview.mockResolvedValue(null);
    render(<Card video={VIDEO} />);
    await waitFor(() => expect(q.askForCover).toHaveBeenCalledExactlyOnceWith(VIDEO.url));
    expect(frames.at(-1)).toBe('-|false');
  });

  it('asks nobody when there is no video', async () => {
    render(<Card video={null} />);
    await act(async () => {});
    expect(frames.at(-1)).toBe('-|false');
    expect(q.fetchVideoPreview).not.toHaveBeenCalled();
    expect(q.askForCover).not.toHaveBeenCalled();
  });
});

// The map's sheet (owner, 9–10 Dec 2026): one entry a place and a reader.
describe('a place at a glance, kept per place and reader', () => {
  const ask = vi.mocked(fetchPlaceGlance);
  const DOM = { photos: [], photoCount: 10, visits: [], count: 2 };
  const frames: string[] = [];
  function Sheet({ slug, reader }: { slug: string | null; reader: string | null }) {
    const f = usePlaceGlance(slug, reader);
    frames.push(`${f.data?.photoCount ?? '-'}|${f.loading}`);
    return null;
  }
  beforeEach(async () => {
    forgetSharedFetches();
    ask.mockReset();
    frames.length = 0;
    for (const slug of ['dom', 'omu']) for (const who of [null, 'u1', 'u2']) await AsyncStorage.removeItem(cacheKey('glance', slug, who));
  });

  it('asks for the place, and a swipe back draws the last answer on its first frame', async () => {
    ask.mockResolvedValue(DOM);
    const first = render(<Sheet slug="dom" reader="u1" />);
    expect(frames[0]).toBe('-|true');
    await waitFor(() => expect(frames.at(-1)).toBe('10|false'));
    expect(ask).toHaveBeenCalledExactlyOnceWith('dom');
    first.unmount();

    frames.length = 0;
    ask.mockResolvedValue({ ...DOM, photoCount: 11 });
    render(<Sheet slug="dom" reader="u1" />);
    expect(frames[0]).toBe('10|false');
    await waitFor(() => expect(frames.at(-1)).toBe('11|false'));
  });

  it('asks nothing with no place — the sheet down', async () => {
    render(<Sheet slug={null} reader="u1" />);
    await act(async () => {});
    expect(frames.at(-1)).toBe('-|false');
    expect(ask).not.toHaveBeenCalled();
  });

  it('keeps one reader’s answer from the next, and one place’s from another', async () => {
    ask.mockResolvedValue(DOM);
    const first = render(<Sheet slug="dom" reader="u1" />);
    await waitFor(() => expect(frames.at(-1)).toBe('10|false'));
    first.unmount();
    for (const [slug, reader] of [['dom', 'u2'], ['dom', null], ['omu', 'u1']] as const) {
      frames.length = 0;
      const next = render(<Sheet slug={slug} reader={reader} />);
      expect(frames[0]).toBe('-|true');
      await waitFor(() => expect(frames.at(-1)).toBe('10|false'));
      next.unmount();
    }
  });

  // The owner's recording, 10 Dec 2026: a place was not drawn what was held for it.
  it('told not to ask, sends nothing and still answers with what is held — and hears of an answer when one lands', async () => {
    function Beside({ slug }: { slug: string }) {
      const f = usePlaceGlance(slug, 'u1', false);
      frames.push(`${f.data?.photoCount ?? '-'}|${f.loading}`);
      return null;
    }
    ask.mockResolvedValue(DOM);
    render(<Beside slug="dom" />);
    await act(async () => {});
    expect(frames.at(-1)).toBe('-|false');
    expect(ask).not.toHaveBeenCalled();
    // Somebody else asks: the reader beside is drawn the answer.
    render(<Sheet slug="dom" reader="u1" />);
    await waitFor(() => expect(frames.at(-1)).toBe('10|false'));
    expect(frames).toContain('10|false');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asked ahead, the place a swipe lands on is there on its first frame — and is not asked ahead twice', async () => {
    ask.mockResolvedValue(DOM);
    prefetchPlaceGlance('dom', 'u1');
    await waitFor(() => expect(ask).toHaveBeenCalledExactlyOnceWith('dom'));
    await act(async () => {});
    prefetchPlaceGlance('dom', 'u1');
    expect(ask).toHaveBeenCalledTimes(1);
    render(<Sheet slug="dom" reader="u1" />);
    expect(frames[0]).toBe('10|false');
  });
});
