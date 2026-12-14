// A review's photos: the row of up to three under a guest's words, and,
// for the reader who may, the hold-and-drag that puts them in order
// (owner, 14 Dec 2026).
//
// ── why an order ──
//
// The first photo is the card's picture wherever a check-in is drawn
// small, and the one Explore's shelf wears (`featured_checkins`). It was
// whichever was uploaded first: to lead with the plate instead of the
// facade, an owner removed the facade and added it again. On live that
// morning 220 of 384 check-ins held two photos or more.
//
// ── who ──
//
// The visit's owner, and the desk on anybody's — `GuestReviews` decides
// and passes `arrange`. The server holds the same rule
// (`order_checkin_photos`), so a row drawn as arrangeable for somebody
// who is not is a drop that comes back, not a hole.
//
// ── the gesture ──
//
// The collection's (`useListDrag`, on its grid): hold a tile 400 ms and
// it lifts, drag it over another and that one steps aside, let go and it
// lands. One row of three is a grid of one row, so the arithmetic is the
// one already tested. A tap still opens the viewer — a press that lifted
// never also presses. VoiceOver cannot drag, so a tile that can be held
// also offers "Move earlier" and "Move later", as the collection's do.
//
// The page under the row is told while a tile is up (`onHold`): it holds
// its scroll still, as the collection's list does, so the drag and the
// scroll never answer the same finger. Not judged on a phone yet: a row
// this short sits in a page that scrolls the other way, and whether a
// hold is easy to start there is a thing to watch.
//
// ── rejected ──
//
//  - "Set as cover" in the photo viewer: one action for one outcome, and
//    nothing for the order of the other two. The owner asked for the
//    gesture the collection already taught.
//  - the drag inside the check-in sheet only: the desk has no sheet for
//    somebody else's visit, and it is the desk that curates the shelf.

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Animated, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { TILE_GAP } from '../../components/VisitPhotos';
import { PressableScale } from '../../components/ui';
import { LIFT_AFTER_MS, useListDrag } from '../../components/useListDrag';
import { inOrder, type CheckinPhoto } from '../../lib/checkin';
import { orderCheckinPhotos, type GuestReview } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { moveItem } from '../../lib/order';
import { useIsEditor } from '../../lib/useGuideGrant';
import { colors } from '../../theme';
import { stepsFor } from '../collectionDetail/cells';

/** Tiles across a review's row: a check-in holds at most three photos
 *  (`docs/checkin-photos-plan.md`), so three slots is every case. */
export const ACROSS = 3;

/** A tile's pitch before the row has measured itself: a third of the
 *  ~325pt text column of a 393pt phone (`GuestReviews` has the sum). */
const PITCH_GUESS = 112;

