// What there is to do at a place — Check in, Directions, Save — as one
// pill in three parts: the first row of the page's sheet, and the same
// pill again under the place's name in the top bar once that row has
// scrolled away (owner, 29 Nov 2026).
//
// ── one pill ──
//
// The row had been a filled Check in and a disc for Directions, with the
// bookmark on the photograph: three controls in three shapes and two
// places. The owner's reference drew them as one flat pill, hairlines
// between its parts, and that is what this is. What it gives: each act
// has its word, so Save is read rather than recognised; and nothing on
// the page is a slab of coral under a photograph. What it costs, on
// purpose: Check in is no longer the page's one loud button. It leads,
// and wears the accent in its glyph and its word; the other two are ink.
//
// No part is ever filled. Three parts in a pill is also the shape of a
// switch between three views, and a fill on one would say "this one is
// on". State is said in the glyph and the word instead: a tick filled
// and "Visited" in green, a bookmark filled and "Saved" in the accent.
//
// ── under the name, once the row has gone ──
//
// For a morning the same three were lent to the tab bar's dock when the
// head had scrolled away (`Dock`, #1701). That took the tab bar's slot
// for a page's own business, and came up from the foot of the screen as
// a thing unrelated to the row it stood for. The owner asked for the row
// to "appear under the place's name" instead: the pill stops under the
// bar, where it was heading, and the tab bar is left alone.
//
// It is a second pill, not the first one pinned. A scroll view pins a row
// to its own top edge, and this one's top edge is under a bar that floats
// over it; there is no pinning 94 points down. So the second comes in as
// the first reaches the bar's foot — over the 12 points before they meet,
// from 8 above its seat — and is gone the same way on the way back. Both
// are in step with the finger, not on a timer.
//
// The second is the first's own Check in, lent (`CheckinPill`'s
// `onControl`): one set of visits, one sheet, one rule for a second visit.
//
// ── sizes ──
//
// On the scale every button stands on (`controlHeights.test`): the
// primary control's 52 in the page, the secondary's 44 in the bar. The
// drawing the owner agreed to said 48 and 40; neither is a height this
// app has, and four points was not worth a fourth and a fifth.
//
// Not seen on a phone: above all the hand-over between the two pills.

import React, { useRef, useState } from 'react';
import {
  Animated, StyleSheet, Text, View,
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import type Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { CONTROL_H, SECONDARY_CONTROL_H } from '../../components/ui/layout';
import type { Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { useIsSaved } from '../../lib/save';
import { colors, font, radius, type Color } from '../../theme';
import { BAR_H } from '../person/Bar';
import type { CheckinControl } from './CheckinPill';
import { usePlaceRoute } from './route';

/** A part's face, for the one part drawn elsewhere (`CheckinPill`). */
export const actionStyles = StyleSheet.create({
  part: { flex: 1 },
  face: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: CONTROL_H },
  faceCompact: { height: SECONDARY_CONTROL_H },
  // 14 medium: three words and three glyphs share 357 points on a 393pt
  // phone, about 119 a part; "Directions" with its glyph is about 97.
  text: { color: colors.text, fontSize: 14, fontWeight: font.medium },
  // The part that leads: the accent, a weight up.
  lead: { color: colors.accent, fontWeight: font.semibold },
  done: { color: colors.okInk, fontWeight: font.semibold },
  // The shell, here since 1 Dec 2026 for the person page's own pill
  // (`person/Create`): one pill in the app, drawn from one place.
  //
  // The card's ground and the hairline every card in the app stands in:
  // flat, no shadow — it is in the page, not over it.
  pill: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surfaceCard, borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlass,
    overflow: 'hidden',
  },
  // Between two parts: a hairline less than half the pill's height.
  rule: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: colors.borderGlass },
  ruleCompact: { height: 18 },
});

