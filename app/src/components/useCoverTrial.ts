// What a collection's cover sheet is trying on its cover (owner, 22 Nov
// 2026): the photographs on offer, the cover the list has, the one being
// looked at, and the picture the page should draw meanwhile.
//
// Out of `CollectionHero`, which stood over its complexity ceiling with it.

import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { usePlacePhotos } from '../lib/data';
import { offeredOf } from './CoverGrid';
import { chosenCoverOf, coverOf, coverUriOf, photosOf, withPhotos } from '../lib/place';
import type { Collection, Place } from '../lib/types';

/**
 * The tiles the sheet shows before anyone scrolls: three rows of three on
 * a 844pt phone (the sheet is 60% of it, less its title and Save).
 */
const FIRST_SCREEN = 9;

export function useCoverTrial(list: Collection | undefined, members: readonly Place[], owned: boolean, wanted: boolean) {
  // What is being tried: undefined is nothing, the cover as saved.
  const [look, setLook] = useState<{ id: string | null } | undefined>(undefined);
  // The rest of every place's photographs, asked for as soon as the page
  // is the owner's and not when the sheet opens (owner, 5 Dec 2026).
  //
  // They came with the sheet, as the form asked for them on opening, and
  // the owner filmed what that looks like: the sheet up at once with one
  // tile a place, then the grid made again 200 ms later when the answer
  // landed, its tiles empty for half a second more while the photographs
  // came. The sheet is the only thing on this page the owner opens it
  // for, so the question is asked while the page is being read.
  //
  // The price is one query on every opening of one's own list — a row a
  // photograph, 50 on the median list — whether or not the camera is
  // pressed. Nobody else's page pays it.
  const photos = usePlacePhotos(owned && list ? members.map((p) => p.slug) : null);
  const choices = members.flatMap((p) => {
    const shots = photosOf(withPhotos(p, photos.data[p.slug])).filter((ph): ph is typeof ph & { id: string } => !!ph.id);
    return shots.map((ph, i) => ({ ph, place: p, n: i + 1, of: shots.length }));
  });
  // A cover whose place has left the list is no cover (`chosenCoverOf`).
  const current = list ? chosenCoverOf(list) : null;
  const opened = current ? current.id ?? choices.find((c) => c.ph.photo_uri === current.photo_uri)?.ph.id ?? null : null;
  const picked = look ? look.id : opened;
  const autoUri = members[0] ? coverOf(members[0])?.photo_uri : undefined;
  // And the first screen of them on its way into memory, so the sheet
  // opens on pictures and not on nine downloads finishing in any order.
  // Nine, not the list: the files are 165 KB at the median, and a list's
  // worth is megabytes spent on a sheet that may never open. Only once
  // the answer is in — before it the tiles are the page's own covers,
  // already drawn. A string, so the effect runs when the set changes and
  // not on every render that builds a new array.
  const first = owned && photos.loadedAt != null
    ? offeredOf(choices, opened).slice(0, FIRST_SCREEN).map((c) => c.ph.photo_uri).join(' ')
    : '';
  useEffect(() => {
    if (first) Image.prefetch(first.split(' '), 'memory-disk').catch(() => {});
  }, [first]);
  // Only a sheet that is open has a look, so `wanted` is the sheet's.
  const trying = wanted && picked !== opened;
  const tried = trying ? (picked ? choices.find((c) => c.ph.id === picked)?.ph.photo_uri : autoUri) : undefined;
  const uri = tried ?? (list ? coverUriOf(list, members) : undefined);
  return { choices, opened, picked, autoUri, trying, uri, pick: (id: string | null) => setLook({ id }), reset: () => setLook(undefined) };
}
