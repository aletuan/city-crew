// The writes and reads in `lib/data/collections.ts`, pressed against the fake
// Supabase client rather than a database.
//
// Split out of the single `data.test.ts` when `data.ts` became a directory,
// and kept beside the module it exercises. What is worth pinning here is
// not "did it call Supabase" — it is the shape of what was sent: which
// columns a value goes into, which error code means "fine, carry on", and
// which column must *not* be in the payload.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as ReturnType<typeof import('../testing').fakeSupabase> | null }));
vi.mock('../supabase', async () => {
  const { fakeSupabase } = await import('../testing');
  h.fake = fakeSupabase();
  return { supabase: h.fake.client };
});

import {
  addPlaceToCollection, copyCollection, createCollection, deleteCollection, fetchCollections,
  fetchCollectionId, fetchLikeCounts, fetchMyCollections, fetchMyLikes, fetchSharedWithMe, likeCollection, removePlaceFromCollection,
  reorderCollection, setCollectionCover, setCollectionPublic, unlikeCollection, updateCollection,
} from './collections';

const dup = { message: 'duplicate key value violates unique constraint', code: '23505' };

const fake = () => h.fake!;
beforeEach(() => fake().reset());

describe('createCollection', () => {
  const input = { ownerId: 'u1', cityId: 'hanoi', title: '  Quán cà phê cũ  ', desc: '  yên tĩnh ' };

  it('writes the title into all three languages, trimmed, and stays private', async () => {
    const slug = await createCollection(input);

    const [call] = fake().log;
    expect(call.table).toBe('collections');
    expect(call.op).toBe('insert');
    expect(call.payload).toEqual({
      slug,
      city_id: 'hanoi',
      owner_id: 'u1',
      // The user's own words, in every column. We have no translation of
      // them, and an empty title in Japanese would be worse than English.
      title_en: 'Quán cà phê cũ', title_vi: 'Quán cà phê cũ', title_ja: 'Quán cà phê cũ',
      desc_en: 'yên tĩnh', desc_vi: 'yên tĩnh', desc_ja: 'yên tĩnh',
      // Private unless asked: `isPublic` was not given.
      is_public: false,
      // Made from scratch: no list it was copied from.
      copied_from: null,
      // And no cover chosen: it wears its first place.
      cover_photo_id: null,
      // Nothing about its chips: they are worked out from its places, and
      // the two columns that once held an owner's word on them are left
      // to their defaults (16 Nov 2026) — see `lib/collectionKinds`.
    });
    expect(slug).toMatch(/^quan-ca-phe-cu-[a-z0-9]{1,6}$/);
  });

  // Since 20 Nov 2026 a list may be made public from the start, when the
  // form says so; and only `true` makes it so.
  it('makes the list public only when asked', async () => {
    await createCollection({ ...input, isPublic: true });
    expect(fake().log[0].payload).toMatchObject({ is_public: true });
    fake().reset();
    await createCollection({ ...input, isPublic: false });
    expect(fake().log[0].payload).toMatchObject({ is_public: false });
  });

  it('stores a blank description as nothing rather than as an empty string', async () => {
    await createCollection({ ...input, desc: '   ' });
    expect(fake().log[0].payload).toMatchObject({ desc_en: null, desc_vi: null, desc_ja: null });
    fake().reset();
    await createCollection({ ownerId: 'u1', cityId: 'hanoi', title: 'x' });
    expect(fake().log[0].payload).toMatchObject({ desc_en: null });
  });

  // The suffix is random, so a collision is bad luck rather than a name
  // already taken. Retrying with the *same* slug would just collide again,
  // which is why the loop rebuilds it.
  it('retries a unique violation with a different slug', async () => {
    fake().replies({ error: dup }, { error: null });
    const slug = await createCollection(input);

    expect(fake().log).toHaveLength(2);
    const first = (fake().log[0].payload as { slug: string }).slug;
    expect(first).not.toBe(slug);
    expect(slug).toBe((fake().log[1].payload as { slug: string }).slug);
  });

  it('gives up after the second collision', async () => {
    fake().replies({ error: dup }, { error: dup });
    await expect(createCollection(input)).rejects.toThrow('duplicate key');
    expect(fake().log).toHaveLength(2);
  });

  // Anything that is not a collision will happen again on the retry, so
  // spending a second round trip on it only delays the message.
  it('does not retry any other failure', async () => {
    fake().replies({ error: { message: 'permission denied', code: '42P01' } });
    await expect(createCollection(input)).rejects.toThrow('permission denied');
    expect(fake().log).toHaveLength(1);
  });

  // A policy's refusal, for a row carrying the caller's own id, is the
  // daily cap — and it comes back as the name the form has words for,
  // not as the policy's own sentence.
  it('names the daily cap when a policy refuses', async () => {
    fake().replies({ error: { message: 'new row violates row-level security policy', code: '42501' } });
    await expect(createCollection(input)).rejects.toThrow('daily_limit');
    expect(fake().log).toHaveLength(1);
  });
});

