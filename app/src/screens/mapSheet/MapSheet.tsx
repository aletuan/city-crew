// The map's card, pulled up into a sheet (owner, 9–10 Dec 2026).
//
// A pin's card said enough to recognise a place and not enough to choose
// it: choosing meant the place's page and back, once a place, and the map
// gone each time. Pulled up, the card grows downward into three more
// photographs, the place's words, the newest guests' words and the place
// page's own pill — over a map that is still there, and turned from place
// to place by the same sideways swipe as the card (`MapDeck`, which rows
// these as it rowed cards).
//
// ── decided with the owner, from drawings ──
//
// - **Two heights and no third.** The card, and a sheet. Full-screen is
//   the place's page, which exists; a third stop would be that page built
//   twice. A press on the head or a photograph opens the page, as a press
//   on the card always did.
// - **A fixed height** (`SHEET_SHARE` of the window), whatever the place
//   has to show. Sized to its words, a place with two reviews stood a
//   fifth taller than one with none: the map would shift under every
//   swipe and the pin end up at its top edge. What a place lacks is given
//   to its photographs and its words (`roomy`). Half the window, down
//   from 55% the day it was first under a thumb (10 Dec 2026): his
//   screenshot had a place with one review standing over 80pt of nothing.
//   Offered a sheet as tall as its words under a fixed map, he kept the
//   fixed height and asked for less of it. By the app's own sizes on his
//   852pt phone a place with no review wants 385–420pt and one with a
//   review about 450: at 45% the review is under the fold, which is the
//   thing the sheet is for; at 50% (426) the worst is 40pt spare, and a
//   line saying nobody has checked in stands in it. Sums, not measures.
// - **Photographs, then words, then guests.** Not a grid — it is the
//   page's job — and not a list of check-ins: 115 visits over Hà Nội's
//   584 places and 64 over Sài Gòn's 612 (9 Dec 2026), so for most places
//   that list is a blank, where nearly every place has photographs.
// - **Three tiles that do not scroll.** A strip that slid sideways inside
//   a sheet that turns sideways is two meanings for one movement. The
//   last tile says how many more there are.
// - **The place page's pill** (`PlaceActions`), not buttons of this
//   sheet's own: Check in, Directions, Save, one pill, pinned at the foot
//   so it is where the thumb left it on the last place.
//
// ── what is asked, and when ──
//
// One call a place (`place_glance`), and only of the place the deck has
// come to rest on for `SETTLE_MS`: a reader flicking past four cards asks
// about none of them. The places either side are asked about at the same
// time and their photographs fetched, so a turn of the page either way
// is drawn, not loaded. The cover is the card's and already here.
//
// Resting gates the asking, not the drawing. The first build drew a
// place beside the one at rest as an empty shell, built its body when
// the deck stopped on it, and then waited the quarter-second before
// reading an answer it already held: the owner's recording of 10 Dec
// 2026 has 0.90, 0.90 and 0.95 s of white sheet after each of three
// swipes (measured off it at 20 frames a second). Every place in the
// row now has its body — its words and the pill are the place's own and
// cost nothing — and draws what is held for it the moment it is.
//
// Measured 9 Dec 2026, on 13,912 stored photographs: 167 KB on average,
// 235 KB at the 90th percentile — so about half a megabyte a place for
// the three tiles, whatever the place's count (a median of 6, 43 at
// most). There is no smaller rendition to ask for; that is the next thing
// to buy if this is used.
//
// ── the tab, and the pull ──
//
// Seen on a phone on 10 Dec 2026, by the owner, and hard: three and a
// half seconds of his recording go by before the sheet rises. It had a
// grab bar 17pt tall and a pull that counted from 24pt, asked for only
// once the card's own press and the deck's scroll had had their say.
//
// So the handle is a tab that stands up out of the card's top edge with
// a chevron on it (his pick of four drawings: a lettered band cost every
// card 30pt; a chevron in Directions' place cost Directions a press; the
// words at the card's foot were his second) — a thing that is plainly
// pressed, 56 by 44 to the finger. And the pull is asked for first
// (`…Capture`) across the whole head, from 12pt.
//
// The tab is a bump on the card's edge, not a pill laid over it (owner,
// 10 Dec 2026, from a sample of his own, the evening it shipped): the
// half that lay on the card drew an oval's lower edge across the card's
// head. So what is drawn is under the shell, which covers that half; a
// patch of the card's ground takes the shell's hairline out from under
// it, so the two read as one outline; and the chevron — up to open, down
// to close — sits in the half that shows. What is pressed is a clear
// seat over all of it, 56 by 44.
//
// No "3/7" (it was on a collection's cards): it sat under Directions'
// disc, and the owner had no use for it.
//
// Still behind `map_sheet`: the second pass has not been under a thumb.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutAnimation, PanResponder, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { Image } from 'expo-image';
import { PressableScale, useReducedMotion } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { Avatar } from '../../components/ui/surfaces';
import { dayLabel } from '../../lib/ago';
import { useSession } from '../../lib/auth';
import { useCity } from '../../lib/city';
import { coverOf, usePlaceGlance, type Place, type PlaceGlance } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { localized } from '../../lib/localized';
import { useSaveActions } from '../../lib/save';
import { useFlag } from '../../lib/useFlag';
import { colors, font, radius, space } from '../../theme';
import { PlaceActions } from '../placeDetail/Actions';
import { CheckinPill } from '../placeDetail/CheckinPill';

