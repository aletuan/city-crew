// The map instead of the list: the floating filter row, the quick
// filters a person on a street asks, the pins, and the picked place.
//
// Over the list, not in its place (owner's recording, 25 Nov 2026): the
// list stays where it was underneath (`ExploreScreen` says why), and the
// map comes up over it on the page's own ground, fading in over
// `MAP_IN_MS`. The fade is for the map's first moments — its tiles
// arrive a beat after its box does, and a hard cut showed that beat as a
// grey flash.
//
// Going back is the same fade the other way (owner, 8 Dec 2026). It was
// a cut — "the list underneath is already drawn, so there is nothing to
// wait for" — and the owner's recording of that day shows what a cut
// one way and a fade the other is: two screens, not two views of one
// list. Only the map's body fades out: the heading and the chips over it
// are the list's own from the press on (`useMapLeaving`), so they stand
// still while what is under them changes. Rejected: the map rising from
// the foot like a sheet, which says a swipe down closes it when a swipe
// on a map moves the map. A reader who asked for less motion gets the
// cut both ways.
//
// Out of `ExploreScreen` on 25 Nov 2026, as the screens of the 22 Nov code
// review were (F1, F5): the reasoning moved with the code, unchanged.

import React, { useEffect, useRef, useState, type ReactElement } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '../../components/ui';
import { MapQuickFilters, MapSaid } from '../../components/MapQuickFilters';
import { Toast } from '../../components/Toast';
import PlacesMap from '../../components/PlacesMap';
import type { useCity } from '../../lib/city';
import type { useI18n } from '../../lib/i18n';
import { colors } from '../../theme';
import type { Nav } from '../../nav';
import ExploreStrip from './ExploreStrip';
import { useMapSheet } from '../mapSheet/MapSheet';
import { s } from './styles';
import type { ExploreFiltering } from './useExploreFilters';

type City = NonNullable<ReturnType<typeof useCity>['city']>;

/** The map's fade in. As long as a sheet's dim takes to arrive (200):
 *  long enough to be a fade and not a flicker, short enough that the
 *  press still feels answered at once. */
export const MAP_IN_MS = 200;

/**
 * Whether the map is on its way out: true from the press that asks for
 * the list until the map has faded (`ExploreMap` calls `gone`). The
 * screen keeps the map drawn for that long, over a list that already
 * takes touches again.
 *
 * Set while rendering, as `KeptUnder` sets what it remembers: an effect
 * would let one frame through with the map simply gone, which is the cut
 * this is here to replace.
 */
export function useMapLeaving(mapMode: boolean): { leaving: boolean; gone: () => void } {
  const still = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const was = useRef(mapMode);
  if (was.current !== mapMode) {
    was.current = mapMode;
    const next = !mapMode && !still;
    if (next !== leaving) setLeaving(next);
  }
  const gone = useRef(() => setLeaving(false)).current;
  return { leaving, gone };
}

