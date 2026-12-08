// What the map's bubbles and its corner buttons need, kept out of `PlacesMap`.

import React, { useEffect, useMemo, useRef } from 'react';
import MapControls from './MapControls';
import { CATEGORIES } from '../lib/categories';
import { hueOf, type ClusterTint } from '../lib/cluster';
import { useScheme } from '../lib/theme';
import { accentHex } from '../theme';

/**
 * What the bubbles are coloured by: the one category chosen, else the
 * look's own accent hue (`lib/cluster` › `ClusterTint`) — and a key that
 * changes with it, because a bubble's view is frozen once drawn, so a new
 * colour has to be a new marker.
 */
export function useClusterTint(categories: readonly string[]): { tint: ClusterTint; tintKey: string } {
  const { scheme } = useScheme();
  return useMemo(() => {
    const one = categories.length === 1 ? CATEGORIES[categories[0] as keyof typeof CATEGORIES] : undefined;
    if (one) return { tint: { pin: one.pin }, tintKey: one.pin };
    const hue = hueOf(accentHex[scheme]);
    return hue == null ? { tint: null, tintKey: 'grey' } : { tint: { hue }, tintKey: `h${Math.round(hue)}` };
  }, [categories, scheme]);
}

/** Google's zoom for a neighbourhood: where "where am I" is answered. */
const READER_ZOOM = 15;

/**
 * The corner's button. The crosshair asks for the reader's position and
 * puts the map on it, at the neighbourhood zoom — or as it is, if it
 * already shows more. No position, no move: `onLocate` has told the reader
 * why. Without `onLocate` there is no crosshair.
 *
 * A position that asks to `join` — a map that is its places' and not the
 * reader's (a collection's, 8 Dec 2026) — does not take the map to the
 * reader: the map is fitted to `around`, its places, and the reader
 * together, so finding yourself never costs the places you were looking
 * at. Whether the reader is near enough for that is the screen's
 * question; far, it answers null.
 *
 * `atOpen` asks the same question once without the press, when it first
 * turns true — the map drawn (owner, 8 Dec 2026: a reader could not know
 * the crosshair was where a collection's distances were kept). `onLocate`
 * is told it was not asked for (`true`), so that it can keep quiet about
 * a reader it does not find.
 */
export function MapCorner({ map, still, onLocate, around, edgePadding, atOpen }: {
  map: React.RefObject<any>;
  still: boolean;
  /** The reader's position, or null when there is none. */
  onLocate?: (unasked?: boolean) => Promise<{ lat: number; lng: number; join?: boolean } | null>;
  /** Ask once, unasked, when this turns true. */
  atOpen?: boolean;
  /** The map's places: what a reader who asks to `join` is shown with. */
  around?: readonly { lat: number; lng: number }[];
  edgePadding?: { top: number; right: number; bottom: number; left: number };
}) {
  const goToReader = (unasked?: boolean) => {
    void (async () => {
      const here = await onLocate?.(unasked);
      if (!here) return;
      if (here.join && around?.length) {
        map.current?.fitToCoordinates(
          [...around, here].map((p) => ({ latitude: p.lat, longitude: p.lng })),
          { edgePadding, animated: !still },
        );
        return;
      }
      const zoom = (await map.current?.getCamera?.())?.zoom ?? 0;
      map.current?.animateCamera(
        { center: { latitude: here.lat, longitude: here.lng }, zoom: Math.max(zoom, READER_ZOOM) },
        { duration: still ? 0 : 400 },
      );
    })();
  };
  const opened = useRef(false);
  useEffect(() => {
    if (!atOpen || opened.current) return;
    opened.current = true;
    goToReader(true);
  // Once, on the turn to true: what it asks with is the render's own.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atOpen]);
  return <MapControls onLocate={onLocate ? () => goToReader() : undefined} />;
}
