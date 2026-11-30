// Lists — the desk's public shelf and the reader's own — and everything a
// tap can do to one.
//
// The biggest module here, and deliberately one: a collection's reads and
// its writes share the column sets, the slug rules and the two-table
// membership join, and splitting reads from writes would leave both halves
// reaching across for the same three constants.

import { supabase } from '../supabase';
import { DAILY_LIMIT, refusedByPolicy } from '../quota';
import type { Collection, Place } from '../types';
import { slugify } from '../place';
import { oneCover, PLACE_COLS } from './places';
import { fetchProfilesById } from './people';

/**
 * A public list and everything in it.
 *
 * Whole place rows rather than slugs, and no city in the query — the two
 * halves of the same decision. A collection is stamped with the city it
 * was made in, but its contents are not bound by that stamp: a list made
 * in Hanoi can hold a place in Saigon, and until now that place was
 * silently dropped for everyone. `our-culture-uerras` is the live case:
 * two members, one in each city. Its owner saw both, a Hanoi reader saw
 * one and was told nothing, a Saigon reader saw no list at all.
 *
 * So the city stops deciding what a list contains and only decides
 * whether it appears — which it does in every city it has a place in.
 * That question is asked in `touchesCity`, over these embedded rows.
 *
 * It costs more than the slug embed did: every public list arrives with
 * its places, rather than one city's worth of ids — each with its cover
 * alone since 30 Oct 2026 (see the query). If that stops being cheap, the
 * next lever is a narrower column set for embedded members — the shelf
 * needs a name, a photo and a vibe, not opening hours — not a return to
 * truncating by city.
 */
// `id`, `created_at` and `sort_order` ride along for the shelf's ordering
// and for liking — see `lib/likes.ts`. `slug` is still the key everything
// user-facing uses. `created_at` is also shown since 13 Nov 2026, as a
// list's age under its owner's handle — on owned lists only, because on
// the editorial rows it is the instant the column arrived (see the
// ordering below).
//
// `is_public` is selected rather than inferred, and that is a bug fixed
// rather than a preference. The public query filters on it and used not
// to fetch it, so every row it returned came back with the field
// `undefined` — true of the rows, absent from the objects. Nothing read
// it until the like button did, and then the control that only appears
// on a public list never appeared at all.
const COLLECTION_COLS = (withOwner: boolean) =>
  `id, slug, is_public, created_at, sort_order, title_en, title_vi, title_ja, desc_en, desc_vi, desc_ja, curator_handle${withOwner ? ', owner_id, city_id' : ''}, collection_places(sort_order, places(${withOwner ? PLACE_COLS(true) : 'slug'})), cover:place_photos!collections_cover_photo_id_fkey(id, photo_uri, place:places(slug))`;

/** A member's photographs, as the embed is reached from a list. */
const MEMBER_PHOTOS = 'collection_places.places.place_photos';