describe('fetchCollectionId', () => {
  it('reads the one id the slug names', async () => {
    fake().replies({ data: { id: 'c9' }, error: null });
    expect(await fetchCollectionId('night-bar')).toBe('c9');
    const [call] = fake().log;
    expect([call.table, call.op, call.filters]).toEqual(['collections', 'select', [['slug', 'night-bar']]]);
    expect(call.single).toBe(true);
  });

  it('throws what the database said', async () => {
    fake().replies({ data: null, error: { message: 'no rows' } });
    await expect(fetchCollectionId('gone')).rejects.toThrow('no rows');
  });
});

describe('setCollectionCover', () => {
  it('writes the photograph alone, scoped to one slug', async () => {
    await setCollectionCover('quan-ca-phe-cu', 'ph-9');
    const [call] = fake().log;
    expect(call.payload).toEqual({ cover_photo_id: 'ph-9' });
    expect(call.filters).toEqual([['slug', 'quan-ca-phe-cu']]);
  });

  it('writes null for the first place\'s own', async () => {
    await setCollectionCover('quan-ca-phe-cu', null);
    expect(fake().log[0].payload).toEqual({ cover_photo_id: null });
  });

  it('throws what the database said', async () => {
    fake().replies({ error: { message: 'no such collection' } });
    await expect(setCollectionCover('gone', 'x')).rejects.toThrow('no such collection');
  });
});

describe('updateCollection', () => {
  it('renames all three columns and scopes the write to one slug', async () => {
    await updateCollection('quan-ca-phe-cu', { title: ' Mới ', desc: '' });

    const [call] = fake().log;
    expect(call.op).toBe('update');
    expect(call.payload).toEqual({
      title_en: 'Mới', title_vi: 'Mới', title_ja: 'Mới',
      desc_en: null, desc_vi: null, desc_ja: null,
    });
    // A rename leaves the cover alone: the form no longer holds it, and
    // writing null here would clear the one the page's camera chose.
    expect(call.payload).not.toHaveProperty('cover_photo_id');
    expect(call.filters).toEqual([['slug', 'quan-ca-phe-cu']]);
  });

  it('throws what the database said', async () => {
    fake().replies({ error: { message: 'no such collection' } });
    await expect(updateCollection('gone', { title: 'x' })).rejects.toThrow('no such collection');
  });
});

describe('setCollectionPublic', () => {
  // The one assertion in this file worth more than the rest of it. The
  // byline is stamped by a trigger from the owner's profile; a
  // `curator_handle` sent from a client is a client naming itself, which is
  // exactly what `20260815120000_publish_collections.sql` exists to stop.
  it('sends the boolean and nothing else', async () => {
    await setCollectionPublic('quan-ca-phe-cu', true);
    expect(fake().log[0].payload).toEqual({ is_public: true });
    expect(Object.keys(fake().log[0].payload as object)).toEqual(['is_public']);
  });

  it('takes a list back the same way', async () => {
    await setCollectionPublic('quan-ca-phe-cu', false);
    expect(fake().log[0].payload).toEqual({ is_public: false });
    expect(fake().log[0].filters).toEqual([['slug', 'quan-ca-phe-cu']]);
  });

  it('throws what the database said', async () => {
    fake().replies({ error: { message: 'not yours' } });
    await expect(setCollectionPublic('someone-elses', true)).rejects.toThrow('not yours');
  });
});

describe('deleteCollection', () => {
  it('deletes by slug and lets RLS decide whose it is', async () => {
    await deleteCollection('quan-ca-phe-cu');
    expect(fake().log[0]).toMatchObject({
      table: 'collections', op: 'delete', filters: [['slug', 'quan-ca-phe-cu']],
    });
  });

  it('throws what the database said', async () => {
    fake().replies({ error: { message: 'not yours' } });
    await expect(deleteCollection('someone-elses')).rejects.toThrow('not yours');
  });
});

