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
// "City Crew pick" for a featured place. On the right the zoom, which
// opens the photographs to the whole screen (`PhotoViewer`) as a press
// on a photograph does. At the top the bar's discs — the way back, and
// the way to the list's next place when the place came from a list
// (`PlaceNext`) — and between them the photographs' dots (`PageCount`).
//
// The zoom has been three places. The count's own mark for a morning —
// "⤢ 1 / 8", a press — so the photograph carried no fourth mark. Then
// the bar's right corner (29 Nov 2026), once the bookmark had left it
// for the pill under the photograph (`Actions`): a control among the
// bar's controls. And on 5 Dec the foot's right, the seat the count
// left when it became dots at the top: the owner gave the bar's corner
// to walking the list, and the zoom is a thing done to the photograph
// it now stands on.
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
// ── over the photographs, on the whole screen ──
//
// The place's name, its count (a number there still), and the list's strip when there is a list
// (`PhotoViewer`, `Trail`). No Check in there. There was one for an
// afternoon, opposite the ×, as drawn the day before; the owner took it
// out once the view had a name and a strip (29 Nov 2026). Looking
// through photographs is what a reader does before going, and Check in
// is what they do there, from the page, one press after closing this.
// It also took a third of the bar from the name ("Cott.ON Hub
// (Coworking and C…"), and to open its sheet it had to put the
// photographs away first and wait for iOS to say they had gone — the
// one part of this view never seen working on a phone.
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

import React, { useContext } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCarousel from '../../components/PhotoCarousel';
import PhotoViewer from '../../components/PhotoViewer';
import { BarInk, PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { placeIn, type PlaceTrail } from '../../lib/placeTrail';
import { photosOf, type Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { colors, display, font, onPhoto, photoSheet, space } from '../../theme';
import { useGoogleScore } from './googleScore';
import { PAGE_COUNT_H } from '../../components/PageCount';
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

/** The zoom's disc on the photograph's foot. */
const ZOOM = 36;
/** What the words leave the zoom at the photograph's right: its disc,
 *  the margin, and 12 between. It was 78 for the count's pill; the name
 *  has 42 more of the column. */
const COUNT_ROOM = ZOOM + space.page + 12;

/**
 * The way to the list's next place, as the bar's tool over the
 * photograph: the way back's twin at the other corner (owner, 5 Dec
 * 2026). The bar lends its ink (`BarInk`) and the disc its fade, as the
 * zoom had them here until that day.
 *
 * ── why a bare arrow ──
 *
 * On 29 Nov the owner turned an arrow down for chips with a picture and
 * a name, so a reader would "know something of the places they are
 * about to go to" — and then put the chips behind the zoom, where a
 * recording of 5 Dec showed them unused: four places read in 17.8s,
 * each by going back to the grid and finding the next tile. A chip on
 * the page itself was drawn (thumb, "Next", name) and the owner chose
 * the arrow: it costs the photograph nothing and has no name to cut.
 * The chips are still over the photographs for going anywhere in the
 * list; this goes one along, and VoiceOver is told where.
 *
 * It stays once the photograph has left the bar — a reader at the foot
 * of a place's page is the one who wants the next — where the zoom,
 * with nothing under the bar to open, went.
 */
export function PlaceNext({ name, onGo, glass }: {
  /** The next place, as its page will title it. */
  name: string;
  onGo: () => void;
  /** The disc's fade as the photograph leaves the bar (`usePastCover`). */
  glass: Animated.AnimatedInterpolation<number>;
}) {
  const { t } = useI18n();
  const ink = useContext(BarInk);
  return (
    <View style={s.nextBox}>
      <Animated.View style={[s.nextDisc, { opacity: glass }]} pointerEvents="none" testID="detail-next-glass" />
      <PressableScale
        onPress={onGo} scaleTo={0.9} haptic="selection"
        contentStyle={s.nextControl}
        accessibilityRole="button"
        accessibilityLabel={t(`Next place: ${name}`, `Địa điểm tiếp theo: ${name}`, `次のスポット：${name}`, `下一个地点：${name}`, `下一個地點：${name}`)}
        testID="detail-next"
      >
        <Glyph name="chevron-forward" size={ICON.nav} color={ink ?? colors.text} />
      </PressableScale>
    </View>
  );
}

export function PlaceHero({ place, name, title, width, height, page: at, onPage, scrollKey, viewing, onViewing, trail, onGo, photosPending }: {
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
   * and the zoom at its foot. Its own from the moment it
   * opens: the strip underneath does not follow it, so the strip is
   * where it was left when this closes.
   */
  viewing: number | null;
  onViewing: (i: number | null) => void;
  /** The list the place was opened from, and the way to another of its
   *  places: the strip over the photographs (`Trail`). */
  trail: PlaceTrail | undefined;
  onGo: (slug: string) => void;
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
          // Level with the bar's two discs: its row is 44 tall, 6 under
          // the clock, and the dots' capsule 20.
          countTop={insets.top + 6 + (44 - PAGE_COUNT_H) / 2}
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
      {/* The zoom, on the photograph it opens: at its foot's right, the
          seat the page count had until 5 Dec 2026, when the bar's right
          corner went to the list's next place (`PlaceNext`). None for a
          place with no photograph. A press on the photograph opens it
          too, as before. */}
      {photos.length > 0 ? (
        <PressableScale
          onPress={open} scaleTo={0.9}
          style={s.zoom}
          contentStyle={s.zoomDisc}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={t('See the photos full screen', 'Xem ảnh toàn màn hình', '写真を全画面で見る', '全屏查看照片', '全螢幕檢視照片')}
          testID="detail-zoom"
        >
          <Glyph name="expand-outline" size={ICON.action} color={onPhoto.text} />
        </PressableScale>
      ) : null}
      <View style={s.sheet} pointerEvents="none" testID="detail-sheet" />
      {/* Never up over nothing: a place come to from another's
          photographs with none of its own is its page, and a modal with
          nothing in it would only take the page's touches. */}
      <Modal visible={viewing !== null && photos.length > 0} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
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
  // The way back's box, mirrored: the control's 44 less 4 a side is the
  // disc, and the disc's edge is 4 inside the page's margin.
  nextBox: { marginRight: -4 },
  nextControl: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  nextDisc: { position: 'absolute', left: 4, top: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.42)' },
  // The zoom: the bar's disc and its glass, standing on the foot's marks.
  zoom: { position: 'absolute', right: space.page, bottom: MARK_BOTTOM },
  zoomDisc: { width: ZOOM, height: ZOOM, borderRadius: ZOOM / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.42)' },
  scrimFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOT_SCRIM_H },
  words: { position: 'absolute', left: space.page, right: COUNT_ROOM, bottom: MARK_BOTTOM },
  // A person's name on their cover, to the point (`PersonScreen`): 22 on
  // a 28 line, with its shadow for the letter on one bright spot. Two
  // lines at most; in Space Grotesk Bold 4.7% of the 1,606 published
  // names took two at the page's full column. The zoom's room takes 70
  // of it here (the count's took 112 until 5 Dec 2026), so some more
  // will (not counted).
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
  // The credit keeps its seat at the right, over the zoom now as it
  // was over the count: in to the page's margin and up over the sheet.
  attr: { right: space.page, bottom: MARK_BOTTOM + ZOOM + 6 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, height: photoSheet.rise,
    backgroundColor: colors.bg,
    borderTopLeftRadius: photoSheet.round, borderTopRightRadius: photoSheet.round,
  },
});