export async function fetchCollections(cityId: string): Promise<Collection[]> {
  const run = (withOwner: boolean) => {
    const q = supabase
      .from('collections')
      .select(COLLECTION_COLS(withOwner))
      .eq('is_public', true);
    // Every public list, and it takes no reader — which it used to.
    //
    // This query once excluded the reader's own rows, so that the
    // Collections tab, which shows your library and the community's side
    // by side, would not print one list twice. The dedupe was right; the
    // place was not. Explore's shelf and Search draw from this query and
    // have no library beside them, so the exclusion did not dedupe there,
    // it deleted: a list you published yourself was missing from the
    // front door and unfindable by name, on your own device, for you
    // alone. Every other reader saw it. Publishing that the publisher
    // cannot see reads as publishing that failed — which is how it was
    // reported.
    //
    // So the question this asks is the one its name makes: every list
    // that is public. The screen with two shelves does its own dedupe,
    // where it can see both. See `CollectionsScreen`.
    //
    // `owner_id` and `created_at` arrived in the same migration, so the
    // fallback below cannot mention either — it exists precisely for a
    // database that has neither. It keeps the city filter too: a database
    // that old has no owned lists, so every row in it is editorial and
    // stamped with the city it belongs to.
    if (!withOwner) return q.eq('city_id', cityId).order('sort_order');
    // Newest first, with the desk's sequence as the tie-break.
    //
    // Time leads because a list published this morning is the reason to
    // open the tab, and it used to arrive last: `sort_order` came first
    // and owned rows have none, so every published list sank beneath
    // fifteen editorial ones.
    //
    // `sort_order` second is not a hedge. Every editorial row shares one
    // timestamp — the instant `created_at` was added with a default, not
    // a date anybody chose — so ordering them by time is ordering them by
    // nothing, and Postgres is free to return that nothing differently
    // each call. The tie-break decides exactly the rows where the clock
    // has no answer, and the desk's order is the answer it has.
    // And one photograph a member (owner, 30 Oct 2026), as the catalog
    // carries since #1221: a list's places are drawn as cards, and a card
    // draws its cover. Measured against the project that morning, the 33
    // public lists came to 1,256,347 characters, 657,081 of them their
    // members' photographs; one apiece brings the whole to 703,167. The
    // screens that page through a member's photographs ask for them
    // (`fetchPlacePhotos`).
    return oneCover(
      q.order('created_at', { ascending: false }).order('sort_order', { nullsFirst: false }),
      MEMBER_PHOTOS,
    );
  };

  const { data, error } = await run(true);
  // A build can reach a database that has not run the user-collections
  // migration yet. Drop the column and retry rather than breaking the tab —
  // every row there is editorial until the migration lands anyway.
  if (error && error.message.includes('owner_id')) {
    const legacy = await run(false);
    if (legacy.error) throw new Error(legacy.error.message);
    // Slug embeds on that path, so these rows carry no members and
    // `membersOf` resolves them against the catalog, as it always did.
    return (legacy.data ?? []) as unknown as Collection[];
  }
  if (error) throw new Error(error.message);
  return withMembers(data);
}

/**
 * A row whose places arrived embedded, put into the shape the app reads.
 *
 * `members` is what the screens render — in order, with the rows the
 * database refused to hand over already gone. `collection_places` is kept
 * beside it in the slug-only shape, so `holds()` and the counts never
 * have to know which query produced the row.
 */
type EmbeddedRow = Omit<Collection, 'collection_places' | 'members'> & {
  collection_places: { sort_order: number; places: Place | null }[];
};

function withMembers(data: unknown): Collection[] {
  return ((data ?? []) as EmbeddedRow[]).map((row) => {
    const cps = [...(row.collection_places ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    return {
      ...row,
      members: cps.map((cp) => cp.places).filter((p): p is Place => !!p),
      collection_places: cps.map((cp) => ({
        sort_order: cp.sort_order,
        places: cp.places ? { slug: cp.places.slug } : null,
      })),
    };
  });
}

/**
 * Every list this user owns, with its places inside it.
 *
 * Not filtered by city and embedding whole place rows — so a list made in
 * Hanoi still counts, still shows a cover and still opens while the app
 * is looking at Saigon. The public query now does both of those too; the
 * only difference left is which rows it asks for, and that your own show
 * whether they are published or not.
 */
// `created_at` for the list's age on its card (13 Nov 2026,
// `CollectionDetailScreen`'s byline): every row here has an owner, so the
// stamp is when somebody made it.
const MY_COLLECTION_COLS =
  `id, slug, created_at, title_en, title_vi, title_ja, desc_en, desc_vi, desc_ja, curator_handle, owner_id, city_id, is_public, copied_from, cover:place_photos!collections_cover_photo_id_fkey(id, photo_uri, place:places(slug)), collection_places(sort_order, places(${PLACE_COLS(true)}))`;

export async function fetchMyCollections(ownerId: string): Promise<Collection[]> {
  // One photograph a member, as the public lists carry (`fetchCollections`).
  // The cover picker, which offers every one, asks for the rest itself.
  const { data, error } = await oneCover(supabase
    .from('collections')
    .select(MY_COLLECTION_COLS)
    // Newest first: the one you just made is the one you came back for.
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false }), MEMBER_PHOTOS);
  if (error) throw new Error(error.message);
  return withMembers(data);
}