describe('addPlaceToCollection', () => {
  // Both tables key on slug for the app and on id for the join table, so
  // the two lookups are unavoidable. They run together — one after the
  // other would double the wait on the commonest write in the app.
  const ids = () => fake().replies({ data: { id: 'c-id' } }, { data: { id: 'p-id' } });

  it('looks both ids up, then writes the join row', async () => {
    ids();
    await addPlaceToCollection('quan-ca-phe-cu', 'cong-caphe', 3);

    expect(fake().log.map((c) => c.table)).toEqual(['collections', 'places', 'collection_places']);
    expect(fake().log[0]).toMatchObject({ single: true, filters: [['slug', 'quan-ca-phe-cu']] });
    expect(fake().log[1]).toMatchObject({ single: true, filters: [['slug', 'cong-caphe']] });
    expect(fake().log[2].payload).toEqual({ collection_id: 'c-id', place_id: 'p-id', sort_order: 3 });
  });

  // A list of your own carries its id, and the sheet passes it: only the
  // place is looked up.
  it('asks only for the place when the list’s id is already known', async () => {
    fake().replies({ data: { id: 'p-id' } });
    await addPlaceToCollection('quan-ca-phe-cu', 'cong-caphe', 3, 'c-known');
    expect(fake().log.map((c) => c.table)).toEqual(['places', 'collection_places']);
    expect(fake().log[1].payload).toEqual({ collection_id: 'c-known', place_id: 'p-id', sort_order: 3 });
  });

  it('puts it first when the caller does not say where', async () => {
    ids();
    await addPlaceToCollection('quan-ca-phe-cu', 'cong-caphe');
    expect(fake().log[2].payload).toMatchObject({ sort_order: 0 });
  });

  // Already in the list is the state the caller wanted. Two taps racing
  // each other is not something to show an error for.
  it('is content when the place is already in the list', async () => {
    ids();
    fake().replies({ error: dup });
    await expect(addPlaceToCollection('quan-ca-phe-cu', 'cong-caphe')).resolves.toBeUndefined();
  });

  // The sheet only ever offers your own lists, so a policy saying no is
  // the daily cap, and is named as such.
  it('names the daily cap when a policy refuses', async () => {
    ids();
    fake().replies({ error: { message: 'new row violates row-level security policy', code: '42501' } });
    await expect(addPlaceToCollection('quan-ca-phe-cu', 'cong-caphe')).rejects.toThrow('daily_limit');
  });

  it('throws on any other refusal', async () => {
    ids();
    fake().replies({ error: { message: 'connection reset', code: '08006' } });
    await expect(addPlaceToCollection('quan-ca-phe-cu', 'cong-caphe')).rejects.toThrow('connection reset');
  });

  // A missing slug fails at the lookup, before anything is written. Each
  // side has to be reported on its own — "collection not found" and "place
  // not found" send the reader to different places.
  it('stops at a collection that does not exist', async () => {
    fake().replies({ error: { message: 'no rows' } }, { data: { id: 'p-id' } });
    await expect(addPlaceToCollection('gone', 'cong-caphe')).rejects.toThrow('no rows');
    expect(fake().log).toHaveLength(2);
  });

  it('stops at a place that does not exist', async () => {
    fake().replies({ data: { id: 'c-id' } }, { error: { message: 'no place' } });
    await expect(addPlaceToCollection('quan-ca-phe-cu', 'gone')).rejects.toThrow('no place');
    expect(fake().log).toHaveLength(2);
  });
});

describe('removePlaceFromCollection', () => {
  it('deletes the one join row, by both ids', async () => {
    fake().replies({ data: { id: 'c-id' } }, { data: { id: 'p-id' } });
    await removePlaceFromCollection('quan-ca-phe-cu', 'cong-caphe');

    expect(fake().log[2]).toMatchObject({
      table: 'collection_places',
      op: 'delete',
      filters: [['collection_id', 'c-id'], ['place_id', 'p-id']],
    });
  });

  it('asks only for the place when the list’s id is already known', async () => {
    fake().replies({ data: { id: 'p-id' } });
    await removePlaceFromCollection('quan-ca-phe-cu', 'cong-caphe', 'c-known');
    expect(fake().log.map((c) => c.table)).toEqual(['places', 'collection_places']);
    expect(fake().log[1]).toMatchObject({ op: 'delete', filters: [['collection_id', 'c-known'], ['place_id', 'p-id']] });
  });

  // Unlike adding, there is no code to forgive here: a removal that failed
  // left the place in the list, and the screen has already taken it out.
  it('throws what the database said', async () => {
    fake().replies({ data: { id: 'c-id' } }, { data: { id: 'p-id' } }, { error: { message: 'not yours' } });
    await expect(removePlaceFromCollection('quan-ca-phe-cu', 'cong-caphe')).rejects.toThrow('not yours');
  });
});

// ── preferences and history ──────────────────────────────────────────
//
// Two tables nothing else in this file touches, and the reason they are
// worth pinning here is the same as everything above: the rule is invisible
// at the call site. A missing preferences row is not an error, an event
// nobody opted into must not be written, and "opened and not saved" is a
// verdict over a sequence rather than a row you can look up.

const embedded = (slug: string, cps: { sort_order: number; places: unknown }[]) => ({
  id: `c-${slug}`, slug, is_public: true, collection_places: cps,
});

// The members' photographs are reached through the list, and every call
// that shapes them names this path; the rest are the list's own.
const MEMBER_PHOTOS = 'collection_places.places.place_photos';
type Call = [string, unknown];
const onMembers = (calls: unknown[][] | undefined) =>
  (calls as Call[] | undefined)?.filter(([k, o]) => k.startsWith(MEMBER_PHOTOS)
    || (o as { referencedTable?: string } | undefined)?.referencedTable === MEMBER_PHOTOS);
const onLists = (calls: unknown[][] | undefined) => {
  const mine = onMembers(calls) ?? [];
  return calls?.filter((c) => !mine.includes(c as Call));
};
// One photograph a member, the one `coverOf` would draw — the same
// shaping the catalog's places get (`oneCover`).
const ONE_COVER = {
  filters: [[`${MEMBER_PHOTOS}.is_hidden`, false]],
  orders: [
    ['is_cover', { referencedTable: MEMBER_PHOTOS, ascending: false }],
    ['sort_order', { referencedTable: MEMBER_PHOTOS, ascending: true }],
    ['id', { referencedTable: MEMBER_PHOTOS, ascending: true }],
  ],
  embedLimits: { [MEMBER_PHOTOS]: 1 },
};

