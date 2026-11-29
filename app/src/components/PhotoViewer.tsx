// A gallery's photographs, one at a time and the whole screen each:
// swiped through, pinched to look closer, and read with their score
// (owner's design review, 16 Oct 2026, the fourth screen).
//
// ── what is here and what is not ──
//
// Looking only. The design drew a ⋯ in the corner for the cover, hide
// and delete; it was left off, because the sheet underneath already
// lists them and closing this lands on whichever photograph was being
// looked at — the same one tap away, from one place instead of two, and
// no delete within reach of a thumb that is swiping.
//
// ── the gestures, and why they are the platform's ──
//
// Paging is a horizontal ScrollView with `pagingEnabled`; the pinch is a
// ScrollView per page with a zoom scale, which on iOS is UIScrollView's
// own zoom — the one Photos uses — run natively, with no library to add
// and so no binary to ship. Android has no ScrollView zoom; there the
// pages still swipe and the pinch does nothing, and City Crew ships to
// iOS. A tap shows or hides the bar and the score, as Photos does, so a
// picture can be seen with nothing over it.
//
// No report here. K5 put a flag in the corner opposite the × for a
// check-in's photos; since 25 Nov 2026 a check-in is reported whole,
// from the ⋯ on its card (`person/CheckinAct`), and the owner had the
// second way to the same sheet taken out. That corner keeps the ×'s
// width empty, so the count stays centred.

import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Glyph } from './ui/glyph';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCredit from './PhotoCredit';
import { ScoreTen, ScoreWhy } from './PhotoScore';
import { PHOTO_DISC, PHOTO_GLYPH, PHOTO_SLOP, photoDisc, PressableScale } from './ui';
import type { GalleryPhoto } from '../lib/gallery';
import { useI18n } from '../lib/i18n';
import { font, onPhoto, radius, space } from '../theme';

/**
 * The page a pager has come to rest on, or null while it is between
 * pages. On a page means within a point of its offset: the scroll events
 * of a swipe pass through every offset between two pages and settle on
 * one exactly, so the index moves once the finger's work is done rather
 * than at the halfway mark, where a change of the frame's height would
 * jump under the finger. Shared with the sheet's own pager.
 */
export function settledPage(x: number, pageWidth: number, pages: number): number | null {
  if (pageWidth <= 0) return null;
  const i = Math.round(x / pageWidth);
  if (i < 0 || i >= pages || Math.abs(x - i * pageWidth) > 1) return null;
  return i;
}

/** How far a pinch may enlarge: enough to read a sign across a room,
 *  and short of the pixels running out on a 1,600-pixel Google photo. */
const MAX_ZOOM = 3;

/** How long a new set of photographs takes to come in: the modal's own
 *  fade is about this, and a place's page fades its name in the bar over
 *  the same order. Chosen by eye on a drawing, not measured on a phone. */
export const SET_FADE_MS = 220;

/** The bar's own height before it is measured: 8 over it, and the taller
 *  of its parts — the title's line and the count's under it, 38, against
 *  the ×'s 36. */
/** What the picture's frame keeps from the bar over it and the foot
 *  under it. It kept nothing at first, and on the owner's phone a tall
 *  photograph's edge stood against the count's own line above and the
 *  list's name below (screenshot, 29 Nov 2026: about a point each). 12,
 *  the step the foot keeps from the screen's safe edge. */
const FRAME_GAP = 12;
const BAR_PAD = 8;
const BAR_ROW = 38;

/** What the viewer draws of a photograph: a gallery's, or a visit's own
 *  (K4 of `docs/checkin-photos-plan.md`), whose link changes hourly and
 *  so is cached by the key it is handed rather than by its URL. */
export type ViewerPhoto = Pick<GalleryPhoto, 'id' | 'photo_uri'> & {
  score?: GalleryPhoto['score'];
  cacheKey?: string;
  /** Whose photograph it is, where one is owed (a place's own, from
   *  Google): printed under it whether or not the bar is showing — the
   *  credit goes wherever the picture does (`PhotoCredit`). */
  credit?: string | null;
};