/**
 * Every friend's list shared with this reader (12 Nov 2026), with its
 * places inside it, newest share first — the order the share table's
 * index was built for (`collection_shares_user`).
 *
 * The same columns and the same embed as your own (`MY_COLLECTION_COLS`),
 * because the screens draw a shared list exactly as they draw one of
 * yours: whole place rows, so it opens in any city. What the embed gets
 * is the policy's, not the owner's: published and approved places only,
 * so a place still waiting on the desk stays the owner's alone.
 *
 * Scoped in the query as well as by RLS, the export's belt-and-braces
 * (`fetchMyShares`): `!inner` through the share, and the share's reader
 * named. RLS lets the owner see the shares on their lists too, so without
 * the filter an owner would be handed their own lists back as "shared
 * with me". No filter on the owner beside it: a share naming yourself is
 * refused at insert (`owners share with friends`), so every row this
 * returns is somebody else's.
 *
 * ── whose it is ──
 *
 * A private list has no byline: `stamp_curator` nulls `curator_handle`
 * on every row that is not public, and that stays right for everyone but
 * the friend it was shared with, who is reading a list somebody gave
 * them and needs to know who. So the handle is filled here from the
 * owner's profile — today's handle, which is what the stamp would write
 * if the list were published now — the way Activity names the owners of
 * private lists (`fetchMyActs`). Only where the row has none: a list
 * that is public and shared keeps the stamp everyone else sees. A second
 * round trip, made only when something is shared; there is no foreign
 * key from a list to a profile for PostgREST to embed through.
 */
export async function fetchSharedWithMe(userId: string): Promise<Collection[]> {
  const { data, error } = await oneCover(supabase
    .from('collections')
    .select(`${MY_COLLECTION_COLS}, collection_shares!inner(created_at)`)
    .eq('collection_shares.user_id', userId), MEMBER_PHOTOS);
  if (error) throw new Error(error.message);
  type Shared = EmbeddedRow & { collection_shares: { created_at: string }[] };
  // One share a row: the filter leaves only the reader's, and `!inner`
  // leaves no row without it. Sorted here rather than in the query, where
  // an order on the embed would order the embed and not the lists.
  const rows = ((data ?? []) as unknown as Shared[])
    .map(({ collection_shares: [share], ...row }) => ({ row, at: Date.parse(share.created_at) }))
    .sort((a, b) => b.at - a.at)
    .map((r) => r.row);
  // Every shared list has an owner: only an owner can share one. Nothing
  // shared asks nothing: `fetchProfilesById` makes no request for no ids.
  const ownerOf = (r: EmbeddedRow) => r.owner_id as string;
  const owners = await fetchProfilesById([...new Set(rows.map(ownerOf))]);
  return withMembers(rows.map((r) => ({
    ...r,
    curator_handle: r.curator_handle ?? owners[ownerOf(r)]?.handle ?? null,
  })));
}

/** Two readings of one count. `shown` is every like, the number a heart
 *  prints beside it. `ranked` leaves out the owner's own like, and is what
 *  a shelf sorts by — see `fetchLikeCounts`. */
export type LikeTally = { shown: Record<string, number>; ranked: Record<string, number> };

/**
 * How many people liked each collection the reader may count, keyed by
 * slug: every public list, and since 13 Nov 2026 the reader's own lists
 * and the lists shared with them, whatever they are now — the likes a
 * list gathered while public outlive its going private (see
 * `20261113120000_likes_kept_off_public.sql`). Which lists those are is
 * the function's to say, not this one's.
 *
 * Through `collection_like_counts()` rather than a select on the likes
 * table, and that is the privacy boundary rather than a convenience: the
 * table is readable only by the author of each row, so a count can only
 * come out of a function that returns totals and no user ids. Anyone may
 * learn a list has forty likes; nobody may learn who the forty are. See
 * the migration.
 *
 * Returned by slug because that is what every screen and `lib/listRank`
 * key on; the function speaks in ids, so this is where the two meet.
 *
 * Twice over since 17 Oct 2026, when a curator could like their own list
 * again: `shown` is the total, and `ranked` is `others`, the likes from
 * anyone but the owner — so a self-like fills the heart and moves the
 * tally without moving the list up a shelf that claims to show what
 * readers chose. A server still on the old function has no `others`, and
 * there the total stands in, which is what it meant before.
 *
 * A failure on either side throws. The hook's empty tally is the
 * fallback (`useLikeCountsQuery`): before a first answer every count
 * reads as zero, the shelf is ranked on everything but likes
 * (`lib/listRank`), and no heart shows a tally — the state the
 * feature ships in anyway. After one, a failed refresh keeps the tallies
 * it had, where an empty answer used to wipe every heart's number.
 */
