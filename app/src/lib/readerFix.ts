// Where the reader is, asked the one way the app asks it.
//
// Out of Explore's `locate` on 8 Dec 2026, when a collection's map needed
// the same answer: the permission already held is used, one not yet given
// is asked for, and the position is the last the phone knew or, failing
// that, a coarse new reading. Coarse because every caller wants a
// neighbourhood — a sort by distance, a dot on a map — and a fine fix
// costs seconds and battery for metres nobody reads.
//
// The two ways there is no answer are told apart, because the reader can
// do something about only one of them.

import * as Location from 'expo-location';

export type ReaderFix = { lat: number; lng: number } | 'denied' | 'unread';

export async function readerFix(): Promise<ReaderFix> {
  const held = await Location.getForegroundPermissionsAsync();
  const permission = held.status === 'granted'
    ? held
    : await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') return 'denied';
  const position = await Location.getLastKnownPositionAsync()
    ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null);
  if (!position) return 'unread';
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}