export default function PhotoViewer({ photos, index, onIndex, onClose, title, action, foot, setKey, countPending = false }: {
  photos: ViewerPhoto[];
  /** The photograph shown, by its place in `photos`. */
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  /**
   * Whose photographs these are, over the count (a place's page, 29 Nov
   * 2026): a reader who goes from one place's photographs to the next
   * here has only this to say which place they are looking at.
   */
  title?: string;
  /** One control at the bar's right end, opposite the ×: the caller's,
   *  drawn and wired by it. Without one the × is balanced by a blank. */
  action?: React.ReactNode;
  /** A row of the caller's own at the foot, over the photograph: it
   *  comes and goes with the bar at a tap, and the credit stands on it. */
  foot?: React.ReactNode;
  /**
   * Whose set of photographs this is, when the caller can change it
   * while the view is up (a place's page going to the next place of a
   * list). On a change the pages begin again at `index`, and come in
   * over `SET_FADE_MS`; the bar and the foot stay as they are, so the
   * foot can move along its own list in its own time.
   *
   * The view was torn down and built again for each set at first (the
   * caller keyed it): a black screen for a beat, then the picture, and
   * the foot rebuilt from its start (owner's recording, 29 Nov 2026).
   */
  setKey?: string;
  /**
   * The set is still arriving: the count is not said until it has. A
   * place's page has the cover at once and the rest a beat later, and
   * "1/1" was on screen for that beat before "1/6" (owner's recording,
   * 29 Nov 2026) — one photograph, said of a place with six.
   */
  countPending?: boolean;
}) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [chrome, setChrome] = useState(true);
  // ── a frame between the bar and the foot ──
  //
  // With a title or a foot — a place's photographs — the picture is
  // drawn in what the two leave of the screen and not under them
  // (owner, 29 Nov 2026). It filled the screen, as it still does with
  // neither: a tall photograph ran up under the title and the clock,
  // white type on whatever the top of the picture was, and down under
  // the strip. A scrim across its top was the first answer; the owner's
  // was better — nothing is laid over the picture, and nothing of it is
  // darkened. What it costs is size, and only for a photograph taller
  // than the frame: on an 852pt phone about 615 are left, so a 9:16
  // photograph (699 at full width) is drawn at 88%, with 24 of black
  // either side; a 3:4 one (524) is as it was. Computed, not seen.
  //
  // The frame does not move when a tap puts the bar and the foot away:
  // the owner did not want the picture changing size under a finger.
  //
  // Both heights are measured; until they are, the bar's is what its
  // parts add up to and the foot's is nothing.
  const framed = !!title || !!foot;
  const [barH, setBarH] = useState(insets.top + BAR_PAD + BAR_ROW);
  const [footH, setFootH] = useState(0);
  const frame = framed
    ? { position: 'absolute' as const, left: 0, right: 0, top: barH + FRAME_GAP, bottom: (foot ? footH : insets.bottom) + FRAME_GAP }
    : StyleSheet.absoluteFill;
  // Where the pages start, fixed at opening — and again for each new
  // set: the offset is the finger's from then on, and moving it as the
  // index follows would fight it.
  const began = useRef({ set: setKey, at: index });
  const fade = useRef(new Animated.Value(1)).current;
  if (began.current.set !== setKey) began.current = { set: setKey, at: index };
  const start = began.current.at;
  // A new set comes in from nothing; the first is the modal's own fade.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: SET_FADE_MS, useNativeDriver: true }).start();
  }, [setKey, fade]);

  const p = photos[index];
  if (!p) return null;
  const count = `${index + 1}/${photos.length}`;

  return (
    <View style={s.root} testID="photo-viewer">
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} testID="photo-viewer-set">
      <ScrollView
        // Rebuilt for a new set, so its offset begins again.
        key={setKey}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: start * width, y: 0 }}
        scrollEventThrottle={16}
        onScroll={(e) => {
          const i = settledPage(e.nativeEvent.contentOffset.x, width, photos.length);
          if (i !== null && i !== index) onIndex(i);
        }}
        testID="photo-viewer-pager"
      >
        {photos.map((ph, i) => (
          <ScrollView
            key={ph.id}
            style={{ width, height }}
            contentContainerStyle={{ width, height }}
            minimumZoomScale={1}
            maximumZoomScale={MAX_ZOOM}
            centerContent
            bouncesZoom
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Pressable
              style={{ width, height }}
              onPress={() => setChrome((on) => !on)}
              accessibilityRole="image"
              accessibilityLabel={`${t('Photo', 'Ảnh', '写真', '照片', '照片')} ${i + 1}/${photos.length}`}
              testID={`photo-viewer-page-${ph.id}`}
            >
              <Image source={{ uri: ph.photo_uri, cacheKey: ph.cacheKey }} style={frame} contentFit="contain" transition={150} />
            </Pressable>
          </ScrollView>
        ))}
      </ScrollView>
      </Animated.View>

      {chrome && (
        <>
          <View
            style={[s.top, { paddingTop: insets.top + BAR_PAD }]}
            pointerEvents="box-none"
            onLayout={(e) => setBarH(e.nativeEvent.layout.height)}
            testID="photo-viewer-bar"
          >
            <PressableScale
              contentStyle={s.round}
              hitSlop={PHOTO_SLOP}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('Close', 'Đóng', '閉じる', '关闭', '關閉')}
              testID="photo-viewer-close"
            >
              <Glyph name="close" size={PHOTO_GLYPH} color={onPhoto.text} />
            </PressableScale>
            <View style={s.middle}>
              {title ? <Text style={s.title} numberOfLines={1} accessibilityRole="header" testID="photo-viewer-title">{title}</Text> : null}
              {/* The line is kept while the count waits, so the title
                  does not drop a line and come back. */}
              <Text style={title ? s.countUnder : s.count} testID="photo-viewer-count">{countPending ? ' ' : count}</Text>
            </View>
            {/* The ×'s width on the other side, so the count is centred;
                or the caller's one control, which sets its own. */}
            {action ? <View style={s.action}>{action}</View> : <View style={s.balance} testID="photo-viewer-balance" />}
          </View>

          {p.score?.aesthetic != null && (
            <View style={[s.bottom, { marginBottom: insets.bottom + 12 }]} testID="photo-viewer-score">
              <ScoreTen score={p.score} onDark />
              <ScoreWhy score={p.score} onDark />
            </View>
          )}
        </>
      )}
      {/* The credit stays when the bar goes: it is owed while the
          picture shows, not while the controls do. */}
      {chrome && foot ? (
        <View
          style={[s.foot, { paddingBottom: insets.bottom + 12 }]}
          onLayout={(e) => setFootH(e.nativeEvent.layout.height)}
          testID="photo-viewer-foot"
        >
          {foot}
        </View>
      ) : null}
      <PhotoCredit
        name={p.credit}
        // On the picture's own foot: over the strip's place whether the
        // strip is showing or not, since the frame does not move.
        style={[s.credit, { bottom: foot ? footH + FRAME_GAP + 6 : insets.bottom + 10 }]}
        testID="photo-viewer-credit"
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
  top: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: space.page,
  },
  // `photoDisc`, the card's bookmark (owner, 4 Nov 2026): this × was 36
  // already, on its own ground — 62% of the scrim's ink, no rim — and now
  // wears the card's, 44 to the thumb with `PHOTO_SLOP`.
  round: photoDisc,
  balance: { width: PHOTO_DISC },
  // Between the × and what is opposite it: the count, and over it the
  // title when there is one. It gives way; the two ends do not.
  middle: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  title: { color: onPhoto.text, fontSize: 16, fontWeight: font.semibold },
  countUnder: { color: onPhoto.textSecondary, fontSize: 12, fontVariant: ['tabular-nums'], marginTop: 1 },
  // At least the ×'s width, so a narrow control still centres the middle.
  action: { minWidth: PHOTO_DISC, alignItems: 'flex-end' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.page },
  count: { color: onPhoto.text, fontSize: 16, fontWeight: font.semibold, fontVariant: ['tabular-nums'] },
  credit: { position: 'absolute', left: space.page, color: onPhoto.textSecondary, fontSize: 11 },
  bottom: {
    position: 'absolute', left: space.page, right: space.page, bottom: 0,
    gap: 8, padding: space.cardPadding, borderRadius: radius.card,
    backgroundColor: 'rgba(6,5,8,0.62)',
  },
});