export async function fetchLikeCounts(): Promise<LikeTally> {
  const [counts, ids] = await Promise.all([
    supabase.rpc('collection_like_counts'),
    // Every list RLS lets the reader see, not only public ones: the slug
    // lookup only names what the function counted, and a filter here to
    // public lists dropped the counts it now keeps for the owner and the
    // friends a list is shared with. RLS gives exactly those three
    // (public, `owners read their collections`, `friends read lists
    // shared with them`), plus every list to an editor, whose extra rows
    // name nothing the function returned. Rejected: matching the
    // function's rule here with `.or(...)` — a second copy of the rule,
    // and the shared half is not a column on the row.
    supabase.from('collections').select('id, slug'),
  ]);
  if (counts.error) throw new Error(counts.error.message);
  if (ids.error) throw new Error(ids.error.message);
  const slugOf = new Map<string, string>();
  for (const row of (ids.data ?? []) as { id: string; slug: string }[]) slugOf.set(row.id, row.slug);
  const shown: Record<string, number> = {};
  const ranked: Record<string, number> = {};
  for (const row of (counts.data ?? []) as { collection_id: string; likes: number; others?: number }[]) {
    const slug = slugOf.get(row.collection_id);
    if (!slug) continue;
    shown[slug] = row.likes;
    ranked[slug] = row.others ?? row.likes;
  }
  return { shown, ranked };
}

/**
 * Which public collections *you* have liked.
 *
 * Its own query rather than a flag on the count above, because the two
 * answer different questions and only one of them is public. This one
 * reads the likes table directly and RLS keeps it to your own rows —
 * signed out it comes back empty, which is the right answer for a set
 * that is defined as yours. A failed read is not that answer, and
 * throws: answered empty, it emptied every heart and wrote the emptiness
 * into the launch cache (`useMyLikesQuery`).
 */
export async function fetchMyLikes(meId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('collection_likes')
    .select('collection_id')
    .eq('user_id', meId);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { collection_id: string }[]).map((r) => r.collection_id);
}

/**
 * Like, or take a like back.
 *
 * The insert can be refused without anything being broken: the policy
 * refuses a like on a private list, and the primary key refuses a second
 * one from the same person. Both are the rules working, and both answer
 * false — "no change" — so the caller falls back to what the server
 * holds. Everything else is a failure and throws. Until 20 Oct 2026 this
 * was `!error`, and a dropped network read as a refused duplicate.
 */
export async function likeCollection(collectionId: string, meId: string): Promise<boolean> {
  const { error } = await supabase
    .from('collection_likes')
    .insert({ collection_id: collectionId, user_id: meId });
  if (!error) return true;
  // 23505 = unique_violation: the like is already there.
  if (error.code === '23505' || refusedByPolicy(error)) return false;
  throw new Error(error.message);
}

/** A delete has no refusal that is the rules working — RLS filters a row
 *  that is not yours to nothing rather than refusing it — so this answers
 *  nothing and throws on any error. */
export async function unlikeCollection(collectionId: string, meId: string): Promise<void> {
  const { error } = await supabase
    .from('collection_likes')
    .delete()
    .eq('collection_id', collectionId)
    .eq('user_id', meId);
  if (error) throw new Error(error.message);
}

const suffix = () => Math.random().toString(36).slice(2, 8);

/**
 * Create one of the user's own lists. Private by design — the RLS policy
 * refuses an owned row with is_public true, and the app never asks for one.
 *
 * The title is written into all three language columns: this is the user's
 * own words, and we do not have a translation of them. Showing their list
 * under an empty title because the app is in Japanese would be worse than
 * showing it under the words they chose.
 */