export function ReviewPhotos({ photos, linkOf, arrange, onView, onOrder, onHold }: {
  photos: readonly CheckinPhoto[];
  /** A photo's signed link, once it has one. */
  linkOf: (photo: CheckinPhoto) => string | null | undefined;
  /** Whether this reader may put them in order. */
  arrange: boolean;
  /** Open the viewer on the photo at `at`. */
  onView: (at: number) => void;
  /** The drop: the photos' ids, in the order they now stand. */
  onOrder: (ids: string[]) => void;
  /** A tile went up, or came down. */
  onHold: (held: boolean) => void;
}) {
  const { t } = useI18n();
  const ids = photos.map((p) => p.id);
  // The row shares itself out (`flex: 1`), so a tile's pitch is read off
  // the row: a third of it and of the gap the last tile does not have.
  const [pitch, setPitch] = useState(PITCH_GUESS);
  const move = (from: number, to: number) => onOrder(moveItem(ids, from, to));
  const drag = useListDrag({ keys: ids, onMove: move, pitchGuess: pitch, grid: { cols: ACROSS, pitch } });
  const held = drag.lift !== null;
  useEffect(() => { onHold(held); }, [held, onHold]);
  // Gone with a tile still up — "Show more" cannot do it, a reload that
  // drops the review can — and the page would stay held still.
  useEffect(() => () => onHold(false), [onHold]);

  return (
    <View
      ref={drag.areaRef}
      style={s.photos}
      onLayout={(e) => setPitch((e.nativeEvent.layout.width + TILE_GAP) / ACROSS)}
      testID="guest-review-photos"
      // Asks for the touch only while a tile is up, and none goes up for a
      // reader who may not arrange: nothing to switch off for them.
      {...drag.panHandlers}
    >
      {photos.map((ph, at) => {
        const uri = linkOf(ph);
        return (
          <Animated.View key={ph.id} style={[s.slot, arrange ? drag.styleOf(at) : null]} testID="guest-review-tile">
            <PressableScale
              onPress={uri ? () => onView(at) : undefined}
              disabled={!uri}
              accessibilityRole="imagebutton"
              accessibilityLabel={t(`Photo ${at + 1}`, `Ảnh ${at + 1}`, `写真${at + 1}`, `照片 ${at + 1}`, `照片 ${at + 1}`)}
              testID="guest-review-photo"
              {...(arrange ? {
                onLongPress: (e) => drag.onLift(at, e.nativeEvent.pageY, e.nativeEvent.pageX),
                delayLongPress: LIFT_AFTER_MS,
                onPressOut: drag.onRelease,
                ...stepsFor(t, at, photos.length, 'grid', () => move(at, at - 1), () => move(at, at + 1)),
              } : null)}
            >
              {uri
                ? <Image source={{ uri, cacheKey: ph.id }} style={s.tile} contentFit="cover" transition={160} />
                : <View style={[s.tile, s.tint]} />}
            </PressableScale>
          </Animated.View>
        );
      })}
      {Array.from({ length: Math.max(0, ACROSS - photos.length) }, (_, at) => (
        <View key={`empty-${at}`} style={s.slot} testID="guest-review-slot" />
      ))}
    </View>
  );
}

/**
 * Whose photos the reader may put in order, the drop drawn before it is
 * answered, and the asking — for `GuestReviews`, which is at its ceiling
 * of lines and whose subject is the reviews.
 */
export function usePhotoOrder({ visits, mine, reload, onArrangeable }: {
  visits: readonly GuestReview[];
  /** The reader's own visits: which reviews are theirs, and what is asked
   *  again once one of them is put in order. */
  mine: { data: readonly { id: string }[]; reload: () => void };
  /** Ask for the reviews again: after the desk orders somebody else's. */
  reload: () => void;
  onArrangeable?: (can: boolean) => void;
}) {
  const { t } = useI18n();
  const editor = useIsEditor();
  const own = useMemo(() => new Set(mine.data.map((m) => m.id)), [mine.data]);
  // By visit, the ids as they were dropped: kept until the reviews are
  // read again, and then only while they still fit (`inOrder`).
  const [dropped, setDropped] = useState<Record<string, string[]>>({});
  const photosOf = (v: GuestReview) => inOrder(v.photos, dropped[v.id]);
  // Two photos or more: one has no order to change.
  const may = (v: GuestReview) => v.photos.length > 1 && (editor || own.has(v.id));
  const can = visits.some(may);
  useEffect(() => { onArrangeable?.(can); }, [can, onArrangeable]);
  const order = (v: GuestReview, ids: string[]) => {
    setDropped((d) => ({ ...d, [v.id]: ids }));
    orderCheckinPhotos(v.id, ids)
      // The reader's own visits are asked again, and the reviews follow
      // them (`GuestReviews`' stamp); somebody else's has only the reviews.
      .then(() => (own.has(v.id) ? mine.reload() : reload()))
      // Back where they were, and said: a drop that silently undid
      // itself would read as a slip of the finger and be tried again.
      .catch(() => {
        setDropped(({ [v.id]: _gone, ...rest }) => rest);
        Alert.alert(t('Could not change the order', 'Không đổi được thứ tự', '並び順を変更できませんでした', '无法调整顺序', '無法調整順序'));
      });
  };
  return { photosOf, may, order };
}

const s = StyleSheet.create({
  // The check-in sheet's gap between the same photos (`TILE_GAP`, 10;
  // it was 8 here): one set of pictures, one spacing, wherever shown.
  photos: { flexDirection: 'row', gap: TILE_GAP },
  slot: { flex: 1 },
  tile: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  // The accent's tint, as a card with no photograph wears (`ActivityCard`).
  tint: { backgroundColor: colors.accentSoft },
});