describe('fetchCollections', () => {
  it('asks for public lists only, newest first with the desk’s order as tie-break', async () => {
    fake().replies({ data: [embedded('coffee', [])] });
    await fetchCollections('hanoi');

    const [q] = fake().log;
    expect(q.table).toBe('collections');
    expect(onLists(q.filters)).toEqual([['is_public', true]]);
    // Time leads because a list published this morning is the reason to
    // open the tab. `sort_order` decides only the editorial rows, which all
    // share one timestamp and would otherwise come back in no order at all.
    expect(onLists(q.orders)).toEqual([
      ['created_at', { ascending: false }],
      ['sort_order', { nullsFirst: false }],
    ]);
  });

  // The members' photographs were over half of what the shelf downloaded
  // (owner, 30 Oct 2026); a card draws one.
  it('carries one photograph a member — the one coverOf would draw', async () => {
    fake().replies({ data: [] });
    await fetchCollections('hanoi');
    const [q] = fake().log;
    expect(onMembers(q.filters)).toEqual(ONE_COVER.filters);
    expect(onMembers(q.orders)).toEqual(ONE_COVER.orders);
    expect(q.embedLimits).toEqual(ONE_COVER.embedLimits);
    // Every list still: the cap is on the photographs, not the rows.
    expect(q.limit).toBeUndefined();
  });

  // Nobody is excluded, the reader included.
  //
  // This query used to leave out the reader's own published lists, so that
  // the Collections tab — which shows your library and the community's
  // side by side — would not print one list twice. The cost was paid on
  // every other screen: Explore's shelf and Search have one shelf each and
  // no library beside it, so a list you published yourself was simply
  // missing from both, on your own device, for you alone. Publishing that
  // the publisher cannot see reads as publishing that did not work.
  //
  // So the query answers the question it is named for — every public list
  // — and the one screen with two shelves does its own dedupe. See
  // `CollectionsScreen`.
  it('leaves nobody out: a public list is public to its owner too', async () => {
    fake().replies({ data: [] });
    await fetchCollections('hanoi');
    expect(fake().log[0].or).toBeUndefined();
    expect(onLists(fake().log[0].filters)).toEqual([['is_public', true]]);
  });

  it('is not filtered by city — a list appears in every city it reaches', async () => {
    fake().replies({ data: [] });
    await fetchCollections('hanoi');
    expect(fake().log[0].filters.map(([k]) => k)).not.toContain('city_id');
  });

  it('falls back to the pre-ownership shape on a database that lacks owner_id', async () => {
    fake().replies(
      { error: { message: 'column collections.owner_id does not exist' } },
      { data: [{ slug: 'coffee' }] },
    );
    const out = await fetchCollections('hanoi');
    expect(out.map((c) => c.slug)).toEqual(['coffee']);

    const [, legacy] = fake().log;
    // That migration brought `created_at` too, so the fallback can order by
    // neither — and it filters by city, because every row on a database that
    // old is editorial and stamped with one.
    expect(legacy.filters).toEqual([['is_public', true], ['city_id', 'hanoi']]);
    expect(legacy.order).toEqual(['sort_order']);
    expect(String(legacy.payload)).not.toContain('owner_id');
    // Its members are slugs, with no photographs to shape — and a filter
    // on an embed the select does not name is a refused query.
    expect(legacy.embedLimits).toBeUndefined();
  });

  it('throws when even the fallback fails', async () => {
    fake().replies(
      { error: { message: 'column collections.owner_id does not exist' } },
      { error: { message: 'relation does not exist' } },
    );
    await expect(fetchCollections('hanoi')).rejects.toThrow('relation does not exist');
  });

  it('answers empty rather than null on the fallback path', async () => {
    fake().replies(
      { error: { message: 'column collections.owner_id does not exist' } },
      { data: null },
    );
    expect(await fetchCollections('hanoi')).toEqual([]);
  });

  it('throws on a failure it has no fallback for', async () => {
    fake().replies({ error: { message: 'permission denied' } });
    await expect(fetchCollections('hanoi')).rejects.toThrow('permission denied');
    expect(fake().log).toHaveLength(1);
  });
});

