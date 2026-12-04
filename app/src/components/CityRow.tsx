// One city in a list to choose from: its name on the left, its figure in a
// column on the right, and the one on screen in the sheet's tint.
//
// Lifted out of Explore's city switcher (7 Nov 2026), whose rows had been
// argued into this shape over October — no glyphs, because five identical
// pins said nothing five times; the number on the right edge, because it
// is what rows are compared by; no chevron and no tick, `aria-selected`
// carrying the choice for a screen reader. The Collections screen's "Go
// to a city" sheet was a menu of pinned rows with "12 collections" under
// each name and a tick at the end; the owner asked for it to be this.
//
// `sub` is a second line under the name, for a row that stands for more
// than one city — Collections' "Elsewhere", which names the cities it
// gathers. A row for one city needs none.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '../lib/i18n';
import { colors, font, radius } from '../theme';
import { fireHaptic, PressableScale } from './ui';

/**
 * "You are here", at the end of the row for the city the phone chose.
 *
 * Words alone. It had the filled arrow before them for its first hour
 * (4 Dec 2026): on the phone that arrow sat a row under the same arrow
 * on "Near me", in the same accent, and the chosen city leads the recent
 * list, so the two are always that close — one mark said twice. The
 * button keeps it, because there it is the state's second signal beside
 * colour; here the words say it and the row has its tint.
 *
 * Weighed with the owner and left: a chip beside the name like "NEW"
 * (two chips in a row on a young city you are standing in, and "Here"
 * is curter than the sentence), and no mark at all (the reader is left
 * to add a lit button to a tinted row to learn why this city).
 */
function Here() {
  const { t } = useI18n();
  return <Text style={s.hereText} testID="city-here">{t('You are here', 'Bạn đang ở đây', '現在地', '你在这里', '你在這裡')}</Text>;
}

export function CityRow({
  title, sub, count, active, isNew = false, here = false, divided, onPress, testID, accessibilityLabel,
}: {
  title: string;
  sub?: string | null;
  /** Drawn bare, right-aligned. Left out rather than drawn as 0: the row
   *  is an offer, and "0" reads as a broken one. */
  count?: number | null;
  active: boolean;
  /** The outlined "NEW" beside the name — a young city. */
  isNew?: boolean;
  /** The city the app chose from where the phone is: "You are here" at
   *  the row's end. It is what the sentence under "Use my location" said
   *  ("On · you're in Hanoi") before that became a button beside the
   *  search field (4 Dec 2026) — said on the row it is about. */
  here?: boolean;
  /** A hairline above the row, for every row but a list's first. */
  divided: boolean;
  onPress: () => void;
  testID: string;
  /** The row's name aloud, when the figure alone would be a bare number:
   *  "Saigon, 12 collections". Left out, the row reads its own text. */
  accessibilityLabel?: string;
}) {
  const { t } = useI18n();
  return (
    <View>
      {divided && <View style={s.sep} testID="city-divider" />}
      <PressableScale
        haptic="selection"
        contentStyle={[s.row, active && s.rowOn]}
        onPress={() => { fireHaptic('selection'); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        // `aria-*` rather than `accessibilityState`, which
        // react-native-web drops — the same reason `Chip` does it this
        // way, and the only thing besides colour saying which row is
        // chosen.
        aria-selected={active}
        testID={testID}
      >
        <View style={s.words}>
          <View style={s.nameRow}>
            <Text style={[s.title, active && s.on]}>{title}</Text>
            {/* Beside the name, because that is the noun it means.
                Under it — as "15 places · new" — it sat next to the
                count instead, and read as fifteen *newly added* places
                rather than a young catalog. */}
            {isNew && (
              <View style={s.newChip}>
                <Text style={s.newChipText}>{t('NEW', 'MỚI', '新着', '新', '新')}</Text>
              </View>
            )}
          </View>
          {sub ? <Text style={s.sub} numberOfLines={2}>{sub}</Text> : null}
        </View>
        {here && <Here />}
        {count != null && (
          <Text style={[s.count, active && s.on]}>{count}</Text>
        )}
      </PressableScale>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 15, paddingHorizontal: 12,
  },
  // The chosen row wears the sheet's "this is the special one" tint.
  rowOn: { backgroundColor: colors.accentSoft, borderRadius: radius.card - 6 },
  words: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: font.medium },
  sub: { color: colors.textTertiary, fontSize: 13, lineHeight: 17 },
  on: { color: colors.accent },
  hereText: { color: colors.accent, fontSize: 13 },
  // Tabular figures so the column of counts lines up digit for digit;
  // 274 above 43 with proportional numerals reads as a ragged edge.
  count: {
    color: colors.textTertiary, fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  // Outlined rather than filled: the chosen row already wears accentSoft
  // as its ground, and a soft-tinted chip would vanish into it on the one
  // row most likely to carry this — the young city you just switched to.
  newChip: {
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.accentLine,
  },
  newChipText: {
    color: colors.accent, fontSize: 10, fontWeight: font.semibold, letterSpacing: 0.6,
  },
  // `marginVertical`, and it is the whole reason this line is visible:
  // flush against the chosen row's tint, an 8% hairline reads as the
  // tint's own border rather than a divider. Three points either side put
  // sheet colour between them.
  sep: {
    height: StyleSheet.hairlineWidth, backgroundColor: colors.borderGlassSoft,
    marginHorizontal: 4, marginVertical: 3,
  },
});
