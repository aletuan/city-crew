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
// ── the arranging mode, and the ✕ (owner, 14 Dec 2026) ──
//
// As on a collection (`collectionDetail/useListEdit` has the argument):
// the first hold puts this review's photos in a mode that outlasts the
// finger. Each wears the ✕ of `RemoveBadge`, a press opens nothing, and
// "Done" at the review's foot leaves. One review at a time — a hold on
// another's photo moves the mode there.
//
// What the ✕ does is not what a collection's does. There a place leaves
// a list and nothing is lost, so it goes at once with an "Undo". A photo
// is deleted, file and all, for its owner and for the desk alike (the
// owner chose deletion over hiding for the desk, the same day; the
// server writes the desk's to the moderation log,
// `20261214160000_checkin_photo_desk_removal.sql`). So it asks first, in
// the check-in sheet's own words — "Remove this photo?" — and for the
// desk on somebody else's photo says whose it is and that it does not
// come back. Not below two photos: one has no order to arrange and so no
// mode; a visit's last photo comes off in its owner's check-in sheet.
//
// ── rejected ──
//
//  - "Set as cover" in the photo viewer: one action for one outcome, and
//    nothing for the order of the other two. The owner asked for the
//    gesture the collection already taught.
//  - the drag inside the check-in sheet only: the desk has no sheet for
//    somebody else's visit, and it is the desk that curates the shelf.

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Animated, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import RemoveBadge from '../../components/RemoveBadge';
import { TILE_GAP } from '../../components/VisitPhotos';
import { PressableScale } from '../../components/ui';
import { LIFT_AFTER_MS, useListDrag } from '../../components/useListDrag';
import { inOrder, type CheckinPhoto } from '../../lib/checkin';
import { orderCheckinPhotos, removeCheckinPhoto, type GuestReview } from '../../lib/data';
import { atHandle } from '../../lib/handle';
import { useI18n } from '../../lib/i18n';
import { moveItem } from '../../lib/order';
import { useIsEditor } from '../../lib/useGuideGrant';
import { colors, font } from '../../theme';
import { stepsFor } from '../collectionDetail/cells';

/** Tiles across a review's row: a check-in holds at most three photos
 *  (`docs/checkin-photos-plan.md`), so three slots is every case. */
export const ACROSS = 3;

/** A tile's pitch before the row has measured itself: a third of the
 *  ~325pt text column of a 393pt phone (`GuestReviews` has the sum). */
const PITCH_GUESS = 112;

export function ReviewPhotos({ photos, linkOf, arrange, arranging, onArrange, onRemove, onView, onOrder, onHold }: {
  photos: readonly CheckinPhoto[];
  /** A photo's signed link, once it has one. */
  linkOf: (photo: CheckinPhoto) => string | null | undefined;
  /** Whether this reader may put them in order. */
  arrange: boolean;
  /** These photos are being arranged: each wears its ✕ and opens nothing. */
  arranging: boolean;
  /** A photo was held: the arranging begins. */
  onArrange: () => void;
  /** A photo's ✕ was pressed. */
  onRemove: (photo: CheckinPhoto) => void;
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
              onPress={uri && !arranging ? () => onView(at) : undefined}
              disabled={!uri}
              accessibilityRole="imagebutton"
              accessibilityLabel={t(`Photo ${at + 1}`, `Ảnh ${at + 1}`, `写真${at + 1}`, `照片 ${at + 1}`, `照片 ${at + 1}`)}
              testID="guest-review-photo"
              {...(arrange ? {
                onLongPress: (e) => { onArrange(); drag.onLift(at, e.nativeEvent.pageY, e.nativeEvent.pageX); },
                delayLongPress: LIFT_AFTER_MS,
                onPressOut: drag.onRelease,
                ...stepsFor(t, at, photos.length, 'grid', () => move(at, at - 1), () => move(at, at + 1)),
              } : null)}
            >
              {uri
                ? <Image source={{ uri, cacheKey: ph.id }} style={s.tile} contentFit="cover" transition={160} />
                : <View style={[s.tile, s.tint]} />}
            </PressableScale>
            {arranging ? (
              <RemoveBadge
                onPress={() => onRemove(ph)}
                label={t(`Remove photo ${at + 1}`, `Bỏ ảnh ${at + 1}`, `写真 ${at + 1} を削除`, `删除照片 ${at + 1}`, `刪除照片 ${at + 1}`)}
                testID="guest-review-remove"
              />
            ) : null}
          </Animated.View>
        );
      })}
      {Array.from({ length: Math.max(0, ACROSS - photos.length) }, (_, at) => (
        <View key={`empty-${at}`} style={s.slot} testID="guest-review-slot" />
      ))}
    </View>
  );
}

/** The way out of a review's arranging: the word, in the accent, where
 *  "Show more" is the word — a review has no bar to stand a tick on. */
export function ReviewDone({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <PressableScale onPress={onPress} haptic="selection" accessibilityRole="button" hitSlop={12} testID="guest-review-done">
      <Text style={s.done}>{t('Done', 'Xong', '完了', '完成', '完成')}</Text>
    </PressableScale>
  );
}