/** The sheet's share of the window's height (owner, 10 Dec 2026; see
 *  "a fixed height" above). */
export const SHEET_SHARE = 0.5;
/** How long the deck rests on a place before the place is asked about. */
export const SETTLE_MS = 250;
/** How far a finger travels before the head is pulled rather than pressed.
 *  24 until it was tried (10 Dec 2026). */
const PULL = 12;
/** The card's own height, for what the sheet adds to it on the map. */
const CARD_H = 108;
/** How far the tab stands above the card's edge; the row leaves it room. */
const TAB_RISE = 14;
const TAB_W = 56;
/** Between the sheet's top edge and the chosen pin, so the pin is not
 *  parked against the tab (the same recording). Not seen with it. */
const PIN_CLEAR = 24;

/** A pull, not a press that wobbled and not the deck's sideways swipe:
 *  past the jitter, and half again as far up or down as across. */
export const wantsPull = (g: { dx: number; dy: number }) => Math.abs(g.dy) > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5;
/** Where a pull let go: far enough up, far enough down, or neither. */
export const pullOf = (g: { dy: number }): 'up' | 'down' | null => (g.dy <= -PULL ? 'up' : g.dy >= PULL ? 'down' : null);

export type MapSheetState = {
  /** The switch: off, the card is the card it was. */
  on: boolean;
  up: boolean;
  setUp: (up: boolean) => void;
  /** The sheet's height when up. */
  height: number;
  /** What the map must clear beyond the card, with the sheet up. */
  rise: number;
};

/** One sheet a map: up or down for the map, not for a place — a reader
 *  who pulled it up to compare wants it up on the next place too. */
export function useMapSheet(): MapSheetState {
  const on = useFlag('map_sheet');
  const still = useReducedMotion();
  const { height: win } = useWindowDimensions();
  const [raised, setRaised] = useState(false);
  const height = Math.round(win * SHEET_SHARE);
  const up = on && raised;
  return useMemo(() => ({
    on,
    up,
    setUp: (next: boolean) => {
      // The system's own ease on what the change lays out again: the
      // sheet's height, and the strip it stands in.
      if (!still) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setRaised(next);
    },
    height,
    rise: up ? Math.max(height - CARD_H, 0) + PIN_CLEAR : 0,
  }), [on, up, still, height]);
}

/** Three tiles: the photographs after the cover. Blank while they come,
 *  and for a place that has none — the row keeps its height either way,
 *  so what is under it does not jump when they land. */
