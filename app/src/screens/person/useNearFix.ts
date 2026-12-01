// Where the phone is, for the check-in picker's "Near you"
// (`docs/profile-create-plan.md`, N3) — or why it is not known.
//
// Read on the phone and used on the phone: the distances are worked out
// here against the catalog already in memory (`checkinPicks.nearby`),
// and the position goes nowhere. The policy says so in the same change
// (`lib/legal.ts`, "Your location and the map").
//
// Never asked for by opening the sheet. A reader who has allowed
// location gets "Near you" at once; one who has not is offered it as a
// row, and the system's question comes from pressing that row — a
// question that arrives because a sheet opened is one people learn to
// refuse. Refused, or no fix to be had, the sheet is as it was without
// this: a name to type, where you have been, what you saved.
//
// The fix: the last one the phone holds if it is under two minutes old
// and good to 100 m, else a new one at the "hundred metres" setting.
// Bounds, not measurements — no fix has been measured on a phone for
// this. Two minutes is a walk of 150 m, which moves no row of a list that reaches 2 km;
// and a fix to the nearest ten metres takes seconds the reader spends
// looking at an empty sheet, to order five rows that a 9 m neighbour
// makes ambiguous at any accuracy.

import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';

/** How old a kept fix may be, and how coarse. */
export const FIX_MAX_AGE_MS = 120_000;
export const FIX_WITHIN_M = 100;

export type NearFix = {
  /** `ask`: not allowed yet, and may be asked. `finding`: reading it.
   *  `found`: `at` is set. `none`: refused, or no fix — nothing to draw. */
  state: 'idle' | 'ask' | 'finding' | 'found' | 'none';
  at: { lat: number; lng: number } | null;
  /** The row's press: the system's question, then the fix. */
  allow: () => void;
};

export function useNearFix(on: boolean): NearFix {
  const [state, setState] = useState<NearFix['state']>('idle');
  const [at, setAt] = useState<NearFix['at']>(null);
  // Which opening an answer belongs to: one that comes after the sheet
  // has closed, or opened again, is not this sheet's.
  const turn = useRef(0);

  const locate = useCallback(async (mine: number) => {
    setState('finding');
    const fix = await Location.getLastKnownPositionAsync({ maxAge: FIX_MAX_AGE_MS, requiredAccuracy: FIX_WITHIN_M }).catch(() => null)
      ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
    if (turn.current !== mine) return;
    if (!fix) { setState('none'); return; }
    setAt({ lat: fix.coords.latitude, lng: fix.coords.longitude });
    setState('found');
  }, []);

  useEffect(() => {
    const mine = ++turn.current;
    setAt(null);
    if (!on) { setState('idle'); return; }
    Location.getForegroundPermissionsAsync().then(
      (held) => {
        if (turn.current !== mine) return;
        if (held.status === 'granted') void locate(mine);
        else setState('ask');
      },
      () => { if (turn.current === mine) setState('none'); },
    );
  }, [on, locate]);

  const allow = useCallback(() => {
    const mine = turn.current;
    Location.requestForegroundPermissionsAsync().then(
      (got) => {
        if (turn.current !== mine) return;
        if (got.status === 'granted') void locate(mine);
        else setState('none');
      },
      () => { if (turn.current === mine) setState('none'); },
    );
  }, [locate]);

  return { state, at, allow };
}
