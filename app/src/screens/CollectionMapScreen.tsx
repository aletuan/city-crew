// A collection's places on a map (owner, 8 Dec 2026).
//
// A list says where to go; its grid of covers does not say what is near
// what, and for an afternoon among seven cafés that is the question —
// which first, which on the way. The page's "Map" button opens this: the
// list's own places and nothing else, on Explore's map, with Explore's
// pins and its card at the foot.
//
// A screen of its own, pushed, where Explore's map comes up over its
// list. Explore has a heading that pins under the clock and a body the
// map can take the place of; a list's page has a cover photograph at its
// head and no such row, so there is nothing for a map to slide in under.
// A pushed page with the list's name over it is also the motion a reader
// already knows for "the same thing, another way".
//
// It opens fitted to the places, with the first of them open (see
// `opened`, below) — and, once drawn, asks where the reader is without
// being asked to (`locateOnOpen`): a reader who is near is put on the map
// with the places and the cards say how far each is. The crosshair asks
// the same again. `lib/listMap` has the rule and the reasons.
//
// Under the name, the kinds the list's places are, to narrow the map by
// (owner, 8 Dec 2026) — Explore's row, one kind at a time, over the same
// pins. See `useKind`.
//
// On the map, Explore's pill of three questions — open now, saved, been
// here (owner, 9 Dec 2026) — narrowing what the kind left. See `useQuick`.
//
// The cards at the foot are the list's places in the list's order, to be
// swiped through: the order is the curator's, and it is the only thing
// here that says "this one, then that one". The pins do not carry it.
// NOT DONE, and drawn in the picture the owner approved: the place's
// number on its pin. A pin on this map is a bundled picture, one per
// kind, because a marker drawn from a view came out blank or redrew on
// every pan on iOS (`PlacesMap` has the long account); a number is a
// view. It wants its own change, seen on a phone.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapDeck from '../components/MapDeck';
import MapPlaceCard from '../components/MapPlaceCard';
import { MapQuickFilters, MapSaid } from '../components/MapQuickFilters';
import MapStrip from '../components/MapStrip';
import PlacesMap from '../components/PlacesMap';
import { Toast, type ToastNote } from '../components/Toast';
import { EmptyState, Screen, UnderlineChoice, useTabBarClearance } from '../components/ui';
import { usePlaces } from '../lib/catalog';
import { CATEGORIES, categoryLabel, chosenKind } from '../lib/categories';
import { derivedKinds, narrowTo } from '../lib/collectionKinds';
import { useSession } from '../lib/auth';
import { useMyCheckins } from '../lib/checkins';
import { useCity } from '../lib/city';
import { cityTz } from '../lib/clock';
import type { Place } from '../lib/data';
import { filterExplorePlaces, type ExploreStatus } from '../lib/exploreFilters';
import { cycleStatus } from '../lib/exploreView';
import { distanceKm } from '../lib/geo';
import { useI18n } from '../lib/i18n';
import { farKm, pinnable, reachOf } from '../lib/listMap';
import { membersOf } from '../lib/place';
import { useReadableList } from '../lib/readableList';
import { noneSaid, savedSaid, statusSaid, visitedSaid } from '../lib/quickFilters';
import { readerFix } from '../lib/readerFix';
import { useSavedSlugs, useSaveActions } from '../lib/save';
import { useFlag } from '../lib/useFlag';
import { useScheme } from '../lib/theme';
import type { Nav, RootRoute } from '../nav';
import { MapSheetCard, useMapSheet } from './mapSheet/MapSheet';

// No kind is chosen here: each pin wears what its place is.
const NO_KINDS: readonly string[] = [];
const NO_CITIES: readonly never[] = [];
const noCity = () => {};

type Spot = { lat: number; lng: number };

/**
 * Where the reader is, asked by the crosshair or by the map itself once
 * it is drawn, and the three answers (`lib/listMap`): near, the reader's
 * position, for the map to fit in and the cards to measure from; far, or
 * no position, nothing moved — and a word on the map about why, for a
 * reader who pressed. One who did not press asked nothing, and is told
 * nothing: "allow location access" over a map just opened is a
 * complaint about a question they never put.
 */