// `withMembers` has no export of its own; it is what both read paths hand
// their rows through, and these are its rules.
describe('the members a read builds', () => {
  it('orders them by sort_order, which PostgREST cannot ask an embed for', async () => {
    fake().replies({
      data: [embedded('coffee', [
        { sort_order: 2, places: { slug: 'c' } },
        { sort_order: 0, places: { slug: 'a' } },
        { sort_order: 1, places: { slug: 'b' } },
      ])],
    });
    const [c] = await fetchCollections('hanoi');
    expect(c.members?.map((p) => p.slug)).toEqual(['a', 'b', 'c']);
  });

  // A row RLS declined to hand over arrives as a null embed. It is dropped
  // from `members` — a list of four with one unpublished shows three, not
  // three and a hole.
  it('drops a member the database refused to return', async () => {
    fake().replies({
      data: [embedded('coffee', [
        { sort_order: 0, places: { slug: 'a' } },
        { sort_order: 1, places: null },
      ])],
    });
    const [c] = await fetchCollections('hanoi');
    expect(c.members?.map((p) => p.slug)).toEqual(['a']);
    // But it stays in `collection_places`, as a null, so `holds()` and the
    // counts see the same list whichever query produced the row.
    expect(c.collection_places).toEqual([
      { sort_order: 0, places: { slug: 'a' } },
      { sort_order: 1, places: null },
    ]);
  });

  it('narrows collection_places to slugs whatever the embed carried', async () => {
    fake().replies({
      data: [embedded('coffee', [
        { sort_order: 0, places: { slug: 'a', name_en: 'A', lat: 1 } },
      ])],
    });
    const [c] = await fetchCollections('hanoi');
    expect(c.collection_places).toEqual([{ sort_order: 0, places: { slug: 'a' } }]);
  });

  it('reads no rows at all as no lists', async () => {
    // The `data ?? []` that `withMembers` opens with: a query that came back
    // with nothing has to leave the shelf empty rather than throwing on the
    // way to drawing it.
    fake().replies({ data: null });
    expect(await fetchCollections('hanoi')).toEqual([]);
  });

  it('reads a list with no members at all as an empty one', async () => {
    fake().replies({ data: [{ id: 'c-1', slug: 'empty', collection_places: null }] });
    const [c] = await fetchCollections('hanoi');
    expect(c.members).toEqual([]);
  });
});

describe('fetchMyCollections', () => {
  it('reads this owner’s lists, newest first', async () => {
    fake().replies({ data: [embedded('mine', [])] });
    expect(await fetchMyCollections('u1')).toHaveLength(1);

    const [q] = fake().log;
    expect(onLists(q.filters)).toEqual([['owner_id', 'u1']]);
    expect(onLists(q.orders)).toEqual([['created_at', { ascending: false }]]);
  });

  it('carries one photograph a member, as the public lists do', async () => {
    fake().replies({ data: [] });
    await fetchMyCollections('u1');
    const [q] = fake().log;
    expect(onMembers(q.filters)).toEqual(ONE_COVER.filters);
    expect(onMembers(q.orders)).toEqual(ONE_COVER.orders);
    expect(q.embedLimits).toEqual(ONE_COVER.embedLimits);
  });

  // Not filtered by city and not filtered by published: a list made in
  // Hanoi still shows while the app is looking at Saigon, and a draft is
  // still yours.
  it('filters by neither city nor is_public', async () => {
    fake().replies({ data: [] });
    await fetchMyCollections('u1');
    const cols = fake().log[0].filters.map(([k]) => k);
    expect(cols).not.toContain('city_id');
    expect(cols).not.toContain('is_public');
  });

  // The list's own stamp, not a member's: the card prints it as the
  // list's age (13 Nov 2026). Read off the columns before the first embed.
  it('asks for when each list was made, and a list lent to you carries it too', async () => {
    fake().replies({ data: [] });
    await fetchMyCollections('u1');
    fake().replies({ data: [] });
    await fetchSharedWithMe('u1');
    const reads = fake().log.filter((l) => l.table === 'collections');
    expect(reads).toHaveLength(2);
    for (const q of reads) {
      expect(String(q.payload).split('(')[0].split(',').map((c) => c.trim())).toContain('created_at');
    }
  });

  it('throws when the read failed', async () => {
    fake().replies({ error: { message: 'timeout' } });
    await expect(fetchMyCollections('u1')).rejects.toThrow('timeout');
  });
});

