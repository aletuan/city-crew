// The score on a place's card: "★ 5.0 (3.6k)", one dark-glass pill at
// the picture's bottom left.
//
// It supplies its own ground, like the bookmark: a photograph can be any
// brightness, and a score has to be legible over all of them. Three
// weights: the gold mark, the number, the count in parentheses.
//
// A file of its own since 29 Nov 2026, when the place's page wore it too
// for a morning, so the card and the page would say one place's score
// one way. The page has the room the card has not, and went back to
// words that say whose score it is — "4.4 · 4.2k on Google", under the
// name on its photograph (`placeDetail/Hero`). The card keeps the pill:
// its picture is a third the size and carries a bookmark, a ribbon and a
// count besides. So the two differ again, on purpose until the owner
// says otherwise.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fmtCount, fmtScore } from '../lib/data';
import { useI18n } from '../lib/i18n';
import { font, onPhoto, radius } from '../theme';

export default function RatingPill({ rating, count }: {
  rating: number | null | undefined;
  count: number | null | undefined;
}) {
  const { lang } = useI18n();
  if (!rating) return null;
  const reviews = fmtCount(count, lang);
  return (
    <View style={s.pill} pointerEvents="none">
      <Text style={s.star}>★</Text>
      <Text style={s.value}>{fmtScore(rating, lang)}</Text>
      {reviews ? <Text style={s.count}>({reviews})</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  pill: {
    position: 'absolute', left: 10, bottom: 10,
    flexDirection: 'row', alignItems: 'center', gap: 5,
    borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 5,
    backgroundColor: 'rgba(10,11,10,0.58)',
    borderWidth: StyleSheet.hairlineWidth, borderColor: onPhoto.line,
  },
  star: { color: onPhoto.star, fontSize: 13 },
  value: { color: onPhoto.text, fontSize: 15, fontWeight: font.semibold },
  count: { color: onPhoto.textSecondary, fontSize: 13, fontWeight: font.regular },
});