function Tiles({ glance, roomy, onOpen }: { glance: PlaceGlance | null; roomy: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  const photos = glance?.photos ?? [];
  // The cover is the card's; these are the next three; the rest is said.
  const more = glance ? Math.max(glance.photoCount - 1 - photos.length, 0) : 0;
  if (glance && photos.length === 0) return null;
  return (
    <View style={s.tiles} testID="map-sheet-tiles">
      {[0, 1, 2].map((i) => {
        const photo = photos[i];
        const last = i === photos.length - 1;
        return (
          <View key={photo?.id ?? i} style={[s.tile, roomy && s.tileRoomy]}>
            {photo ? (
              <PressableScale
                onPress={onOpen}
                accessibilityRole="imagebutton"
                accessibilityLabel={last && more
                  ? t(`Photo, and ${more} more`, `Ảnh, và ${more} ảnh nữa`, `写真、ほか${more}枚`, `照片，另有 ${more} 张`, `照片，另有 ${more} 張`)
                  : t('Photo', 'Ảnh', '写真', '照片', '照片')}
                style={StyleSheet.absoluteFill}
                contentStyle={StyleSheet.absoluteFill}
                testID={`map-sheet-tile-${i}`}
              >
                <Image source={{ uri: photo.photo_uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={160} cachePolicy="memory-disk" />
                {last && more ? (
                  <View style={s.more}><Text style={s.moreText} testID="map-sheet-more">+{more}</Text></View>
                ) : null}
              </PressableScale>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** The newest guests' words, two lines each, under how many have been —
 *  or, where nobody has, a line saying so: it is what stands in the room
 *  the words would have taken, and it is the pill's Check in asked for.
 *  A place people have been to whose words this reader may not read (a
 *  guest reads nobody's) keeps its count and says nothing more. */
function Guests({ glance }: { glance: PlaceGlance }) {
  const { t, lang } = useI18n();
  if (!glance.count) {
    return <Text style={s.none} testID="map-sheet-none">{t('No check-ins here yet.', 'Chưa có check-in nào ở đây.', 'まだチェックインがありません。', '这里还没有人打卡。', '這裡還沒有人打卡。')}</Text>;
  }
  return (
    <View testID="map-sheet-guests">
      <Text style={s.section}>
        {t('Check-ins', 'Check-in', 'チェックイン', '打卡', '打卡')}{` · ${glance.count}`}
      </Text>
      {glance.visits.map((v, i) => (
        <View key={v.id} style={[s.guest, i > 0 && s.guestRule]}>
          <Avatar url={v.avatar_url} size={28} />
          <View style={s.guestBody}>
            <Text numberOfLines={1}>
              <Text style={s.who}>{v.handle}</Text>
              <Text style={s.day}>{`  ${dayLabel(v.day, new Date(), lang, t)}`}</Text>
            </Text>
            <Text style={s.note} numberOfLines={2}>{v.note}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The sheet under a card's head. Every place in the row has one; only
 *  the place the deck rests on asks anything (see "what is asked"). */
function Body({ place, active, beside, onOpen }: { place: Place; active: boolean; beside: readonly (string | null)[]; onOpen: () => void }) {
  const { lang } = useI18n();
  const reader = useSession().session?.user?.id ?? null;
  const { city } = useCity();
  const { save, askToSignIn } = useSaveActions();
  const showCheckin = useFlag('place_checkin');
  const [rested, setRested] = useState(false);
  useEffect(() => {
    if (!active) { setRested(false); return; }
    const id = setTimeout(() => setRested(true), SETTLE_MS);
    return () => clearTimeout(id);
  }, [active]);
  const asking = active && rested;
  const glance = usePlaceGlance(place.slug, reader, asking).data;
  const before = usePlaceGlance(asking ? beside[0] : null, reader).data;
  const after = usePlaceGlance(asking ? beside[1] : null, reader).data;
  useEffect(() => {
    const urls = [...(before?.photos ?? []), ...(after?.photos ?? [])].map((p) => p.photo_uri);
    // A failure is a tile that loads when it is shown.
    if (urls.length) Image.prefetch(urls, 'memory-disk').catch(() => {});
  }, [before, after]);

  const desc = localized(place, 'desc', lang);
  const name = localized(place, 'name', lang);
  // Nobody's words to show: their room goes to the photographs and the
  // place's own words. Decided once the answer is in, so a place that
  // has guests does not draw tall tiles and then shrink them.
  const roomy = !!glance && glance.visits.length === 0;
  return (
    <>
      <ScrollView style={s.body} contentContainerStyle={s.bodyContent} showsVerticalScrollIndicator={false} testID="map-sheet-body">
        <Tiles glance={glance} roomy={roomy} onOpen={onOpen} />
        {desc ? <Text style={s.desc} numberOfLines={roomy ? 4 : 2} testID="map-sheet-desc">{desc}</Text> : null}
        {glance ? <Guests glance={glance} /> : null}
      </ScrollView>
      <View style={s.foot}>
        <PlaceActions
          place={place}
          onSave={() => save(place)}
          checkin={showCheckin ? (
            <CheckinPill
              place={place} name={name} cover={coverOf(place)?.photo_uri ?? null}
              cityId={place.city_id ?? city?.id ?? null} askToSignIn={askToSignIn}
            />
          ) : undefined}
        />
      </View>
    </>
  );
}

/**
 * A place's card in its shell: a tab, the card as its head, and — up —
 * the sheet's body under it.
 *
 * `children` is the card, drawn bare (`MapPlaceCard`'s `bare`): the shell
 * is the ground and the edge now.
 */
const NOBODY: readonly (string | null)[] = [null, null];

export function MapSheetCard({ sheet, place, active, beside = NOBODY, inset = true, onOpen, children }: {
  sheet: MapSheetState;
  place: Place;
  /** The place the deck rests on (always, for a card alone). */
  active: boolean;
  /** The places a swipe would land on, back and forward, to be ready
   *  for either. */
  beside?: readonly (string | null)[];
  inset?: boolean;
  onOpen: () => void;
  children: React.ReactElement;
}) {
  const { t } = useI18n();
  const { up, setUp } = sheet;
  const now = useRef({ up, setUp });
  now.current = { up, setUp };
  // A vertical pull anywhere on the head, asked for before the card's
  // press or the deck's scroll can take the touch; sideways stays theirs.
  const pull = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_e, g) => wantsPull(g),
    onPanResponderRelease: (_e, g) => {
      const to = pullOf(g);
      if (to === 'up' && !now.current.up) now.current.setUp(true);
      else if (to === 'down' && now.current.up) now.current.setUp(false);
    },
  })).current;
  return (
    <View style={[s.room, inset && s.gutter]}>
      {/* Under the shell: only the half above the card's edge shows. */}
      <View style={s.tabSeat} pointerEvents="none">
        <View style={s.bump} testID="map-sheet-bump" />
      </View>
      <View style={[s.shell, up && { height: sheet.height }]} testID="map-sheet">
        <View {...pull.panHandlers}>{children}</View>
        {up ? <Body key={place.slug} place={place} active={active} beside={beside} onOpen={onOpen} /> : null}
      </View>
      {/* Over the shell: its top hairline, taken out from under the bump. */}
      <View style={s.tabSeat} pointerEvents="none">
        <View style={s.patch} testID="map-sheet-patch" />
      </View>
      <PressableScale
        onPress={() => setUp(!up)}
        haptic="selection"
        hitSlop={TAB_SLOP}
        accessibilityRole="button"
        accessibilityLabel={up
          ? t('Show less', 'Thu gọn', '閉じる', '收起', '收起')
          : t('Show more about this place', 'Xem thêm về địa điểm này', 'この場所をもっと見る', '查看这个地点的更多信息', '檢視這個地點的更多資訊')}
        accessibilityState={{ expanded: up }}
        style={s.tabSeat}
        contentStyle={s.tab}
        testID="map-sheet-handle"
      >
        <Glyph name={up ? 'chevron-down' : 'chevron-up'} size={ICON.meta} color={colors.textSecondary} />
      </PressableScale>
    </View>
  );
}

/** The seat is the half that shows, 56 by 14; this makes it 56 by 44 to
 *  the finger, most of it down over the card's own top margin. */
const TAB_SLOP = { top: 8, bottom: 22 };

const s = StyleSheet.create({
  gutter: { marginHorizontal: space.page },
  // The card's own ground and edge (`MapPlaceCard` › `card`), which the
  // bare card inside no longer draws.
  shell: {
    backgroundColor: colors.bgElevated, borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlassSoft,
    overflow: 'hidden',
  },
  // Room above the shell for the tab to stand in: a row of these clips
  // at its own edge (`MapDeck`'s list), and a tab drawn outside its item
  // would be cut off at the card's.
  room: { paddingTop: TAB_RISE },
  // Centred on the shell's top edge.
  tabSeat: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  // A whole pill, of which the shell covers the lower half: the card's
  // ground, edged as the card is.
  bump: {
    width: TAB_W, height: TAB_RISE * 2, borderRadius: TAB_RISE,
    backgroundColor: colors.bgElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlassSoft,
  },
  // The card's ground over the shell's top edge, between the bump's two
  // sides: a point tall is enough to cover a hairline at any scale.
  patch: { marginTop: TAB_RISE - 0.5, width: TAB_W - 2, height: 1.5, backgroundColor: colors.bgElevated },
  // What is pressed and where the chevron stands: the half that shows.
  tab: { width: TAB_W, height: TAB_RISE, alignItems: 'center', justifyContent: 'center', paddingTop: 2 },
  none: { marginTop: 12, color: colors.textTertiary, fontSize: 13 },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 12, paddingBottom: 8 },
  tiles: { flexDirection: 'row', gap: 6, marginTop: 4 },
  tile: { flex: 1, aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceCard },
  tileRoomy: { aspectRatio: 0.82 },
  more: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,11,10,0.45)' },
  moreText: { color: '#FFFFFF', fontSize: 17, fontWeight: font.semibold },
  desc: { marginTop: 12, color: colors.text, fontSize: 14, lineHeight: 20 },
  section: { marginTop: 14, color: colors.textSecondary, fontSize: 12, fontWeight: font.semibold, letterSpacing: 0.4, textTransform: 'uppercase' },
  guest: { flexDirection: 'row', gap: 10, paddingVertical: 8 },
  guestRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderGlass },
  guestBody: { flex: 1 },
  who: { color: colors.text, fontSize: 13, fontWeight: font.semibold },
  day: { color: colors.textTertiary, fontSize: 12 },
  note: { marginTop: 2, color: colors.text, fontSize: 13, lineHeight: 18 },
  // The pill's seat: the sheet's margins, and the same under it.
  foot: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 },
});
