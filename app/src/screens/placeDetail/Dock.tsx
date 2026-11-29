// A place's actions in the tab bar's dock, once its head has scrolled
// away (owner, 29 Nov 2026).
//
// ── why ──
//
// The page's one button, Check in, stands under the name; the bookmark is
// on the photograph; Directions is on the map, most of a page further
// down. A reader who has read the highlights and the reviews has decided,
// and all three are behind them by then. The dock is the slot the tab bar
// leaves when a reader scrolls down (`DockSlot`), in thumb reach however
// deep the page goes: Explore lends it "Not finding it?", a collection
// its plan, and a place lends it these.
//
// ── what is in it ──
//
// One design for every dock (owner, 17 Oct 2026): a sentence the whole
// island answers to, and the second acts at its right end. Here:
//
// - **The sentence is Check in**, with the place's name under it: the
//   page's one ask, and the name says which place a reader three screens
//   down is about to stamp. Worn, it says "Visited" and opens what the
//   button in the head opens — it *is* that button's press, lent out
//   (`CheckinPill`'s `onControl`), so there is one sheet and one set of
//   rules on the page.
// - **Directions and the bookmark are discs**, glyphs alone: both are
//   already on this page with their words, and a reader who has scrolled
//   past the photograph has seen the bookmark where a card has it.
//
// No "full screen" here, though the owner's first list had it: that is a
// way of looking at the photograph, and it lives on the photograph.
//
// With Check in switched off (`place_checkin`) the sentence is
// Directions and the bookmark is the one disc; a place with nowhere to
// route to offers the bookmark as the sentence. There is always something:
// every place can be saved.
//
// ── when ──
//
// When the bar has ducked *and* the head's button has gone under the top
// bar. The bar ducks after a few points of downward scroll, while Check
// in is still on screen; a dock then would be the same button twice, 500
// points apart.
//
// Not seen on a phone.

import { useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DockOffer, DockSlot, useDockOffer } from '../../components/DockSlot';
import { useDuckOnScroll, useTabBarDucked } from '../../components/tabBarDuck';
import { RoundIconButton } from '../../components/ui';
import type { Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { mapsRouteUrl } from '../../lib/maps';
import { useIsSaved } from '../../lib/save';
import { colors } from '../../theme';
import type { Nav } from '../../nav';
import { BAR_H } from '../person/Bar';
import type { CheckinControl } from './CheckinPill';
import { openLink } from './InfoCard';

type Scroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => void;

/**
 * When the dock may show, and the page's one scroll handler: the top
 * bar's reading (`usePastCover`), the tab bar's ducking and this, off the
 * same event.
 */
export function usePlaceDock({ heroH, barScroll, navigation }: {
  /** The photograph's height: the head begins where it ends. */
  heroH: number;
  barScroll: Scroll;
  navigation: Nav;
}) {
  const top = useSafeAreaInsets().top;
  const duckScroll = useDuckOnScroll();
  const ducked = useTabBarDucked();
  // Where the head ends in the page's content. Nowhere until the head
  // is measured: a dock that waits is a dock that is late, and one that
  // guessed would rise over a button still on screen.
  const headEnd = useRef(Number.POSITIVE_INFINITY);
  const [past, setPast] = useState(false);
  const pastRef = useRef(false);
  const onScroll: Scroll = (e) => {
    barScroll(e);
    duckScroll?.(e);
    // Gone under the top bar, not merely off the screen's top edge.
    const now = e.nativeEvent.contentOffset.y > headEnd.current - top - BAR_H;
    if (now !== pastRef.current) {
      pastRef.current = now;
      setPast(now);
    }
  };
  /** The head's own layout, in the body that follows the photograph. */
  const onHeadLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    headEnd.current = heroH + y + height;
  };
  const dock = useDockOffer(ducked && past, navigation);
  return { dock, onScroll, onHeadLayout };
}

export function PlaceDock({ visible, place, name, checkin, onSave }: {
  visible: boolean;
  place: Place;
  /** The brand, as the head has it. */
  name: string;
  /** The head's check-in button, lent: null while the switch keeps it
   *  off the page. */
  checkin: CheckinControl | null;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const saved = useIsSaved(place.slug);
  // The route from wherever the reader is, driving: what the map's
  // Directions opens, for its reasons (`InfoCard`).
  const routeUrl = mapsRouteUrl([place], 'driving')?.url ?? null;
  const toRoute = routeUrl
    ? () => openLink(routeUrl, t('Could not open Maps', 'Không mở được bản đồ', 'マップを開けませんでした', '无法打开地图', '無法開啟地圖'))
    : null;
  const directions = t('Directions', 'Chỉ đường', '経路', '路线', '路線');
  const saveLabel = saved
    ? t('Saved — change collections', 'Đã lưu — đổi bộ sưu tập', '保存済み — コレクションを変更', '已保存 — 更改合集', '已儲存 — 更改合集')
    : t('Save to a collection', 'Lưu vào bộ sưu tập', 'コレクションに保存', '保存到合集', '儲存到合集');

  // The sentence: the first of the three the page can offer.
  const lead = checkin ? 'checkin' : toRoute ? 'route' : 'save';
  const offer = lead === 'checkin'
    ? {
      icon: checkin!.worn ? 'checkmark-circle' as const : 'checkmark-circle-outline' as const,
      title: checkin!.worn ? t('Visited', 'Đã qua', '訪問済み', '已打卡', '已打卡') : t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡'),
      press: checkin!.press,
    }
    : lead === 'route'
      ? { icon: 'navigate' as const, title: directions, press: toRoute! }
      : { icon: saved ? 'bookmark' as const : 'bookmark-outline' as const, title: saveLabel, press: onSave };

  return (
    <DockSlot visible={visible} onPress={offer.press} accessibilityRole="button" testID="detail-dock">
      <DockOffer icon={offer.icon} title={offer.title} sub={name} />
      {lead === 'checkin' && toRoute ? (
        <RoundIconButton icon="navigate" color={colors.accent} onPress={toRoute} label={directions} testID="detail-dock-directions" />
      ) : null}
      {lead !== 'save' ? (
        <RoundIconButton
          icon={saved ? 'bookmark' : 'bookmark-outline'}
          color={saved ? colors.accent : undefined}
          onPress={onSave}
          label={saveLabel}
          testID={saved ? 'detail-dock-saved' : 'detail-dock-save'}
        />
      ) : null}
    </DockSlot>
  );
}