function useFindMe(pins: readonly Spot[], say: (text: string) => void) {
  const { t } = useI18n();
  const [here, setHere] = useState<Spot | null>(null);
  const findMe = useCallback(async (unasked?: boolean): Promise<(Spot & { join: true }) | null> => {
    const fix = await readerFix();
    if (fix === 'denied' || fix === 'unread') {
      if (!unasked) say(t(
        'Allow location access, or try again in a moment, to find yourself on the map.',
        'Hãy cho phép truy cập vị trí, hoặc thử lại sau giây lát, để thấy mình trên bản đồ.',
        '地図で現在地を見るには、位置情報を許可するか、しばらくしてからもう一度お試しください。',
        '请允许访问位置信息，或稍后再试，即可在地图上看到自己。', '請允許存取位置資訊，或稍後再試，即可在地圖上看到自己。',
      ));
      return null;
    }
    const reach = reachOf(fix, pins);
    if (!reach?.near) {
      // Far: the places keep the map, and the cards lose their distances
      // — "1,050 km away" on each is true and no use.
      setHere(null);
      if (reach && !unasked) {
        const km = farKm(reach.km);
        say(t(
          `These places are about ${km} km from you.`,
          `Các địa điểm này cách bạn khoảng ${km} km.`,
          `これらのスポットは現在地から約${km}km離れています。`,
          `这些地点距离你约 ${km} 公里。`, `這些地點距離你約 ${km} 公里。`,
        ));
      }
      return null;
    }
    setHere(fix);
    // To be fitted in with the places, not gone to (`MapCorner`).
    return { ...fix, join: true };
  }, [pins, say, t]);
  return { here, findMe };
}

/**
 * The one kind the map is narrowed to, and the places that leaves.
 *
 * The kinds are the list's own, in the order its page gives them
 * (`derivedKinds`: most places first). One at a time, as on Explore's
 * row: a list is a few dozen places, and two kinds at once is nearly all
 * of them again. A list of one kind has no row — there is nothing to
 * narrow to. A kind every place carries is still offered: it shows what
 * "All" shows, and leaving it out would make the row disagree with the
 * list's page, where it is the first kind named.
 *
 * Not kept: the map opens on the whole list each time, which is what the
 * button on the list's page says it opens.
 */
function useKind<P extends Place>(pins: readonly P[]) {
  const kinds = useMemo(() => derivedKinds(pins), [pins]);
  const [picked, setKind] = useState<string | null>(null);
  // A kind the list has lost — a place removed while the map was up — is
  // no kind chosen, not an empty map.
  const kind = picked && kinds.includes(picked) ? picked : null;
  const shown = useMemo(() => (kind ? narrowTo(pins, [kind]) : pins), [pins, kind]);
  return { kinds: kinds.length > 1 ? kinds : [], kind, setKind, shown, chosen: kind ? [kind] : NO_KINDS };
}

/** The map's one caption: whoever speaks, the latest word is what shows. */
function useSaid() {
  const [note, setNote] = useState<ToastNote | null>(null);
  const said = useRef(0);
  const say = useCallback((text: string) => { said.current += 1; setNote({ id: said.current, text }); }, []);
  return { note, say };
}

type Quick = { status: ExploreStatus; savedOnly: boolean; visitedOnly: boolean };
const NO_QUICK: Quick = { status: 'any', savedOnly: false, visitedOnly: false };

/**
 * Explore's three quick questions, asked of a list: open now (or closed),
 * saved, been here. They narrow what the kind left, by Explore's own rule
 * (`filterExplorePlaces`) — a place open on Explore's map and shut on
 * this one would be two clocks — and keep the list's order.
 *
 * Its own state, not Explore's: a reader who narrows this list to what
 * is open has not asked the city's map anything, and finding that map
 * narrowed later would be a filter nobody remembers setting. Not kept,
 * as the kind is not.
 *
 * Saved and visited are a signed-in reader's; a guest is shown the door
 * and the press is finished on their return, as on Explore. The visited
 * cell is behind check-in's flag.
 *
 * What a press says is said after the render that shows its result
 * (`asked`), because the result decides the words: a press that leaves
 * no place on the map says that, not what it would have shown.
 */