describe('fetchSharedWithMe', () => {
  /** A friend's private list, as the share embed returns it. */
  const sharedRow = (slug: string, owner: string, at: string, over: object = {}) => ({
    ...embedded(slug, []), is_public: false, owner_id: owner, curator_handle: null,
    collection_shares: [{ created_at: at }], ...over,
  });

  // The reader's own share, named in the query: RLS shows an owner the
  // shares on their own lists too, and without the filter they would come
  // back to their owner as "shared with you".
  it('reads only the lists shared with this reader, through the share', async () => {
    fake().replies({ data: [] });
    await fetchSharedWithMe('u1');
    const [q] = fake().log;
    expect(q.table).toBe('collections');
    expect(String(q.payload)).toContain('collection_shares!inner(created_at)');
    // And nothing else: not public-only (a shared list is private), and
    // not one city (a list is not bound to the city it was made in).
    expect(onLists(q.filters)).toEqual([['collection_shares.user_id', 'u1']]);
  });

  it('carries one photograph a member, as your own lists do', async () => {
    fake().replies({ data: [] });
    await fetchSharedWithMe('u1');
    const [q] = fake().log;
    expect(onMembers(q.filters)).toEqual(ONE_COVER.filters);
    expect(onMembers(q.orders)).toEqual(ONE_COVER.orders);
    expect(q.embedLimits).toEqual(ONE_COVER.embedLimits);
  });

  it('asks for nobody’s profile when nothing is shared', async () => {
    fake().replies({ data: null });
    expect(await fetchSharedWithMe('u1')).toEqual([]);
    expect(fake().log).toHaveLength(1);
  });

  it('puts the newest share first, whatever order the lists come back in', async () => {
    fake().replies(
      { data: [
        sharedRow('old', 'f1', '2026-11-01T08:00:00+00:00'),
        sharedRow('new', 'f2', '2026-11-12T08:00:00+00:00'),
        sharedRow('mid', 'f1', '2026-11-05T08:00:00+00:00'),
      ] },
      { data: [] },
    );
    expect((await fetchSharedWithMe('u1')).map((c) => c.slug)).toEqual(['new', 'mid', 'old']);
  });

  // A private list has no byline (`stamp_curator`), and the friend it was
  // shared with is the one reader who needs to know whose it is.
  it('names each owner by today’s handle, asking once per owner', async () => {
    fake().replies(
      { data: [
        sharedRow('a', 'f1', '2026-11-03T00:00:00Z'),
        sharedRow('b', 'f1', '2026-11-02T00:00:00Z'),
        sharedRow('c', 'f2', '2026-11-01T00:00:00Z'),
      ] },
      { data: [
        { id: 'f1', handle: 'lan', full_name: 'Lan', avatar_url: '' },
        { id: 'f2', handle: 'minh', full_name: 'Minh', avatar_url: '' },
      ] },
    );
    const lists = await fetchSharedWithMe('u1');
    expect(lists.map((c) => c.curator_handle)).toEqual(['lan', 'lan', 'minh']);
    const profiles = fake().log[1];
    expect(profiles.table).toBe('profiles');
    expect(profiles.filters).toEqual([['id', ['f1', 'f2']]]);
  });

  it('keeps the byline of a list that is public as well as shared, and none for an owner with no profile', async () => {
    fake().replies(
      { data: [
        sharedRow('public-too', 'f1', '2026-11-03T00:00:00Z', { is_public: true, curator_handle: 'stamped' }),
        sharedRow('nobody', 'f2', '2026-11-02T00:00:00Z'),
      ] },
      { data: [{ id: 'f1', handle: 'renamed', full_name: '', avatar_url: '' }] },
    );
    expect((await fetchSharedWithMe('u1')).map((c) => c.curator_handle)).toEqual(['stamped', null]);
  });

  it('hands back members in order and no share rows', async () => {
    fake().replies(
      { data: [sharedRow('x', 'f1', '2026-11-03T00:00:00Z', {
        collection_places: [
          { sort_order: 1, places: { slug: 'second' } },
          { sort_order: 0, places: { slug: 'first' } },
        ],
      })] },
      { data: [] },
    );
    const [list] = await fetchSharedWithMe('u1');
    expect(list.members?.map((p) => p.slug)).toEqual(['first', 'second']);
    expect(list).not.toHaveProperty('collection_shares');
  });

  it('throws when either read failed', async () => {
    fake().replies({ error: { message: 'timeout' } });
    await expect(fetchSharedWithMe('u1')).rejects.toThrow('timeout');
    fake().replies({ data: [sharedRow('x', 'f1', '2026-11-03T00:00:00Z')] }, { error: { message: 'profiles down' } });
    await expect(fetchSharedWithMe('u1')).rejects.toThrow('profiles down');
  });
});

describe('fetchLikeCounts', () => {
  // Through a Postgres function rather than a select on the likes table,
  // and that is the privacy boundary rather than a convenience: anyone may
  // learn a list has forty likes, nobody may learn who the forty are.
  it('takes the totals from a function and the slugs from the table', async () => {
    fake().replies(
      { data: [{ collection_id: 'c-1', likes: 4, others: 3 }, { collection_id: 'c-2', likes: 1, others: 1 }] },
      { data: [{ id: 'c-1', slug: 'coffee' }, { id: 'c-2', slug: 'views' }] },
    );
    // Every like on the heart; everybody's but the owner's for the shelf.
    expect(await fetchLikeCounts()).toEqual({
      shown: { coffee: 4, views: 1 },
      ranked: { coffee: 3, views: 1 },
    });

    const [rpc, table] = fake().log;
    expect(rpc).toMatchObject({ op: 'rpc', fn: 'collection_like_counts' });
    expect(table).toMatchObject({ table: 'collections' });
    // Every list the reader can see, not only public ones (13 Nov 2026):
    // the function counts your own and your shared lists too, and a
    // public-only lookup could not name them.
    expect(table.filters).toEqual([]);
  });

  // A server still on the old function returns no `others`. The total is
  // what ranked the shelf there, so it ranks it here too.
  it('ranks by the total where the server has no ranking figure yet', async () => {
    fake().replies(
      { data: [{ collection_id: 'c-1', likes: 4 }] },
      { data: [{ id: 'c-1', slug: 'coffee' }] },
    );
    expect(await fetchLikeCounts()).toEqual({ shown: { coffee: 4 }, ranked: { coffee: 4 } });
  });

  it('drops a count whose collection it cannot name', async () => {
    fake().replies(
      { data: [{ collection_id: 'gone', likes: 9 }] },
      { data: [{ id: 'c-1', slug: 'coffee' }] },
    );
    expect(await fetchLikeCounts()).toEqual({ shown: {}, ranked: {} });
  });

  // Either side failing throws. Empty maps are the hook's fallback
  // before a first answer; answered here, a failed refresh wiped every
  // tally a shelf already had.
  it('throws when the function failed', async () => {
    fake().replies({ error: { message: 'no such function' } }, { data: [] });
    await expect(fetchLikeCounts()).rejects.toThrow('no such function');
  });

  it('throws when the slug lookup failed', async () => {
    fake().replies({ data: [] }, { error: { message: 'timeout' } });
    await expect(fetchLikeCounts()).rejects.toThrow('timeout');
  });

  it('answers an empty map when either side returned nothing', async () => {
    fake().replies({ data: null }, { data: [] });
    expect(await fetchLikeCounts()).toEqual({ shown: {}, ranked: {} });
    fake().reset();
    fake().replies({ data: [] }, { data: null });
    expect(await fetchLikeCounts()).toEqual({ shown: {}, ranked: {} });
  });
});

