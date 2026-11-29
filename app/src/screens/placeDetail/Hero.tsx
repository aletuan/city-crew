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
// "City Crew pick" for a featured place. On the right the count, which
// leads with the mark for opening: it and the photograph both open the
// photographs to the whole screen (`PhotoViewer`) — see `PageCount`.
// Nothing at the top right: the bookmark stood there, as on a card, until
// Save became a part of the pill under the photograph (`Actions`).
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

import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCarousel from '../../components/PhotoCarousel';
import PhotoViewer from '../../components/PhotoViewer';
import { Glyph, ICON } from '../../components/ui/glyph';
import { photosOf, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { colors, display, font, onPhoto, photoSheet, space } from '../../theme';
import { useGoogleScore } from './googleScore';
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

export function PlaceHero({ place, name, title, width, height, page: at, onPage, scrollKey }: {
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
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const photos = photosOf(place);
  const google = useGoogleScore(place);
  // The photograph the whole screen shows, null while it is shut. Its
  // own from the moment it opens: the strip underneath does not follow
  // it, so the strip is where it was left when this closes.
  const [viewing, setViewing] = useState<number | null>(null);
  const open = () => setViewing(Math.min(at, photos.length - 1));
  const close = () => setViewing(null);
  const openLabel = t('See the photos full screen', 'Xem ảnh toàn màn hình', '写真を全画面で見る', '全屏查看照片', '全螢幕檢視照片');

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
          onOpen={open}
          openLabel={openLabel}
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
      <Modal visible={viewing !== null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        {viewing !== null ? (
          <PhotoViewer
            photos={photos.map((ph) => ({ id: ph.photo_uri, photo_uri: ph.photo_uri, credit: ph.attribution_name }))}
            index={viewing}
            onIndex={setViewing}
            onClose={close}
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