function useQuick<P extends Place>(from: readonly P[], say: (text: string) => void) {
  const { t } = useI18n();
  const { cities } = useCity();
  const { session } = useSession();
  const { askToSignIn } = useSaveActions();
  const checkinOn = useFlag('place_checkin');
  const [quick, setQuick] = useState<Quick>(NO_QUICK);
  const saved = useSavedSlugs(quick.savedOnly);
  const visits = useMyCheckins();
  const visited = useMemo(() => new Set(visits.data.map((v) => v.place_slug)), [visits.data]);
  const shown = useMemo(() => {
    if (quick === NO_QUICK) return from;
    const keep = new Set(filterExplorePlaces(from, {
      ...quick, sort: 'recommended', categories: [], origin: null,
      isSaved: (slug) => saved.has(slug),
      isVisited: (slug) => visited.has(slug),
      now: new Date(),
      tz: (id) => cityTz(cities, id),
    }).map((p) => p.slug));
    return from.filter((p) => keep.has(p.slug));
  }, [from, quick, saved, visited, cities]);

  // What was pressed, waiting for the render that shows what it left.
  const [asked, setAsked] = useState<{ id: number; text: string | null } | null>(null);
  const ask = (text: string | null) => setAsked((prev) => ({ id: (prev?.id ?? 0) + 1, text }));
  const left = shown.length;
  useEffect(() => {
    if (!asked) return;
    if (!left) say(noneSaid(t));
    else if (asked.text) say(asked.text);
  // On the press, with what that render left.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const set = (next: Quick, text: string) => {
    setQuick(next.status === 'any' && !next.savedOnly && !next.visitedOnly ? NO_QUICK : next);
    ask(text);
  };
  const pickStatus = () => {
    const status = cycleStatus(quick.status);
    set({ ...quick, status }, statusSaid(status, t));
  };
  // Through refs, for the render that knows the guest has signed in — see `lib/resume`.
  const pickSavedRef = useRef<() => void>(() => {});
  const pickSaved = () => {
    if (!session) { askToSignIn('saved', () => pickSavedRef.current()); return; }
    set({ ...quick, savedOnly: !quick.savedOnly }, savedSaid(!quick.savedOnly, t));
  };
  pickSavedRef.current = pickSaved;
  const pickVisitedRef = useRef<() => void>(() => {});
  const pickVisited = () => {
    if (!session) { askToSignIn('saved', () => pickVisitedRef.current()); return; }
    set({ ...quick, visitedOnly: !quick.visitedOnly }, visitedSaid(!quick.visitedOnly, t));
  };
  pickVisitedRef.current = pickVisited;
  return { quick, shown, pickStatus, pickSaved, pickVisited: checkinOn ? pickVisited : undefined, ask };
}

export default function CollectionMapScreen({ navigation, route }: {
  navigation: Nav;
  route: RootRoute<'CollectionMap'>;
}) {
  const { t } = useI18n();
  const { col } = useReadableList(route.params.slug);
  const { data: places } = usePlaces();
  const { city } = useCity();
  // The list's places that have somewhere to stand, in the list's order.
  const pins = useMemo(() => (col ? pinnable(membersOf(col, places)) : []), [col, places]);
  const { kinds, kind, setKind, shown: ofKind, chosen } = useKind(pins);
  const { note, say } = useSaid();
  const { quick, shown, pickStatus, pickSaved, pickVisited, ask } = useQuick(ofKind, say);
  const light = useScheme().scheme === 'light';
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  // The list's first place is open when the map comes up (owner, 8 Dec
  // 2026). A map of pins with nothing chosen showed where the places are
  // and nothing about any of them, and the cards — the list's order, the
  // one thing here that says "start with this" — were behind a tap
  // nobody had been told to make.
  //
  // The first, of the three the owner named. The nearest needs to know
  // where the reader is, and this map asks that only when the crosshair
  // is pressed; a prompt for location on opening a map of somebody's
  // cafés is the wrong first thing to be asked. The most notable is a
  // ranking the list does not have, and one the curator already made by
  // putting something first.
  //
  // Once: the places can arrive after the screen does, and a reader who
  // has put the card away is not handed it back.
  const opened = useRef(false);
  const first = pins[0]?.slug;
  useEffect(() => {
    if (opened.current || !first) return;
    opened.current = true;
    setSelectedSlug(first);
  }, [first]);
  const { here, findMe } = useFindMe(pins, say);
  const tabClearance = useTabBarClearance();
  const selected = shown.find((p) => p.slug === selectedSlug) ?? null;
  // The open place, narrowed away — by a kind or by a cell — hands over
  // to the first of what is left: a card for a pin no longer on the map
  // would be the one thing on the screen the press had not answered. With
  // no card open there is none to hand over: the reader put it away. An
  // effect, not the press: what is left is known a render later (the
  // saved set is read only once its cell is on).
  useEffect(() => {
    if (selectedSlug && !shown.some((p) => p.slug === selectedSlug)) setSelectedSlug(shown[0]?.slug ?? null);
  // What is shown changing is the occasion; a pin chosen is always one shown.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  // A kind says nothing — the row shows it — unless, with a cell on, it
  // leaves nothing.
  const pickKind = (k: string | null) => { setKind(k); ask(null); };

  // The card pulled up into a sheet (`mapSheet/MapSheet`), behind its
  // switch: the same card, bare, in the sheet's shell, with where it
  // stands in the list — the list's order is its curator's, so "3/7" is
  // something to know here, as it is not among a city's hundreds.
  const sheet = useMapSheet();
  const card = (place: Place, swipe?: { next?: () => void; previous?: () => void }, inset?: boolean) => {
    const open = () => navigation.navigate('PlaceDetail', { slug: place.slug });
    const face = (
      <MapPlaceCard
        place={place}
        distanceKm={here && place.lat != null && place.lng != null ? distanceKm(here.lat, here.lng, place.lat, place.lng) : null}
        kind={chosenKind(place, chosen)}
        now={new Date()}
        onPress={open}
        swipe={swipe}
        inset={inset}
        bare={sheet.on}
      />
    );
    if (!sheet.on) return face;
    const at = shown.findIndex((p) => p.slug === place.slug);
    return (
      <MapSheetCard
        sheet={sheet} place={place} active={place.slug === selectedSlug}
        next={shown[at + 1]?.slug} position={shown.length > 1 ? `${at + 1}/${shown.length}` : undefined}
        inset={inset} onOpen={open}
      >
        {face}
      </MapSheetCard>
    );
  };
  const title = col ? t(col.title_en, col.title_vi, col.title_ja) : '';
  // Where the map would open with no pin: never drawn (no pin, no map),
  // but the map asks for one.
  const fallback = pins[0] ?? { lat: city?.center_lat ?? 0, lng: city?.center_lng ?? 0 };
  return (
    <Screen title={title} onBack={() => navigation.goBack()} backTestID="collection-map-back" backBare compactTitle>
      {pins.length === 0 ? (
        <EmptyState
          icon="map"
          title={t('Nothing to put on a map yet', 'Chưa có gì để đặt lên bản đồ', '地図に表示できるスポットがまだありません', '还没有可以放上地图的地点', '還沒有可以放上地圖的地點')}
          body={t(
            'None of this collection’s places has a location.',
            'Chưa địa điểm nào trong bộ sưu tập này có vị trí.',
            'このコレクションには位置情報のあるスポットがありません。',
            '这个合集里的地点都还没有位置。', '這個合集裡的地點都還沒有位置。',
          )}
          testID="collection-map-empty"
        />
      ) : (
        <>
          {kinds.length ? (
            <View style={s.kinds} testID="collection-map-kinds-row">
              <UnderlineChoice
                items={kinds.map((k) => ({ key: k, label: categoryLabel(k, t), icon: CATEGORIES[k]?.icon }))}
                chosen={kind}
                onPick={pickKind}
                all={t('All', 'Tất cả', 'すべて', '全部', '全部')}
                testID="collection-map-kinds"
              />
            </View>
          ) : null}
          <View style={s.body} testID="collection-map">
            <MapQuickFilters
              t={t} light={light}
              status={quick.status} savedOnly={quick.savedOnly} visitedOnly={quick.visitedOnly}
              onStatus={pickStatus} onSaved={pickSaved} onVisited={pickVisited}
            />
            {/* Explore's line (owner, 9 Dec 2026): the crosshair's words
                were at the top left, where the pill now is. */}
            <MapSaid><Toast note={note} testID="collection-map-toast" /></MapSaid>
            <PlacesMap
              places={shown}
              selectedSlug={selectedSlug}
              onSelect={setSelectedSlug}
              // Under a kind every pin wears the kind's colour, as on Explore.
              categories={chosen}
              origin={here}
              fallback={fallback}
              cities={NO_CITIES}
              onPickCity={noCity}
              onLocate={findMe}
              locateOnOpen
              // The header is the screen's own, above the map's box, so the
              // top is breathing room; the foot clears the card and the tab
              // bar under it — Explore's figures, for the same card.
              // And the sheet's rise over the card, while it is up.
              edgePadding={{ top: 24, right: 64, bottom: tabClearance + 124 + sheet.rise, left: 40 }}
            />
            <MapStrip style={[s.strip, { bottom: tabClearance + 12 }]} onGone={() => setSelectedSlug(null)}>
              {selected ? (
                shown.length > 1 ? (
                  <MapDeck
                    // One deck for the list, or for what a kind leaves of
                    // it: its order is the list's.
                    key={`${shown[0].slug}:${shown.length}`}
                    places={shown}
                    selectedSlug={selected.slug}
                    onSwipe={setSelectedSlug}
                    renderCard={(place, swipe) => card(place, swipe, false)}
                  />
                ) : card(selected)
              ) : null}
            </MapStrip>
          </View>
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  // The kinds' row, stood where Explore's stands (owner, 8 Dec 2026, from
  // his 22:07 screenshot against Explore's of 18:12): 38pt under the
  // title's baseline there and 48 here, and 13pt of ground under the
  // underline there and none here — the chosen kind's underline lay on
  // the map's edge and read as a line of the map. So 10 up, and Explore's
  // 14 below (`explore/styles` › `FILTER_PAD_BOTTOM`). Measured off
  // screenshots at 3px to the point, good to a point or two.
  kinds: { marginTop: -10, paddingBottom: 14 },
  body: { flex: 1 },
  strip: { position: 'absolute', left: 0, right: 0 },
});
