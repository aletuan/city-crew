// A place at a glance: what the map's card shows when it is pulled up
// into a sheet (owner, 9–10 Dec 2026) — `place_glance`, one call
// (`20261210120000_place_glance.sql` has why one, and what it borrows).
import { supabase } from '../supabase';

/** A guest's words, as two lines of a sheet draw them. */
export type GlanceVisit = {
  id: string;
  user_id: string;
  handle: string;
  full_name: string;
  avatar_url: string | null;
  /** The visit's day where the place is, as ISO `YYYY-MM-DD`. */
  day: string;
  note: string;
};

export type PlaceGlance = {
  /** The photographs after the cover, three at most, in the cover's order. */
  photos: { id: string; photo_uri: string }[];
  /** Every photograph a reader may see, the cover among them. */
  photoCount: number;
  /** The two newest guests with words, newest first. */
  visits: GlanceVisit[];
  /** Every visit to the place. */
  count: number;
};

/** `null` for a place the server does not show (unpublished, or not there). */
export async function fetchPlaceGlance(slug: string): Promise<PlaceGlance | null> {
  const { data, error } = await supabase.rpc('place_glance', { p_slug: slug });
  if (error) throw new Error(error.message);
  if (!data || typeof data !== 'object') return null;
  const d = data as { photos?: unknown; photo_count?: unknown; visits?: unknown; count?: unknown };
  const photos = Array.isArray(d.photos) ? d.photos as Record<string, unknown>[] : [];
  const visits = Array.isArray(d.visits) ? d.visits as Record<string, unknown>[] : [];
  return {
    // A row without an address is not a picture; a tile is drawn from one.
    photos: photos.flatMap((p) => (typeof p.id === 'string' && typeof p.photo_uri === 'string' && p.photo_uri
      ? [{ id: p.id, photo_uri: p.photo_uri }] : [])),
    photoCount: typeof d.photo_count === 'number' ? d.photo_count : 0,
    visits: visits.flatMap((r) => {
      const note = typeof r.note === 'string' ? r.note.trim() : '';
      // The server sends only visits with words; one that arrives
      // without is not one the sheet has a line for.
      if (typeof r.id !== 'string' || !note) return [];
      return [{
        id: r.id,
        user_id: String(r.user_id ?? ''),
        handle: String(r.handle ?? ''),
        full_name: String(r.full_name ?? ''),
        avatar_url: typeof r.avatar_url === 'string' && r.avatar_url ? r.avatar_url : null,
        day: String(r.day ?? ''),
        note,
      }];
    }),
    count: typeof d.count === 'number' ? d.count : 0,
  };
}