describe('fetchMyLikes', () => {
  it('reads the reader’s own rows, which is all RLS would return anyway', async () => {
    fake().replies({ data: [{ collection_id: 'c-1' }, { collection_id: 'c-2' }] });
    expect(await fetchMyLikes('u1')).toEqual(['c-1', 'c-2']);

    const [q] = fake().log;
    expect(q.table).toBe('collection_likes');
    expect(q.filters).toEqual([['user_id', 'u1']]);
  });

  // Answered empty, a failure emptied every heart and was cached so.
  it('throws when the read failed', async () => {
    fake().replies({ error: { message: 'timeout' } });
    await expect(fetchMyLikes('u1')).rejects.toThrow('timeout');
  });

  it('answers empty when there is no data', async () => {
    fake().replies({ data: null });
    expect(await fetchMyLikes('u1')).toEqual([]);
  });
});

describe('likeCollection', () => {
  it('reports that the state changed', async () => {
    fake().replies({ error: null });
    expect(await likeCollection('c-1', 'u1')).toBe(true);

    const [q] = fake().log;
    expect(q).toMatchObject({ table: 'collection_likes', op: 'insert' });
    expect(q.payload).toEqual({ collection_id: 'c-1', user_id: 'u1' });
  });

  // The insert can legitimately fail and the caller must not treat it as
  // breakage: the policy refuses a like on your own list and the primary key
  // refuses a second from the same person. Both are the rules working — what
  // the caller needs back is only whether to refetch.
  it('reports no change rather than throwing when the rules refused it', async () => {
    fake().replies({ error: { message: 'duplicate key value', code: '23505' } });
    expect(await likeCollection('c-1', 'u1')).toBe(false);
    fake().replies({ error: { message: 'new row violates row-level security policy', code: '42501' } });
    expect(await likeCollection('c-1', 'u1')).toBe(false);
  });

  // Anything else is not the rules working. It used to read as a refused
  // duplicate, and the heart sprang back with nothing said anywhere.
  it('throws any other failure', async () => {
    fake().replies({ error: { message: 'Failed to fetch' } });
    await expect(likeCollection('c-1', 'u1')).rejects.toThrow('Failed to fetch');
  });
});

describe('unlikeCollection', () => {
  it('deletes the reader’s own row, both ends named', async () => {
    fake().replies({ error: null });
    await expect(unlikeCollection('c-1', 'u1')).resolves.toBeUndefined();

    const [q] = fake().log;
    expect(q).toMatchObject({ table: 'collection_likes', op: 'delete' });
    expect(q.filters).toEqual([['collection_id', 'c-1'], ['user_id', 'u1']]);
  });

  // A delete has no refusal that is the rules working: RLS filters a row
  // that is not yours to nothing. So any error is a failure.
  it('throws when the delete failed', async () => {
    fake().replies({ error: { message: 'Failed to fetch' } });
    await expect(unlikeCollection('c-1', 'u1')).rejects.toThrow('Failed to fetch');
  });
});

