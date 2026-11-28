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
// The marks a place's card has, where the card has them: the score at
// the bottom left (`RatingPill`), the bookmark at the top right (the
// bar's, `PlaceBar`), the count at the bottom right. No ribbon for the
// hours: the hours' own row is on this page. The count leads with the
// mark for opening, and it and the photograph both open the photographs
// to the whole screen (`PhotoViewer`) — see `PageCount`.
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
import RatingPill from '../../components/RatingPill';
import { photosOf, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { colors, photoSheet, space } from '../../theme';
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

export function PlaceHero({ place, name, width, height, page: at, onPage, scrollKey }: {
  place: Place;
  /** The place's whole name, for what VoiceOver says of a photograph. */
  name: string;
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
        colors={['transparent', 'rgba(10,11,10,0.34)']}
        style={page.heroScrimBottom}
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
      <RatingPill
        rating={place.rating}
        count={place.rating_count}
        left={space.page}
        bottom={MARK_BOTTOM}
        label={google?.spoken}
        testID="detail-rating"
      />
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

const s = StyleSheet.create({
  // To the screen's edges, square-cornered: the sheet ends it. Dark
  // under the photograph while it arrives, as a person's cover is: the
  // clock and the bar's glyphs over it are light.
  wrap: { overflow: 'hidden', backgroundColor: '#1C1D1C' },
  // No photograph: the place's emoji on the same dark, for the same ink.
  none: { backgroundColor: '#1C1D1C' },
  scrimTop: { position: 'absolute', left: 0, right: 0, top: 0 },
  // The credit keeps its seat over the count, moved in to the page's
  // margin and up over the sheet with it.
  attr: { right: space.page, bottom: MARK_BOTTOM + 28 + 6 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: photoSheet.rise,
    backgroundColor: colors.bg,
    borderTopLeftRadius: photoSheet.round, borderTopRightRadius: photoSheet.round,
  },
});
