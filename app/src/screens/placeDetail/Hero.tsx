// The place's photographs, at the head of its page: a square to the
// screen's edges and under the clock, with the page risen over its foot
// as a sheet (owner, 29 Nov 2026).
//
// ── why a square, to the edges ──
//
// It was a card inside the page's margins at 5:8, wide — 386 x 241 on a
// 430pt phone, the same frame the place's card wears in a list. The
// owner wanted the photograph "bigger and covering more", and the two
// pages of one place to match.
//
// What the frame costs a photograph, measured on the 1,174 of the
// catalog's 12,402 that have a size on record (28 Nov 2026; 49% upright,
// 42% wide, 9% square — and about 58% upright once the sample is weighed
// by where the photographs come from, since readers' own are 90%
// upright and under-counted in it):
//   - 5:8 wide keeps 47% of an upright 3:4 photograph's height;
//   - a square keeps 75% of an upright 3:4 and 75% of a wide 4:3;
//   - 4:5 upright, the owner's first thought, keeps 94% of the upright
//     and 60% of the wide — and more than half the covers chosen so far
//     are wide (53% of 187), chosen for the frame that was.
// A square is the frame that is fair to both, and needs nothing to be
// known about a photograph before it is shown. 4:5 comes back into
// reach when every photograph's size is on record and a page can lead
// with an upright one; 99% have none today.
//
// On a 430 x 932 phone the square is 46% of the screen. It is held to
// 58% of the window's height, which only a window squarer than any
// phone this app runs on would reach; the name, the kinds and Check in
// stay on the first screen on a 375 x 667 one (computed, not seen).
//
// ── what is on it ──
//
// At its foot, on the left: the place's name, and under it Google's
// score with whose it is ("★ 4.4 · 4.2k on Google"); over the name,
// "City Crew pick" for a featured place. On the right the count of its
// photographs. At the top the bar's two discs: the way back, and the
// zoom (`PlaceZoom`), which opens the photographs to the whole screen
// (`PhotoViewer`) as a press on a photograph does.
//
// The zoom was the count's own mark for a morning — "⤢ 1 / 8", a press —
// so the photograph carried no fourth mark. The bookmark has since left
// the top right corner for the pill under the photograph (`Actions`),
// and the owner moved the zoom there (29 Nov 2026): a control among the
// bar's controls, where a reader looks for one, and the count back to
// being a count.
//
// The name was on the sheet under the photograph, and the score a pill
// on it as on the place's card, for a morning (29 Nov 2026). On the
// phone the head under the photograph was three thin rows and a slab of
// a button — the owner: "empty? or heavy?" — and the score had lost the
// word for whose it is. On the photograph the two are one block, as a
// person's name is on their cover and Explore's headline on its hero,
// and the sheet opens on what there is to do.
//
// What it costs is the foot of the photograph: white type needs a dark
// under it whatever the picture, so the scrim there is `FOOT_SCRIM`,
// the strength a person's cover has under its words (54%), at strength
// from over a two-line name down. It was 34% under two small pills.
// Not seen on a phone against a pale photograph: the figure is the
// person page's, not one tuned here.
//
// No ribbon for the hours: the hours' own row is on this page.
//
// ── the sheet ──
//
// `photoSheet`, the pair Explore's hero and a person's cover end on, so
// the three photographs that run to the screen's edges end one way. The
// page's ground, flat: the page's glow (`AmbientWarmth`) begins at the
// photograph's foot on this screen, under the sheet, so there is no
// glow for a flat strip to cut across, as there is on Explore.
//
// Not seen on a phone.