/**
 * Whose photos the reader may arrange, the drop and the removal drawn
 * before they are answered, and the asking — for `GuestReviews`, which is
 * at its ceiling of lines and whose subject is the reviews.
 */
export function usePhotoOrder({ visits, mine, reload, onArrangeable }: {
  visits: readonly GuestReview[];
  /** The reader's own visits: which reviews are theirs, and what is asked
   *  again once one of them is changed. */
  mine: { data: readonly { id: string }[]; reload: () => void };
  /** Ask for the reviews again: after the desk changes somebody else's. */
  reload: () => void;
  onArrangeable?: (can: boolean) => void;
}) {
  const { t } = useI18n();
  const editor = useIsEditor();
  const own = useMemo(() => new Set(mine.data.map((m) => m.id)), [mine.data]);
  // By visit, the ids as they were dropped: kept until the reviews are
  // read again, and then only while they still fit (`inOrder`). And the
  // photos taken away and not yet gone from what the page reads.
  const [dropped, setDropped] = useState<Record<string, string[]>>({});
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const photosOf = (v: GuestReview) => inOrder(
    removed.length ? v.photos.filter((p) => !removed.includes(p.id)) : v.photos, dropped[v.id],
  );
  // Two photos or more: one has no order to change.
  const may = (v: GuestReview) => photosOf(v).length > 1 && (editor || own.has(v.id));
  const can = visits.some(may);
  useEffect(() => { onArrangeable?.(can); }, [can, onArrangeable]);
  // The visit whose photos are being arranged; nobody's once that visit
  // can no longer be (down to one photo, or gone from the page).
  const [held, setHeld] = useState<string | null>(null);
  const arranging = visits.some((v) => v.id === held && may(v)) ? held : null;
  // The reader's own visits are asked again, and the reviews follow them
  // (`GuestReviews`' stamp); somebody else's has only the reviews.
  const again = (v: GuestReview) => (own.has(v.id) ? mine.reload() : reload());
  const order = (v: GuestReview, ids: string[]) => {
    setDropped((d) => ({ ...d, [v.id]: ids }));
    orderCheckinPhotos(v.id, ids)
      .then(() => again(v))
      // Back where they were, and said: a drop that silently undid
      // itself would read as a slip of the finger and be tried again.
      .catch(() => {
        setDropped(({ [v.id]: _gone, ...rest }) => rest);
        Alert.alert(t('Could not change the order', 'Không đổi được thứ tự', '並び順を変更できませんでした', '无法调整顺序', '無法調整順序'));
      });
  };
  const take = (v: GuestReview, photo: CheckinPhoto) => {
    setRemoved((r) => [...r, photo.id]);
    removeCheckinPhoto(photo.id)
      .then(() => again(v))
      .catch(() => {
        setRemoved((r) => r.filter((id) => id !== photo.id));
        Alert.alert(t('Could not remove the photo', 'Không bỏ được ảnh', '写真を削除できませんでした', '无法删除照片', '無法刪除照片'));
      });
  };
  /** The question before a photo goes — see "the arranging mode". */
  const remove = (v: GuestReview, photo: CheckinPhoto) => {
    const whose = v.full_name || atHandle(v.handle);
    Alert.alert(
      t('Remove this photo?', 'Bỏ ảnh này?', 'この写真を削除しますか？', '删除这张照片？', '刪除這張照片？'),
      own.has(v.id) ? undefined : t(
        `${whose}’s photo will be deleted for good.`, `Ảnh của ${whose} sẽ bị xoá hẳn và không lấy lại được.`,
        `${whose}さんの写真は完全に削除され、元に戻せません。`, `${whose}的照片将被永久删除，无法恢复。`, `${whose}的照片將被永久刪除，無法恢復。`,
      ),
      [
        { text: t('Cancel', 'Huỷ', 'キャンセル', '取消', '取消'), style: 'cancel' },
        { text: t('Remove', 'Bỏ', '削除', '删除', '刪除'), style: 'destructive', onPress: () => take(v, photo) },
      ],
    );
  };
  /** What `ReviewPhotos` is handed for one review. */
  const kitOf = (v: GuestReview) => ({
    arrange: may(v),
    arranging: arranging === v.id,
    onArrange: () => setHeld(v.id),
    onOrder: (ids: string[]) => order(v, ids),
    onRemove: (photo: CheckinPhoto) => remove(v, photo),
  });
  return { photosOf, kitOf, arranging, done: () => setHeld(null) };
}

const s = StyleSheet.create({
  // The check-in sheet's gap between the same photos (`TILE_GAP`, 10;
  // it was 8 here): one set of pictures, one spacing, wherever shown.
  photos: { flexDirection: 'row', gap: TILE_GAP },
  slot: { flex: 1 },
  tile: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  // The accent's tint, as a card with no photograph wears (`ActivityCard`).
  tint: { backgroundColor: colors.accentSoft },
  // "Show more"'s word, at the review's own foot.
  done: { color: colors.accent, fontSize: 14, fontWeight: font.semibold },
});
