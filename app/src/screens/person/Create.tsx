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
// Check in opens the picker (`CheckinPicker`, N2): a place is chosen
// there and the visit is written by the place page's own hands
// (`useCheckIn`), its sheet for the words and the photos after. Between
// the two sheets the first has to have gone — iOS will not present one
// while another is leaving (`AvatarPicker` has the same wait).
//
// The switch (`profile_create`) stays off until the rest of the plan is
// in.

import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import type Ionicons from '@expo/vector-icons/Ionicons';
import { PressableScale } from '../../components/ui';
import { Glyph, ICON } from '../../components/ui/glyph';
import { SECONDARY_CONTROL_H } from '../../components/ui/layout';
import { useMyCheckins } from '../../lib/checkins';
import type { Place } from '../../lib/data';
import { useI18n } from '../../lib/i18n';
import { localized } from '../../lib/localized';
import { coverOf } from '../../lib/place';
import { useFlag } from '../../lib/useFlag';
import { colors, type as typo } from '../../theme';
import { actionStyles } from '../placeDetail/Actions';
import { useCheckIn } from '../placeDetail/useCheckIn';
import { CheckinPicker } from './CheckinPicker';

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

/**
 * Check in from here: the picker, then the visit and its sheet.
 *
 * `onChecked` is the page's: its own feed is not drawn from the app's
 * shared list of your visits, so the reload that follows a visit is
 * passed on to it — on the tap, and again when the sheet's words are
 * saved, which is when `useCheckIn` asks.
 */
function useCheckinFromHere(uid: string, onChecked: () => void) {
  const { lang } = useI18n();
  const visits = useMyCheckins();
  const tap = useCheckIn({
    uid,
    visits: { ...visits, reload: () => { visits.reload(); onChecked(); } },
    // Signed in, or this row is not drawn.
    askToSignIn: () => {},
  });
  const [picking, setPicking] = useState(false);
  const pending = useRef<Place | null>(null);
  const flush = () => {
    const p = pending.current;
    pending.current = null;
    if (p) void tap.checkIn({ slug: p.slug, name: localized(p, 'name', lang), cover: coverOf(p)?.photo_uri ?? null, cityId: p.city_id ?? null });
  };
  const pick = (p: Place) => {
    pending.current = p;
    setPicking(false);
    // Modal.onDismiss is iOS-only; elsewhere nothing would ever flush it.
    if (Platform.OS !== 'ios') setTimeout(flush, 250);
  };
  return {
    open: () => setPicking(true),
    sheets: (
      <>
        <CheckinPicker visible={picking} onClose={() => setPicking(false)} onPick={pick} onDismiss={flush} />
        {tap.sheet}
      </>
    ),
  };
}

/**
 * The feed's name alone, on somebody else's page (owner, 1 Dec 2026):
 * the same word over the same thing, without the pill — there is nothing
 * of theirs for a visitor to make. Behind the same switch as your own,
 * so the two pages gain the name together.
 */
export function FeedName() {
  const { t } = useI18n();
  const on = useFlag('profile_create');
  if (!on) return null;
  return (
    <View style={s.row} testID="person-feed-name">
      <Text style={s.name} accessibilityRole="header">{t('Activity', 'Hoạt động', 'アクティビティ', '动态', '動態')}</Text>
    </View>
  );
}

/** The row, on your own page and while the switch is on; else nothing. */
export function CreateRow(props: { uid: string; onCollection: () => void; onChecked: () => void }) {
  const on = useFlag('profile_create');
  return on ? <Row {...props} /> : null;
}

function Row({ uid, onCollection, onChecked }: { uid: string; onCollection: () => void; onChecked: () => void }) {
  const { t } = useI18n();
  const checkin = useCheckinFromHere(uid, onChecked);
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
          onPress={checkin.open}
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
      {checkin.sheets}
    </View>
  );
}

const s = StyleSheet.create({
  // Wraps when the two do not fit: the pill under the name, both at the
  // page's left edge. See the measurements at the top.
  row: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
    columnGap: 12, rowGap: 10,
    // No margin of its own: the page's content has it (`PersonScreen`'s
    // `content`). With one here the name began 18 in from the cards' edge
    // and the pill ended 18 short of it (owner's screenshot, 1 Dec 2026).
    marginTop: 18, marginBottom: 2,
  },
  name: { ...typo.section, color: colors.text },
  // A part hugs its word: the pill is as wide as what it says, where the
  // place page's is the page's width and shares it in thirds.
  face: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    height: SECONDARY_CONTROL_H, paddingHorizontal: 13,
  },
});