import React, { useContext, useRef } from 'react';
import { Animated, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCarousel from '../../components/PhotoCarousel';
import PhotoViewer from '../../components/PhotoViewer';
import { BarInk, PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { CHIP_H, CHIP_SLOP } from '../../components/ui/layout';
import { placeIn, type PlaceTrail } from '../../lib/placeTrail';
import { photosOf, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { colors, display, font, onPhoto, photoSheet, radius, space } from '../../theme';
import type { CheckinControl } from './CheckinPill';
import { useGoogleScore } from './googleScore';
import { TrailStrip } from './Trail';
import { s as page } from './styles';

/** The photograph's share of the window's height at most — see the head
 *  of the file. */
const MOST_OF_WINDOW = 0.58;

/** The hero's height for a window: a square, held to `MOST_OF_WINDOW`. */
export function heroHeight(width: number, height: number): number {
  return Math.min(width, Math.round(height * MOST_OF_WINDOW));
}

/** How far the marks on the photograph's foot stand over it: clear of
 *  the sheet, and the 12 a mark keeps from an edge. */
const MARK_BOTTOM = photoSheet.rise + 12;

/** The dark under the words — see the head of the file. 168 tall: from
 *  the photograph's foot to 30 over a two-line name's top (30 + 28 + 28
 *  + 4 + 18 + the pick's 22 is 130), at strength over the lower two
 *  thirds, where the words are. */
const FOOT_SCRIM_H = 168;
const FOOT_SCRIM = ['rgba(10,11,10,0)', 'rgba(10,11,10,0.54)', 'rgba(10,11,10,0.54)'] as const;
const FOOT_SCRIM_AT = [0, 0.34, 1] as const;

/** What the words leave the count at the photograph's right: its pill
 *  ("⤢ 12 / 12" is about 78 wide), the margin, and 12 between. */
const COUNT_ROOM = 78 + space.page + 12;

/**
 * The zoom, as the bar's one tool over the photograph: a glyph in a disc
 * of glass, the way back's twin at the other corner. The bar lends its
 * ink (`BarInk`) and the disc its fade, as the bookmark had them here.
 */
export function PlaceZoom({ onOpen, glass }: {
  onOpen: () => void;
  /** The disc's fade as the photograph leaves the bar (`usePastCover`). */
  glass: Animated.AnimatedInterpolation<number>;
}) {
  const { t } = useI18n();
  const ink = useContext(BarInk);
  return (
    <View style={s.zoomBox}>
      <Animated.View style={[s.zoomDisc, { opacity: glass }]} pointerEvents="none" testID="detail-zoom-glass" />
      <PressableScale
        onPress={onOpen} scaleTo={0.9}
        contentStyle={s.zoomControl}
        accessibilityRole="button"
        accessibilityLabel={t('See the photos full screen', 'Xem ảnh toàn màn hình', '写真を全画面で見る', '全屏查看照片', '全螢幕檢視照片')}
        testID="detail-zoom"
      >
        <Glyph name="expand-outline" size={ICON.action} color={ink ?? colors.text} />
      </PressableScale>
    </View>
  );
}

/**
 * Check in over the photographs: the page's own button, lent, on glass
 * as the × beside it is. Not the accent — nothing on a photograph is —
 * and not green, which on this page is a visit already made.
 */
function ViewerCheckin({ checkin, onPress }: { checkin: CheckinControl; onPress: () => void }) {
  const { t } = useI18n();
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      hitSlop={CHIP_SLOP}
      accessibilityRole="button"
      accessibilityLabel={checkin.worn
        ? t('Visited — options', 'Đã qua — tuỳ chọn', '訪問済み — オプション', '已打卡 — 选项', '已打卡 — 選項')
        : t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
      contentStyle={s.viewerCheckin}
      testID={checkin.worn ? 'viewer-checked-in' : 'viewer-checkin'}
    >
      <Glyph name={checkin.worn ? 'checkmark-circle' : 'checkmark-circle-outline'} size={ICON.text} color={onPhoto.text} />
      <Text style={s.viewerCheckinText}>
        {checkin.worn ? t('Visited', 'Đã qua', '訪問済み', '已打卡', '已打卡') : t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
      </Text>
    </PressableScale>
  );
}

export function PlaceHero({ place, name, title, width, height, page: at, onPage, scrollKey, viewing, onViewing, trail, onGo, checkin, photosPending }: {
  place: Place;
  /** The place's whole name, for what VoiceOver says of a photograph. */
  name: string;
  /** The brand, as it is printed: the page's heading. */
  title: string;
  width: number;
  height: number;
  /** The photograph the strip is on, held by the screen. */
  page: number;
  onPage: (i: number) => void;
  /** Remounts the strip when the cover changes under it. */
  scrollKey: string;
  /**
   * The photograph the whole screen shows, null while it is shut. The
   * screen's, because two things open it: a press on a photograph, here,
   * and the zoom in the bar (`PlaceZoom`). Its own from the moment it
   * opens: the strip underneath does not follow it, so the strip is
   * where it was left when this closes.
   */
  viewing: number | null;
  onViewing: (i: number | null) => void;
  /** The list the place was opened from, and the way to another of its
   *  places: the strip over the photographs (`Trail`). */
  trail: PlaceTrail | undefined;
  onGo: (slug: string) => void;
  /** The page's check-in button, lent (`CheckinPill`): the one control
   *  over the photographs. Null while the switch keeps it off the page. */
  checkin: CheckinControl | null;
  /** The rest of the photographs are on their way (`usePlaceLookup`):
   *  the whole screen does not count them until they are here. */
  photosPending: boolean;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const photos = photosOf(place);
  const google = useGoogleScore(place);
  const open = () => onViewing(Math.min(at, photos.length - 1));
  const close = () => onViewing(null);
  // Check in from over the photographs: they are put away first, and
  // the press is made once they have gone. What the press opens is a
  // sheet of the page's own, and iOS will not raise one sheet while
  // another is still on its way down — the second is simply not shown.
  // So the press waits for `onDismiss`, which only iOS reports;
  // elsewhere it is made at once.
  const pending = useRef<(() => void) | null>(null);
  const settle = () => {
    const press = pending.current;
    pending.current = null;
    press?.();
  };
  const checkInFromHere = () => {
    pending.current = checkin?.press ?? null;
    close();
    if (Platform.OS !== 'ios') settle();
  };

  const overlays = (
    <>
      {/* Under the clock and the bar's two discs, whatever the
          photograph is; and under the marks on its foot. */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(10,11,10,0.45)', 'rgba(10,11,10,0)']}
        style={[s.scrimTop, { height: insets.top + 64 }]}
        testID="detail-hero-scrim-top"
      />
      <LinearGradient
        pointerEvents="none"
        colors={FOOT_SCRIM}
        locations={FOOT_SCRIM_AT}
        style={s.scrimFoot}
        testID="detail-hero-scrim-foot"
      />
    </>
  );

  return (
    <View style={[s.wrap, { height }]} testID="detail-hero">
      {photos.length > 0 ? (
        <PhotoCarousel
          pages={photos}
          page={at}
          onPage={onPage}
          width={width}
          height={height}
          scrollKey={scrollKey}
          countRight={space.page}
          countBottom={MARK_BOTTOM}
          attrStyle={[page.attr, s.attr]}
          attributionOf={(ph) => ph.attribution_name}
          testID="detail-photos"
          renderPage={(ph, i, size) => (
            <Pressable
              key={ph.photo_uri}
              onPress={open}
              accessibilityRole="imagebutton"
              accessibilityLabel={t(
                `Photo ${i + 1} of ${photos.length} of ${name}`,
                `Ảnh ${i + 1}/${photos.length} của ${name}`,
                `${name}の写真 ${i + 1}/${photos.length}`,
                `${name}的照片，第 ${i + 1} 张，共 ${photos.length} 张`, `${name}的照片，第 ${i + 1} 張，共 ${photos.length} 張`,
              )}
              testID={i === 0 ? 'detail-photo' : undefined}
            >
              <Image source={{ uri: ph.photo_uri }} style={[page.hero, size]} contentFit="cover" transition={200} />
            </Pressable>
          )}
        >
          {overlays}
        </PhotoCarousel>
      ) : (
        <>
          <View style={[page.heroFallback, s.none, { width, height }]} testID="detail-no-photo">
            <Text style={{ fontSize: 64 }}>{place.emoji ?? '📍'}</Text>
          </View>
          {overlays}
        </>
      )}
      {/* The words, over the photograph and not in the way of it: a
          press here is the photograph's. */}
      <View style={s.words} pointerEvents="none" testID="detail-words">
        {/* "City Crew pick": `is_featured` chose Explore's hero and was
            said nowhere else until 12 Oct 2026. An eyebrow over the
            name since 14 Oct — "chosen" is a claim about the place, and
            the name is what the place is called — and so it goes where
            the name goes. In the photograph's ink: the accent is not
            legible over a picture. */}
        {place.is_featured ? (
          <View style={s.pick} testID="detail-pick">
            <Glyph name="ribbon-outline" size={ICON.meta} color={onPhoto.text} />
            <Text style={s.pickText}>{t('City Crew pick', 'City Crew chọn', 'City Crew のおすすめ', 'City Crew 精选', 'City Crew 精選')}</Text>
          </View>
        ) : null}
        <Text style={s.name} numberOfLines={2} accessibilityRole="header" testID="detail-name">{title}</Text>
        {google ? (
          <View style={s.score} accessible accessibilityRole="text" accessibilityLabel={google.spoken} testID="detail-rating">
            <Text style={s.star}>★</Text>
            <Text style={s.scoreText} numberOfLines={1}>{google.line}</Text>
          </View>
        ) : null}
      </View>
      <View style={s.sheet} pointerEvents="none" testID="detail-sheet" />
      {/* Never up over nothing: a place come to from another's
          photographs with none of its own is its page, and a modal with
          nothing in it would only take the page's touches. */}
      <Modal visible={viewing !== null && photos.length > 0} transparent animationType="fade" onRequestClose={close} onDismiss={settle} statusBarTranslucent>
        {viewing !== null ? (
          <PhotoViewer
            // Going to another of the list's places from here keeps
            // the view up: its pages begin again and fade in, and the
            // strip at its foot slides along (`PhotoViewer`, `Trail`).
            setKey={place.slug}
            photos={photos.map((ph) => ({ id: ph.photo_uri, photo_uri: ph.photo_uri, credit: ph.attribution_name }))}
            index={viewing}
            onIndex={onViewing}
            onClose={close}
            title={title}
            countPending={photosPending}
            action={checkin ? <ViewerCheckin checkin={checkin} onPress={checkInFromHere} /> : undefined}
            foot={placeIn(trail, place.slug) !== null ? <TrailStrip trail={trail} slug={place.slug} onGo={onGo} /> : undefined}
          />
        ) : null}
      </Modal>
    </View>
  );
}

/** The person page's shadow under words on a cover. */
const WORD_SHADOW = { textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 } as const;

const s = StyleSheet.create({
  // To the screen's edges, square-cornered: the sheet ends it. Dark
  // under the photograph while it arrives, as a person's cover is: the
  // clock and the bar's glyphs over it are light.
  wrap: { overflow: 'hidden', backgroundColor: '#1C1D1C' },
  // No photograph: the place's emoji on the same dark, for the same ink.
  none: { backgroundColor: '#1C1D1C' },
  scrimTop: { position: 'absolute', left: 0, right: 0, top: 0 },
  // `ViewerCheckin`: a choice's 32, 44 to the thumb with its slop.
  viewerCheckin: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: CHIP_H,
    paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)',
  },
  viewerCheckinText: { color: onPhoto.text, fontSize: 13, fontWeight: font.semibold },
  // The way back's box, mirrored: the control's 44 less 4 a side is the
  // disc, and the disc's edge is 4 inside the page's margin.
  zoomBox: { marginRight: -4 },
  zoomControl: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  zoomDisc: { position: 'absolute', left: 4, top: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.42)' },
  scrimFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOT_SCRIM_H },
  words: { position: 'absolute', left: space.page, right: COUNT_ROOM, bottom: MARK_BOTTOM },
  // A person's name on their cover, to the point (`PersonScreen`): 22 on
  // a 28 line, with its shadow for the letter on one bright spot. Two
  // lines at most; in Space Grotesk Bold 4.7% of the 1,606 published
  // names took two at the page's full column, and the count's room
  // takes 96 of it here, so more will (not counted).
  name: {
    color: onPhoto.text, fontSize: 22, lineHeight: 28, fontFamily: display.bold, letterSpacing: 0.2,
    ...WORD_SHADOW,
  },
  // 4 under the name: one block with it.
  score: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  star: { color: onPhoto.star, fontSize: 13, ...WORD_SHADOW },
  scoreText: { flexShrink: 1, color: onPhoto.text, fontSize: 13, lineHeight: 18, fontWeight: font.medium, ...WORD_SHADOW },
  // The eyebrow: spaced caps at 12, 4 over the name.
  pick: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  pickText: { color: onPhoto.text, fontSize: 12, fontWeight: font.semibold, letterSpacing: 0.8, textTransform: 'uppercase', ...WORD_SHADOW },
  // The credit keeps its seat over the count, moved in to the page's
  // margin and up over the sheet with it.
  attr: { right: space.page, bottom: MARK_BOTTOM + 28 + 6 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: photoSheet.rise,
    backgroundColor: colors.bg,
    borderTopLeftRadius: photoSheet.round, borderTopRightRadius: photoSheet.round,
  },
});
