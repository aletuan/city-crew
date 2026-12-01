// Your own page's "Activity" row: the feed's name at the left, and at
// the right the two things that put something in it — Check in, and a
// new collection (owner, 1 Dec 2026; `docs/profile-create-plan.md`, N1).
//
// Why here. The page is where a check-in and a collection are shown, and
// it had no way to make either: a check-in began on a place's page, so
// the place had to be found first, and a collection in the Collections
// tab or on this page only while it was empty.
//
// The name is back. "Activity" was taken off this page on 20 Nov 2026 —
// every card already says "… created a collection" — and the owner put
// it back with the pill: a pill alone on a row hangs there, and the name
// beside it both balances the row and says what is under it.
//
// The pill is the place page's (`placeDetail/Actions`), by its own
// styles: card ground, a hairline between the parts, a glyph and a word,
// no fill. At the secondary control's height, as that page's is in its
// bar: this is a row of the page, not the page's one act. Check in leads
// and wears the accent — it is the frequent one; a collection is made
// now and then.
//
// Weighed and dropped, with what ruled each out:
//   - one "+ Create" that opens a sheet of two: a press more, for two;
//   - a "+" in the middle of the tab bar: reachable from every screen,
//     and the bar has five places taken;
//   - the pill filled, as the drawing the idea came from had it: no
//     other pill in the app is.
//
// Does it fit one row. Measured in Inter, which is a little wider than
// the phone's own face, with 12 between the two: the name and the pill
// are 298 wide in English, 330 in Vietnamese, 191 in Chinese and 401 in
// Japanese, and the row is 331 on a 375pt phone, 349 on a 393pt one. So
// Vietnamese is at the edge on the small phone and Japanese is over on
// both — the row wraps, and the pill goes under the name. Not checked on
// a phone.
//
// Until N2 the first part opens Search: a place is found there and its
// page has the check-in. The switch (`profile_create`) is off until the
// picker that replaces it is in.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type Ionicons from '@expo/vector-icons/Ionicons';
import { PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { useI18n } from '../../lib/i18n';
import { useFlag } from '../../lib/useFlag';
import { colors, space, type as typo } from '../../theme';
import { actionStyles } from '../placeDetail/Actions';

function Part({ icon, label, spoken, lead = false, onPress, testID }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** What VoiceOver says, where the word alone is not enough. */
  spoken?: string;
  lead?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      scaleTo={0.96}
      accessibilityRole="button"
      accessibilityLabel={spoken ?? label}
      contentStyle={s.face}
      testID={testID}
    >
      <Glyph name={icon} size={ICON.text} color={lead ? colors.accent : colors.text} />
      <Text style={[actionStyles.text, lead && actionStyles.lead]} numberOfLines={1}>{label}</Text>
    </PressableScale>
  );
}

/** The row, on your own page and while the switch is on; else nothing. */
export function CreateRow({ onCheckin, onCollection }: {
  onCheckin: () => void;
  onCollection: () => void;
}) {
  const { t } = useI18n();
  const on = useFlag('profile_create');
  if (!on) return null;
  return (
    <View style={s.row} testID="person-create">
      <Text style={s.name} accessibilityRole="header" testID="person-create-name">
        {t('Activity', 'Hoạt động', 'アクティビティ', '动态', '動態')}
      </Text>
      <View style={actionStyles.pill} testID="person-create-pill">
        <Part
          icon="checkmark-circle-outline"
          label={t('Check in', 'Check-in', 'チェックイン', '打卡', '打卡')}
          lead
          onPress={onCheckin}
          testID="person-create-checkin"
        />
        <View style={[actionStyles.rule, actionStyles.ruleCompact]} />
        <Part
          icon="add"
          label={t('Collection', 'Bộ sưu tập', 'コレクション', '合集', '合集')}
          spoken={t('New collection', 'Bộ sưu tập mới', '新しいコレクション', '新建合集', '新增合集')}
          onPress={onCollection}
          testID="person-create-collection"
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  // Wraps when the two do not fit: the pill under the name, both at the
  // page's left edge. See the measurements at the top.
  row: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    columnGap: 12, rowGap: 10,
    paddingHorizontal: space.page, marginTop: 18, marginBottom: 2,
  },
  name: { ...typo.section, color: colors.text },
  // A part hugs its word: the pill is as wide as what it says, where the
  // place page's is the page's width and shares it in thirds.
  face: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    height: SECONDARY_CONTROL_H, paddingHorizontal: 13,
  },
});