export async function createCollection(input: {
  ownerId: string;
  cityId: string;
  title: string;
  desc?: string;
  /** The list this one is a copy of, when it is. Written onto the row as
   *  `copied_from`, which is what lets the original's curator hear about
   *  it (`copies_of_mine`); null for a list made from scratch. */
  copiedFrom?: string | null;
  /** Made public from the start, as the form now offers (owner, 20 Nov
   *  2026; `20261120120000_lists_born_public.sql`). Private unless asked:
   *  a copy, and any caller that does not say, is made as before. */
  isPublic?: boolean;
  /** The cover a copy arrives wearing — see `copyCollection`. */
  coverPhotoId?: string | null;
}): Promise<string> {
  const title = input.title.trim();
  const desc = input.desc?.trim() || null;

  // Two attempts: slugs carry a random suffix, so a collision means bad luck
  // rather than a name already taken, and retrying costs one round trip.
  //
  // The last collision is what the loop throws when it runs out, rather than
  // a sentence of its own. Written the other way round until the coverage
  // gate reached this file: the loop used to throw on `attempt === 1` and
  // end with an unreachable `throw` that existed only because the compiler
  // cannot see the loop always leaves. Two exits for one outcome, one of
  // which no test could ever reach.
  let collision = 'Could not create the collection';
  for (let attempt = 0; attempt < 2; attempt++) {
    const slug = `${slugify(title)}-${suffix()}`;
    const { error } = await supabase.from('collections').insert({
      slug,
      city_id: input.cityId,
      owner_id: input.ownerId,
      title_en: title, title_vi: title, title_ja: title,
      desc_en: desc, desc_vi: desc, desc_ja: desc,
      is_public: input.isPublic === true,
      copied_from: input.copiedFrom ?? null,
      cover_photo_id: input.coverPhotoId ?? null,
      // `kinds_hidden` and `kinds_added` are left to their defaults, both
      // empty: this app no longer reads either — see `lib/collectionKinds`.
    });
    if (!error) return slug;
    // A policy said no. The only policy that can, for a row carrying the
    // caller's own id, is the daily cap — see `lib/quota`.
    if (refusedByPolicy(error)) throw new Error(DAILY_LIMIT);
    // 23505 = unique_violation. Anything else will happen again on the
    // retry, so spending a second round trip on it only delays the message.
    if (error.code !== '23505') throw new Error(error.message);
    collision = error.message;
  }
  throw new Error(collision);
}

/**
 * The id of a list by its slug, for the one write that is filed by id: the
 * shares (`setShares`). The form that makes a list has only the slug
 * `createCollection` hands back, and chooses its friends in the same Save
 * (owner, 22 Nov 2026); the page it used to hand the list to had the id
 * already. RLS scopes the read to lists the caller may see, which a list
 * they have just made is.
 */
