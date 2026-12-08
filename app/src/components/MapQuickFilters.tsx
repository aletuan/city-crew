// The map's quick filters: one pill of three cells at the map's top left,
// and the line under it where what a press did is said.
//
// Explore's, until 9 Dec 2026 — out of `explore/ExploreMap` when the owner
// asked for the same three on a collection's map. The reasoning came with
// the code, unchanged; what each screen does with a press is its own
// (`useExploreFilters`, `CollectionMapScreen`), and the sentences both say
// are `lib/quickFilters`.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { ExploreStatus, HoursWindow } from '../lib/exploreFilters';
import type { useI18n } from '../lib/i18n';
import { colors, radius, space } from '../theme';
import { statusLabel } from './ExploreFilterSheet';
import { PressableScale } from './ui';
import { Glyph, ICON } from './ui/glyph';

export function MapQuickFilters({ t, light, status, window, savedOnly, visitedOnly, onStatus, onSaved, onVisited }: {
  t: ReturnType<typeof useI18n>['t'];
  /** A light look: the pill's shadow is fainter on it. */
  light: boolean;
  status: ExploreStatus;
  window?: HoursWindow;
  savedOnly: boolean;
  visitedOnly: boolean;
  onStatus: () => void;
  onSaved: () => void;
  /** Absent, there is no third cell: check-in is behind a flag. */
  onVisited?: () => void;
}) {
  return (
    <View style={s.quick}>
      {/* One pill, not two discs. Each disc wore the look's
          elevated ground, which is within a few points of the
          map's land colour in every look: 1.2:1 on Sand against
          Google's land tint, 1.1:1 on the white looks, 1.04:1
          on Midnight against its own night land (measured 13
          Oct 2026). On Sand the discs read as two faint rings
          on the tiles. A ground the same colour cannot be made
          to stand off the map by colour, so the pill stands off it the way
          the place card at the map's foot does — by shadow and
          a real border — and stays the look's own material,
          which is what the Profile's theme choice promises.
          The cells sit inside it as a segmented control does:
          the one that is on gets the accent wash the bar's
          chips wear, inset so nothing needs clipping and the
          shadow survives (iOS draws shadows outside bounds). */}
      <View style={[s.pill, { shadowOpacity: light ? 0.14 : 0.35 }]}>
        <PressableScale
          onPress={onStatus}
          haptic="selection"
          accessibilityRole="button"
          accessibilityLabel={`${t('Opening hours', 'Giờ mở cửa', '営業時間', '营业时间', '營業時間')}: ${statusLabel(status, t, window)}`}
          accessibilityState={{ selected: status !== 'any' }}
          hitSlop={4}
          contentStyle={[s.cell, status !== 'any' && s.cellOn]}
        >
          <Glyph
            name={status === 'closed' ? 'time' : 'time-outline'}
            size={ICON.action}
            color={status !== 'any' ? colors.accent : colors.textSecondary}
          />
        </PressableScale>
        <View style={s.rule} />
        <PressableScale
          onPress={onSaved}
          haptic="selection"
          accessibilityRole="button"
          accessibilityLabel={t('Bookmarked only', 'Chỉ nơi đã lưu', 'ブックマークのみ', '仅看已保存', '僅看已儲存')}
          accessibilityState={{ selected: savedOnly }}
          hitSlop={4}
          contentStyle={[s.cell, savedOnly && s.cellOn]}
        >
          <Glyph
            name={savedOnly ? 'bookmark' : 'bookmark-outline'}
            size={ICON.action}
            color={savedOnly ? colors.accent : colors.textSecondary}
          />
        </PressableScale>
        {/* The third question a person on a street asks — "have
            I been here?" — with the Check-in pill's own ring,
            and behind the same flag as the sheet's row. */}
        {onVisited ? (
          <>
            <View style={s.rule} />
            <PressableScale
              onPress={onVisited}
              haptic="selection"
              testID="map-visited"
              accessibilityRole="button"
              accessibilityLabel={t('Visited only', 'Chỉ nơi đã check-in', '訪問済みのみ', '仅看已打卡', '僅看已打卡')}
              accessibilityState={{ selected: visitedOnly }}
              hitSlop={4}
              contentStyle={[s.cell, visitedOnly && s.cellOn]}
            >
              <Glyph
                name={visitedOnly ? 'checkmark-circle' : 'checkmark-circle-outline'}
                size={ICON.action}
                color={visitedOnly ? colors.accent : colors.textSecondary}
              />
            </PressableScale>
          </>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Under the pill and across the map, not beside it (owner, 9
 * Dec 2026). Beside it was right for two cells: with the
 * Visited cell the row left the words about 150pt on his
 * phone — 22 characters, where all six Vietnamese sentences
 * run 28 to 32 — and "Bỏ lọc theo điểm đã che…" is what he
 * read. A line of its own takes the longest sentence in every
 * language. Centred, and a line of text lower than the pill's
 * edge, both his choice from three drawings: hard under the
 * pill at the left it read as cramped against it. Not the
 * middle of the screen: that is where the pins are, and the
 * pins are what the press changed. Still not the foot, which
 * is the selected place's and the tab bar's.
 */
export function MapSaid({ children }: { children: React.ReactNode }) {
  return <View style={s.said}>{children}</View>;
}

const s = StyleSheet.create({
  // Map tiles are light in both schemes, so a disc that reads fine over
  // the hero's dark scrim goes nearly invisible over them — it needs a
  // ground of its own rather than the glass surface the rest of the row wears.
  // The map's own quick filters. Opaque elevated ground, never the glass
  // the rest of the row wears: the tiles under it are busy with lines and
  // labels, and glass over them is noise. Lift is the place card's
  // (`MapPlaceCard`), not the nudge's: the pill is a small control, and
  // the nudge's 18-point blur under a 42-point object reads as a smear.
  pill: {
    flexDirection: 'row', alignItems: 'center',
    padding: 3, borderRadius: radius.pill,
    backgroundColor: colors.bgElevated,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderGlass,
    shadowColor: '#000', shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  // 40 wide, not 36: the pill has no gap between cells, so the extra
  // four points are what keeps two neighbouring glyphs from reading as
  // one. The radius is the pill's minus its padding, so an on-cell's
  // wash follows the pill's curve at the ends instead of cutting across it.
  cell: {
    width: 40, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },
  cellOn: { backgroundColor: colors.accentSoft },
  // Between cells, a rule the height of the glyph rather than the cell:
  // full height would carve the pill into boxes.
  rule: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: colors.borderGlass },
  // Top-left of the map, in the same discs as the sort control: the
  // reader has already learned what that disc means.
  // `pointerEvents` as a style, not a prop: the prop form is deprecated in
  // this React Native, and a style travels with the element it is on.
  // Its right edge stops short of the zoom controls in the other corner
  // (`MapControls`, 42 wide) and a 10pt gap. It held the toast until 9
  // Dec 2026, which is what both edges were for — see `said`.
  quick: {
    position: 'absolute', left: space.page, right: space.page + 52, top: 12, zIndex: 5,
    flexDirection: 'row', alignItems: 'center', gap: 10, pointerEvents: 'box-none',
  },
  // The toast's own line: under the pill (12 down, 42 tall), the 8 the
  // app puts between two things that belong together, and a line of the
  // toast's 14pt words more (20) at the owner's asking. Page margins
  // either side for it to shrink inside; nothing in it takes a touch.
  said: {
    position: 'absolute', left: space.page, right: space.page, top: 12 + 42 + 8 + 20, zIndex: 5,
    alignItems: 'center', pointerEvents: 'none',
  },
});
