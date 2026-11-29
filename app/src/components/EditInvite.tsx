// Nothing written yet, on something that is the reader's own: the faint
// italic line that asks, and the pencil — the invitation an empty note,
// an empty bio and a list's own page already make (`VisitNote`,
// `BioInvite`, `collectionDetail/head`).
//
// ── words are for reading; editing is in the ⋯ (owner, 29 Nov 2026) ──
// For a few hours on 29 Nov, words that were written carried "Edit"
// after their last word, in gold with the pencil (#1716, and a
// `WordsThenEdit` that counted lines to keep it from being clipped).
// On a device the same day it read as two things in one line: a long
// description was cut at two lines with "Edit" under it and no way to
// read the rest, while the page that could show the rest had no "Edit".
// Putting "Read more" beside "Edit" was drawn and was harder still to
// read. What Instagram, Threads and Google Maps do with a caption, a
// post and a review was looked up: the words carry only what reads them
// ("more"), and Edit is in the three dots.
//
// So here: written words are words — with a read-more where they are
// read to the end — and Edit is in the ⋯ of the card or the page. Only
// the empty state keeps a control in the words' place, because there is
// nothing to read and the sentence is the invitation.

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { PencilGlyph } from './PencilGlyph';
import { PressableScale } from './ui';

export default function EditInvite({ ask, onEdit, testID }: { ask: string; onEdit: () => void; testID?: string }) {
  return (
    <PressableScale
      onPress={onEdit} scaleTo={0.97} haptic="selection" hitSlop={{ top: 10, bottom: 10, left: 6, right: 12 }}
      accessibilityRole="button" accessibilityLabel={ask} contentStyle={s.invite} testID={testID}
    >
      <Text style={s.ask} numberOfLines={1}>{ask}</Text>
      <View style={s.askPen}><PencilGlyph color={colors.sun} /></View>
    </PressableScale>
  );
}

const s = StyleSheet.create({
  invite: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, alignSelf: 'flex-start', marginTop: 2 },
  ask: { flexShrink: 1, color: colors.textTertiary, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  askPen: { height: 20, justifyContent: 'center' },
});