describe('copyCollection', () => {
  const input = {
    ownerId: 'u1', cityId: 'hanoi', title: 'Borrowed', placeSlugs: ['a', 'b'],
  };

  // The picture the reader pressed copy on (owner, 30 Nov 2026): on the
  // row from its first write, so there is no second one to fail.
  it('carries the cover the original’s owner chose, in the one write that makes the list', async () => {
    fake().replies({ error: null }, { data: { id: 'c-1' } }, { data: [{ id: 'p-a', slug: 'a' }, { id: 'p-b', slug: 'b' }] }, { error: null });
    await copyCollection({ ...input, copiedFrom: 'c-src', coverPhotoId: 'ph-9' });
    expect((fake().log[0].payload as { cover_photo_id: string | null }).cover_photo_id).toBe('ph-9');
    expect(fake().log.filter((c) => c.table === 'collections' && c.op === 'update')).toEqual([]);
  });

  it('makes the list, then fills it in the order it was given', async () => {
    fake().replies(
      { error: null },                                                 // createCollection
      { data: { id: 'c-1' } },                                         // the new list's id
      { data: [{ id: 'p-a', slug: 'a' }, { id: 'p-b', slug: 'b' }] },  // the places
      { error: null },                                                 // the members
    );
    expect(await copyCollection({ ...input, copiedFrom: 'c-src' })).toMatch(/^borrowed-[a-z0-9]{6}$/);

    // The copy remembers its original on the row itself — that is what
    // lets `copies_of_mine` tell the curator (7 Oct 2026).
    expect(fake().log[0]).toMatchObject({ table: 'collections', op: 'insert' });
    expect((fake().log[0].payload as { copied_from: string | null }).copied_from).toBe('c-src');
    // No cover named, none written: the copy wears its first place.
    expect((fake().log[0].payload as { cover_photo_id: string | null }).cover_photo_id).toBeNull();
    // Nothing of the original's chips rides along: a copy's are worked
    // out from the places it took, as every list's are.
    expect(fake().log[0].payload).not.toHaveProperty('kinds_hidden');
    expect(fake().log[0].payload).not.toHaveProperty('kinds_added');

    const insert = fake().log[3];
    expect(insert).toMatchObject({ table: 'collection_places', op: 'insert' });
    expect(insert.payload).toEqual([
      { collection_id: 'c-1', place_id: 'p-a', sort_order: 0 },
      { collection_id: 'c-1', place_id: 'p-b', sort_order: 1 },
    ]);
  });

  it('stops at the empty list when there is nothing to copy', async () => {
    fake().replies({ error: null });
    expect(await copyCollection({ ...input, placeSlugs: [] })).toMatch(/^borrowed-[a-z0-9]{6}$/);
    expect(fake().log).toHaveLength(1);
  });

  // The list was just made under the caller's own id, so the one policy
  // that can refuse filling it is the daily cap on saves.
  it('names the daily cap when filling the list is refused', async () => {
    fake().replies(
      { error: null },
      { data: { id: 'c-1' } },
      { data: [{ id: 'p-a', slug: 'a' }, { id: 'p-b', slug: 'b' }] },
      { error: { message: 'new row violates row-level security policy', code: '42501' } },
    );
    await expect(copyCollection(input)).rejects.toThrow('daily_limit');
  });

  it('throws any other refusal of the members as it came', async () => {
    fake().replies(
      { error: null },
      { data: { id: 'c-1' } },
      { data: [{ id: 'p-a', slug: 'a' }] },
      { error: { message: 'connection reset', code: '08006' } },
    );
    await expect(copyCollection(input)).rejects.toThrow('connection reset');
  });

  // A place the catalog has stopped holding is dropped rather than failing
  // the copy — the same choice `saveTrip` makes about its stops.
  it('drops a place the catalog no longer holds', async () => {
    fake().replies(
      { error: null },
      { data: { id: 'c-1' } },
      { data: [{ id: 'p-a', slug: 'a' }] },
      { error: null },
    );
    await copyCollection(input);
    expect(fake().log[3].payload).toEqual([
      { collection_id: 'c-1', place_id: 'p-a', sort_order: 0 },
    ]);
  });

  it('writes no members at all when none of them survived', async () => {
    fake().replies(
      { error: null },
      { data: { id: 'c-1' } },
      { data: [] },
    );
    expect(await copyCollection(input)).toMatch(/^borrowed-[a-z0-9]{6}$/);
    expect(fake().log).toHaveLength(3);
  });

  it('throws when the new list cannot be found again', async () => {
    fake().replies(
      { error: null },
      { error: { message: 'gone' } },
      { data: [] },
    );
    await expect(copyCollection(input)).rejects.toThrow('gone');
  });

  it('throws when the place lookup failed', async () => {
    fake().replies(
      { error: null },
      { data: { id: 'c-1' } },
      { error: { message: 'timeout' } },
    );
    await expect(copyCollection(input)).rejects.toThrow('timeout');
  });

  it('throws when the members were refused', async () => {
    fake().replies(
      { error: null },
      { data: { id: 'c-1' } },
      { data: [{ id: 'p-a', slug: 'a' }] },
      { error: { message: 'refused' } },
    );
    await expect(copyCollection(input)).rejects.toThrow('refused');
  });
});

describe('reorderCollection', () => {
  // One call, the whole sequence. The per-row updates it replaced matched
  // nothing for an owner — there is no owner update policy — and reported
  // success; the function writes in one statement and refuses out loud.
  it('asks reorder_collection once, with the list and the order', async () => {
    fake().replies({ error: null });
    await reorderCollection('coffee', ['b', 'a']);
    expect(fake().log).toHaveLength(1);
    expect(fake().log[0]).toMatchObject({
      op: 'rpc', fn: 'reorder_collection',
      payload: { collection_slug: 'coffee', place_slugs: ['b', 'a'] },
    });
  });

  it('throws what the database said when it refuses', async () => {
    fake().replies({ error: { message: 'not yours to reorder', code: '42501' } });
    await expect(reorderCollection('coffee', ['a'])).rejects.toThrow('not yours to reorder');
  });
});
