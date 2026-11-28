// The score on a photograph: "★ 5.0 (3.6k)", one dark-glass pill at the
// picture's bottom left — on a place's card, and since 29 Nov 2026 on
// the place's own page.
//
// One component for the two, so the same place says its score the same
// way on the card that was pressed and the page that opened (owner, 29
// Nov 2026: "consistent between the two pages for the same place"). The
// page drew it as a line of type under the photograph — a red star, the
// score, "3.6k on Google" — and the owner found the words heavy; the
// card's pill has no word for whose count it is, and needs none, since
// it says no word for what it counts either. VoiceOver is still told:
// the caller passes `label`, and the page's says "on Google".
//
// It supplies its own ground, like the bookmark: a photograph can be any
// brightness, and a score has to be legible over all of them. Three
// weights: the gold mark, the number, the count in parentheses.

import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { fmtCount, fmtScore } from '../lib/data';
import { useI18n } from '../lib/i18n';
import { font, onPhoto, radius } from '../theme';

export default function RatingPill({ rating, count, left = 10, bottom = 10, label, style, testID }: {
  rating: number | null | undefined;
  count: number | null | undefined;
  /** The corner's inset: 10 on a card; a page whose picture runs to the
   *  screen's edge passes its own. */
  left?: number;
  bottom?: number;
  /** Read aloud in place of the three texts, when the caller has more
   *  to say than they do. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { lang } = useI18n();
  if (!rating) return null;
  const reviews = fmtCount(count, lang);
  return (
    <View
      style={[s.pill, { left, bottom }, style]}
      pointerEvents="none"
      accessible={label ? true : undefined}
      accessibilityRole={label ? 'text' : undefined}
      accessibilityLabel={label}
      testID={testID}
    >
      <Text style={s.star}>★</Text>
      <Text style={s.value}>{fmtScore(rating, lang)}</Text>
      {reviews ? <Text style={s.count}>({reviews})</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  pill: {
    position: 'absolute',
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 5,
    backgroundColor: 'rgba(10,11,10,0.58)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: onPhoto.line,
  },
  star: { color: onPhoto.star, fontSize: 13 },
  value: { color: onPhoto.text, fontSize: 15, fontWeight: font.semibold },
  count: { color: onPhoto.textSecondary, fontSize: 13, fontWeight: font.regular },
});