function Part({ icon, label, spoken, ink = colors.text, lead = false, done = false, compact, onPress, selected, anchorRef, testID }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** What VoiceOver says, where the word alone is not enough. */
  spoken?: string;
  ink?: Color;
  lead?: boolean;
  done?: boolean;
  compact: boolean;
  onPress: () => void;
  selected?: boolean;
  anchorRef?: React.Ref<React.ComponentRef<typeof View>>;
  testID?: string;
}) {
  return (
    <PressableScale
      anchorRef={anchorRef}
      onPress={onPress}
      haptic="selection"
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={actionStyles.part}
      contentStyle={[actionStyles.face, compact && actionStyles.faceCompact]}
      testID={testID}
    >
      <Glyph name={icon} size={ICON.text} color={ink} />
      <Text style={[actionStyles.text, lead && actionStyles.lead, done && actionStyles.done]} numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

/**
 * The pill. Its first part is Check in: the page's own button in the
 * sheet (`checkin`: `CheckinPill`, which owns the visits), and that
 * button's loan in the bar (`lent`). Neither while `place_checkin` keeps
 * it off the page, and then the pill is the other two. Directions is left out for a place
 * with nowhere to route to; Save is always there.
 */
export function PlaceActions({ place, checkin, lent, onSave, saveAnchor, compact = false }: {
  place: Place;
  /** The page's own check-in button, as the pill's first part. */
  checkin?: React.ReactNode;
  /** That button's loan, drawn here: the bar's first part. */
  lent?: CheckinControl | null;
  onSave: () => void;
  /** The sign-up tour's anchor: the page's Save, not the bar's copy. */
  saveAnchor?: React.Ref<React.ComponentRef<typeof View>>;
  /** In the bar: the secondary control's height, and the bar's ids. */
  compact?: boolean;
}) {
  const { t } = useI18n();
  const saved = useIsSaved(place.slug);
  const toRoute = usePlaceRoute(place);
  const parts: React.ReactNode[] = [];
  if (lent) {
    parts.push(
      <Part
        key="checkin"
        icon={lent.worn ? 'checkmark-circle' : 'checkmark-circle-outline'}
        label={lent.worn ? t('Visited', 'Đã qua', '訪問済み', '已打卡', '已打卡') : t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
        spoken={lent.worn ? t('Visited — options', 'Đã qua — tuỳ chọn', '訪問済み — オプション', '已打卡 — 选项', '已打卡 — 選項') : undefined}
        ink={lent.worn ? colors.okInk : colors.accent}
        lead={!lent.worn}
        done={lent.worn}
        selected={lent.worn}
        compact={compact}
        onPress={lent.press}
        testID={lent.worn ? 'detail-stuck-checked-in' : 'detail-stuck-checkin'}
      />,
    );
  } else if (checkin) {
    parts.push(<React.Fragment key="checkin">{checkin}</React.Fragment>);
  }
  if (toRoute) {
    parts.push(
      <Part
        key="route"
        icon="navigate-outline"
        label={t('Directions', 'Chỉ đường', '経路', '路线', '路線')}
        compact={compact}
        onPress={toRoute}
        testID={compact ? 'detail-stuck-directions' : 'detail-head-directions'}
      />,
    );
  }
  parts.push(
    <Part
      key="save"
      icon={saved ? 'bookmark' : 'bookmark-outline'}
      label={saved ? t('Saved', 'Đã lưu', '保存済み', '已保存', '已儲存') : t('Save', 'Lưu', '保存', '保存', '儲存')}
      spoken={saved
        ? t('Saved — change collections', 'Đã lưu — đổi bộ sưu tập', '保存済み — コレクションを変更', '已保存 — 更改合集', '已儲存 — 更改合集')
        : t('Save to a collection', 'Lưu vào bộ sưu tập', 'コレクションに保存', '保存到合集', '儲存到合集')}
      ink={saved ? colors.accent : colors.text}
      lead={saved}
      selected={saved}
      compact={compact}
      onPress={onSave}
      anchorRef={saveAnchor}
      // Two ids for the two states, so a smoke flow can wait on the save
      // having landed without reading a trilingual label. Spelled out on
      // one line each: `maestroIds.test` looks for them as written.
      testID={compact ? (saved ? 'detail-stuck-saved' : 'detail-stuck-save') : saved ? 'detail-saved' : 'detail-save'}
    />,
  );
  return (
    <View style={actionStyles.pill} testID={compact ? 'detail-stuck-actions' : 'detail-actions'}>
      {parts.map((part, i) => (
        <React.Fragment key={(part as React.ReactElement).key}>
          {i > 0 ? <View style={[actionStyles.rule, compact && actionStyles.ruleCompact]} /> : null}
          {part}
        </React.Fragment>
      ))}
    </View>
  );
}

/** How far before the page's pill meets the bar's foot the bar's own
 *  begins to come in, and from how far above its seat. */
const LEAD = 12;
const DROP = 8;

/**
 * When the bar's pill is there, and the page's one scroll handler: the
 * bar's own reading (`usePastCover`) and this, off the same event.
 *
 * `scroll` is the bar's own animated offset, so the pill's coming in is
 * in step with the finger. Nothing is there until the page's pill has
 * been measured: a guess would put two pills on one screen.
 */
export function useStuckActions({ heroH, barScroll, scroll }: {
  /** The photograph's height: the page's body begins where it ends. */
  heroH: number;
  barScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scroll: Animated.Value;
}) {
  const top = useSafeAreaInsets().top;
  // The head's place in the body, and the pill's place in the head: two
  // layouts, because the price's row stands over the pill when it is on.
  const headY = useRef<number | null>(null);
  const pillY = useRef<number | null>(null);
  // The offset at which the page's pill meets the bar's foot.
  const [meets, setMeets] = useState<number | null>(null);
  const meetsRef = useRef<number | null>(null);
  const [stuck, setStuck] = useState(false);
  const stuckRef = useRef(false);
  const lastY = useRef(0);
  const judge = () => {
    const now = meetsRef.current !== null && lastY.current >= meetsRef.current - LEAD;
    if (now !== stuckRef.current) {
      stuckRef.current = now;
      setStuck(now);
    }
  };
  const measured = () => {
    if (headY.current === null || pillY.current === null) return;
    const at = heroH + headY.current + pillY.current - top - BAR_H;
    if (at === meetsRef.current) return;
    meetsRef.current = at;
    setMeets(at);
    judge();
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    barScroll(e);
    lastY.current = e.nativeEvent.contentOffset.y;
    judge();
  };
  const onHeadLayout = (e: LayoutChangeEvent) => { headY.current = e.nativeEvent.layout.y; measured(); };
  const onPillLayout = (e: LayoutChangeEvent) => { pillY.current = e.nativeEvent.layout.y; measured(); };
  const at = meets ?? 0;
  const style = {
    opacity: scroll.interpolate({ inputRange: [at - LEAD, at], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ translateY: scroll.interpolate({ inputRange: [at - LEAD, at], outputRange: [-DROP, 0], extrapolate: 'clamp' }) }],
  };
  return { stuck, onScroll, onHeadLayout, onPillLayout, style };
}