export async function fetchCollectionId(slug: string): Promise<string> {
  const { data, error } = await supabase.from('collections').select('id').eq('slug', slug).single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

/** Rename one of the user's own lists. RLS scopes this to rows they own. */
export async function updateCollection(
  slug: string,
  input: { title: string; desc?: string },
): Promise<void> {
  const title = input.title.trim();
  const desc = input.desc?.trim() || null;
  // All three language columns again, for the same reason as on create.
  // Not the cover: it is changed from the collection's page
  // (`setCollectionCover`), and a rename that wrote it would put back
  // whatever the form last knew — null, once the form stopped holding it.
  const { error } = await supabase
    .from('collections')
    .update({
      title_en: title, title_vi: title, title_ja: title,
      desc_en: desc, desc_vi: desc, desc_ja: desc,
    })
    .eq('slug', slug);
  if (error) throw new Error(error.message);
}

/**
 * The photograph a list wears as its cover, or null for the first place's
 * own (owner, 22 Nov 2026). Its own write, from the camera on the list's
 * page: the form that used to carry it with every rename no longer does.
 */
export async function setCollectionCover(slug: string, photoId: string | null): Promise<void> {
  const { error } = await supabase.from('collections').update({ cover_photo_id: photoId }).eq('slug', slug);
  if (error) throw new Error(error.message);
}

/**
 * Publish one of the user's own lists, or take it back.
 *
 * The whole of publishing, as far as the client is concerned: one boolean.
 * Everything that follows from it happens in the database — the editorial
 * read policies already select on `is_public` alone, so the list and its
 * places become visible to everyone the moment this lands, and a trigger
 * stamps the byline from the owner's profile rather than trusting a
 * handle sent from here.
 *
 * Which is why `curator_handle` is not in this update and must not be.
 * See `20260815120000_publish_collections.sql`.
 */
export async function setCollectionPublic(slug: string, isPublic: boolean): Promise<void> {
  const { error } = await supabase
    .from('collections')
    .update({ is_public: isPublic })
    .eq('slug', slug);
  if (error) throw new Error(error.message);
}

/** Remove one of the user's own lists. RLS scopes this to rows they own. */
export async function deleteCollection(slug: string): Promise<void> {
  const { error } = await supabase.from('collections').delete().eq('slug', slug);
  if (error) throw new Error(error.message);
}

/** The row ids behind two slugs. Both tables key on slug for the app and on
 *  id for the join table, so one hop is unavoidable.
 *
 *  A list of your own arrives with its id (`MY_COLLECTION_COLS`), and the
 *  save sheet passes it: asking for an id already in hand was a query on
 *  every tick, for nothing (23 Oct 2026). The place's is not carried —
 *  `PLACE_COLS` keys on slug — so that one is still asked. */
async function idsFor(collectionSlug: string, placeSlug: string, collectionId?: string) {
  const [col, place] = await Promise.all([
    collectionId
      ? { data: { id: collectionId }, error: null }
      : supabase.from('collections').select('id').eq('slug', collectionSlug).single(),
    supabase.from('places').select('id').eq('slug', placeSlug).single(),
  ]);
  if (col.error) throw new Error(col.error.message);
  if (place.error) throw new Error(place.error.message);
  return { collectionId: (col.data as { id: string }).id, placeId: (place.data as { id: string }).id };
}

/**
 * Put a place in one of the user's lists. RLS checks the list's owner, so
 * a request naming someone else's list is refused at the database.
 *
 * `sortOrder` is where it lands in the list — the caller knows how many
 * members there already are, so new saves go on the end.
 */
export async function addPlaceToCollection(
  collectionSlug: string, placeSlug: string, sortOrder = 0, knownId?: string,
): Promise<void> {
  const { collectionId, placeId } = await idsFor(collectionSlug, placeSlug, knownId);
  const { error } = await supabase
    .from('collection_places')
    .insert({ collection_id: collectionId, place_id: placeId, sort_order: sortOrder });
  // 23505 = unique_violation: the place is already in the list, which is
  // the state the caller wanted. Racing two taps is not an error. A
  // policy's refusal is the daily cap — the sheet only offers your own
  // lists — and is named so the sheet can say so.
  if (error && refusedByPolicy(error)) throw new Error(DAILY_LIMIT);
  if (error && error.code !== '23505') throw new Error(error.message);
}

export async function removePlaceFromCollection(collectionSlug: string, placeSlug: string, knownId?: string): Promise<void> {
  const { collectionId, placeId } = await idsFor(collectionSlug, placeSlug, knownId);
  const { error } = await supabase
    .from('collection_places')
    .delete()
    .eq('collection_id', collectionId)
    .eq('place_id', placeId);
  if (error) throw new Error(error.message);
}

/**
 * Take somebody else's list into your own.
 *
 * A copy, not a follow. The distinction is the whole feature: following
 * would keep one list and add a viewer to it, and the reader who asked
 * for this asked so they could *edit* — rename it, drop two places, add
 * four of their own. That needs rows they own, so this makes them.
 *
 * The copy is private, because `createCollection` cannot make anything
 * else: the insert policy refuses an owned row with `is_public` true.
 * Which is the right default anyway — republishing someone's work is a
 * decision, and it should be one the copier takes deliberately from the
 * menu rather than one this button takes for them.
 *
 * ── one insert, not one per place ──
 *
 * `addPlaceToCollection` resolves its two ids per call, so looping it
 * over a nine-place list would be twenty-seven round trips for what is
 * one write. The slugs are resolved together here — the shape
 * `reorderCollection` used to take — and the memberships go in as a
 * single insert, which also makes the order arrive whole instead of
 * settling row by row.
 *
 * A slug the catalog no longer has is skipped rather than failing the
 * copy. The source list is drawn from the same catalog, so this only
 * happens if a place is retired between the read and the tap, and losing
 * one place is a better answer than losing the list.
 *
 * ── what a half-finished copy leaves behind ──
 *
 * The collection is created before its members, so a failure on the
 * second call leaves an empty list the reader owns. That is deliberate:
 * it is visible, it is theirs, and the menu they just used has Delete in
 * it. The alternative — deleting it from here — is a second write that
 * can fail for the same reason the first one did, and a silent rollback
 * that half-works is worse than a list you can see and remove.
 */
export async function copyCollection(input: {
  ownerId: string;
  cityId: string;
  title: string;
  desc?: string;
  placeSlugs: readonly string[];
  /** The original's id — see `createCollection`. */
  copiedFrom?: string | null;
  /**
   * The cover the original's owner chose, when they chose one. A copy
   * went out without it until 30 Nov 2026 and wore its first place's
   * photograph instead: the reader pressed copy on one picture and was
   * handed another (owner, of a copy of "Arabica Đà Lạt" that opened on a
   * different café). The cover is the curator's edit as the name and the
   * words are, and those were always carried.
   *
   * On the row from its first write, not set after the members: a second
   * update is a second thing to fail, and nothing in the database asks a
   * cover to be of a member — `chosenCoverOf` reads it as no cover while
   * its place is not in the list, which is also the answer for a place
   * skipped below. The copy's owner changes it as they would their own.
   */
  coverPhotoId?: string | null;
}): Promise<string> {
  const slug = await createCollection({
    coverPhotoId: input.coverPhotoId,
    ownerId: input.ownerId,
    cityId: input.cityId,
    title: input.title,
    desc: input.desc,
    copiedFrom: input.copiedFrom,
  });
  if (!input.placeSlugs.length) return slug;

  const [col, places] = await Promise.all([
    supabase.from('collections').select('id').eq('slug', slug).single(),
    supabase.from('places').select('id, slug').in('slug', input.placeSlugs as string[]),
  ]);
  if (col.error) throw new Error(col.error.message);
  if (places.error) throw new Error(places.error.message);

  const collectionId = (col.data as { id: string }).id;
  const idBySlug = new Map((places.data as { id: string; slug: string }[]).map((r) => [r.slug, r.id]));
  const rows = input.placeSlugs
    .map((s, i) => {
      const placeId = idBySlug.get(s);
      return placeId ? { collection_id: collectionId, place_id: placeId, sort_order: i } : null;
    })
    .filter((r): r is { collection_id: string; place_id: string; sort_order: number } => !!r);
  if (!rows.length) return slug;

  const { error } = await supabase.from('collection_places').insert(rows);
  // The list was made a moment ago under the caller's own id; the one
  // policy that can refuse filling it is the daily cap.
  if (error && refusedByPolicy(error)) throw new Error(DAILY_LIMIT);
  if (error) throw new Error(error.message);
  return slug;
}

/**
 * Put the members of a collection in a new order.
 *
 * One call to `reorder_collection`, which writes the whole sequence in one
 * statement. It used to be a loop of row updates from here, and for an
 * owner every one of them matched nothing: `collection_places` has no
 * update policy for owners, row security filtered the rows away, and each
 * update reported success having changed nothing. The loop also meant a
 * dropped connection left the list half reordered. The function answers
 * both — it checks the caller owns the list (or is an editor) and refuses
 * out loud when not, and it lands the order whole or not at all. See
 * `20260929090000_reorder_collection.sql`.
 */
export async function reorderCollection(collectionSlug: string, placeSlugs: string[]): Promise<void> {
  const { error } = await supabase.rpc('reorder_collection', {
    collection_slug: collectionSlug,
    place_slugs: placeSlugs,
  });
  if (error) throw new Error(error.message);
}