export function ExploreMap({
  t, navigation, bar, barH, light, checkinOn, city, setCity, tabClearance, filters, leaving = false, onGone,
}: {
  t: ReturnType<typeof useI18n>['t'];
  navigation: Nav;
  /** The filter row, floating: there is no list for it to ride. */
  bar: ReactElement;
  barH: number;
  light: boolean;
  checkinOn: boolean;
  city: City;
  setCity: ReturnType<typeof useCity>['setCity'];
  tabClearance: number;
  filters: ExploreFiltering;
  /** On its way out (`useMapLeaving`): fading, untouchable, unspoken, and
   *  without its bar — the list's own is under the clock again. */
  leaving?: boolean;
  /** The fade out has finished. */
  onGone?: () => void;
}) {
  const {
    appliedFilters, pickStatus, pickSaved, pickVisited, note, say, locate, shown, selectedSlug, pickPin, picked,
    sortOrigin, elsewhere,
  } = filters;
  // The crosshair: the reader's fix, or a word on the map's own caption
  // saying why there is none (permission, or no reading yet).
  const findMe = async () => {
    const fix = await locate();
    if ('refused' in fix) { say(t(
      'Allow location access, or try again in a moment, to find yourself on the map.',
      'Hãy cho phép truy cập vị trí, hoặc thử lại sau giây lát, để thấy mình trên bản đồ.',
      '地図で現在地を見るには、位置情報を許可するか、しばらくしてからもう一度お試しください。',
      '请允许访问位置信息，或稍后再试，即可在地图上看到自己。', '請允許存取位置資訊，或稍後再試，即可在地圖上看到自己。',
    )); return null; }
    return fix.origin;
  };
  // The card pulled up into a sheet; the map clears what it covers.
  const sheet = useMapSheet();
  const still = useReducedMotion();
  const shownAs = useRef(new Animated.Value(still ? 1 : 0)).current;
  // In as the map comes up, out when it is leaving — and in again if it
  // is asked back before it has gone: the same map, part faded, would
  // otherwise stand there at whatever it had faded to.
  useEffect(() => {
    if (still) return undefined;
    const fade = Animated.timing(shownAs, { toValue: leaving ? 0 : 1, duration: MAP_IN_MS, useNativeDriver: true });
    // Out: finished or cut short, the screen is told — a fade that never
    // ended must not leave a map nobody can see or touch over the list.
    fade.start(leaving ? () => onGone?.() : undefined);
    return () => fade.stop();
  // The crossings, and the first frame.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  return (
    <Animated.View
      // Leaving, it starts under the bar's height: that strip is the
      // list's own heading again, drawn where this one was.
      style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, opacity: shownAs }, leaving ? { top: barH } : null]}
      pointerEvents={leaving ? 'none' : 'auto'}
      aria-hidden={leaving || undefined}
      accessibilityElementsHidden={leaving}
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
      testID={leaving ? 'explore-map-leaving' : 'explore-map'}
    >
      {/* The bar's in-list copy has nothing to scroll away with
          here, so the floating copy stands in for it permanently:
          heading, switch, chips, all clear of the clock. */}
      {leaving ? null : bar}
      {/* `marginTop`, not padding: the map fills its parent with
          `absoluteFill`, and an absolutely placed child ignores the
          parent's padding — it would sit under the opaque bar. The
          bar measures itself (it already carries `insets.top`), so
          nothing is added to the figure it reports. */}
      <View style={[s.mapBody, { marginTop: leaving ? 0 : barH }]}>
        {/* Two of the sheet's questions, answerable without opening
            it — the two a person standing on a street asks — and a
            third. They write to what is applied, which is why nothing
            has to be synchronised: the badge, the sheet and this row
            read the same state. Sort stays in the sheet; a cycling
            button for three sorts is a slot machine. The pill itself,
            and the line its toast is said on, are `MapQuickFilters`:
            a collection's map wears the same (owner, 9 Dec 2026). */}
        <MapQuickFilters
          t={t} light={light}
          status={appliedFilters.status} window={appliedFilters.window}
          savedOnly={appliedFilters.savedOnly} visitedOnly={appliedFilters.visitedOnly}
          onStatus={pickStatus} onSaved={pickSaved}
          // Behind the same flag as the sheet's row.
          onVisited={checkinOn ? pickVisited : undefined}
        />
        <MapSaid><Toast note={note} testID="explore-map-toast" /></MapSaid>
        <PlacesMap
          places={shown}
          selectedSlug={selectedSlug}
          onSelect={pickPin}
          // Under a chip the pins take the chip's colour; with none
          // chosen each speaks for itself. See the prop's own note.
          categories={picked}
          origin={sortOrigin}
          // Where the map opens with neither a fix nor a pin: the
          // city's own centre. `city` is in the render condition
          // above precisely so this never has to invent one.
          fallback={{ lat: city.center_lat, lng: city.center_lng }}
          // Everywhere else the app has places, for a reader who
          // zoomed out past this city — see the prop's own note.
          cities={elsewhere}
          onPickCity={setCity}
          onLocate={findMe}
          // The map's box already starts under the bar (`marginTop`
          // above), so the top inset is only breathing room; the
          // bottom clears the strip and the tab bar beneath it: 124,
          // the strip's 108 (an 88pt photograph and its 10pt padding;
          // four short lines beside it since the route became a disc
          // in its corner, 24 Nov 2026) and the 12 it stands off the
          // bar, rounded up. It was 140 while the route was a 32pt
          // chip on a line of its own. The
          // right is 64, not 40, since the zoom controls took that
          // corner (`MapControls`, 42 wide at the page's gutter): a
          // fitted pin should not land under them.
          edgePadding={{ top: 24, right: 64, bottom: tabClearance + 124 + sheet.rise, left: 40 }}
        />
        <ExploreStrip filters={filters} navigation={navigation} tabClearance={tabClearance} sheet={sheet} />
      </View>
    </Animated.View>
  );
}
