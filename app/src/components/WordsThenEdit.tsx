// Somebody's own words on their own page, and the word that edits them.
//
// ── "Edit" after the last word (owner, 29 Nov 2026) ──
// Until today a note of yours on a card was followed by a pencil alone:
// 15 points of gold at the far end of the first line (26 and 28 Nov, in
// `VisitNote`). The owner, looking at a visit of theirs beside a list of
// theirs: the pencil was not read as a control, and a list's words had
// no way in at all. Four ways were drawn on one real note —
//
//   A  the pencil alone at the first line's end, as it stood;
//   B  "Edit" on a line of its own under the words;
//   C  the pencil on a disc of tint, still wordless, and a column taken
//      from the paragraph for it;
//   D  the pencil and "Edit" straight after the last word.
//
// — and D was chosen: it has a word, it stands where the eye stops when
// the reading is done, and it costs no line.
//
// It costs no line when the words fit. `numberOfLines` cuts the tail off
// with the rest when they do not, and React Native keeps no room at the
// end of a clipped line for anything. So the words are laid out twice:
// once unseen and unclipped, with the tail, to count the lines they
// want; and once for the reader. Wanting no more than `lines`, the tail
// is inline (D). Wanting more — or until the count has come back, which
// in a test is never — "Edit" has a line of its own (B), so there is no
// state in which the way in is the thing that was cut.
//
// Not seen on a device: the pencil is a view inside text, which sits on
// the baseline as the platform puts it, and how soon the count comes
// back (one frame is expected, in which B shows first).
//
// `onEdit` makes the tail a press of its own: a list's words are inside
// a card that opens the list, and only "Edit" opens the form. Without
// it the tail is ink, and whoever wraps the words takes the press — a
// visit's note, which is one press from end to end (`VisitNote`).

import React, { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextLayoutEvent, type TextStyle } from 'react-native';
import { useI18n } from '../lib/i18n';
import { colors, font } from '../theme';
import { PencilGlyph } from './PencilGlyph';
import { PressableScale } from './ui';

export default function WordsThenEdit({ text, style, lines, onEdit, testID }: {
  text: string;
  /** The words' own face: the caller's, so a note and a description keep theirs. */
  style: StyleProp<TextStyle>;
  /** How many lines the reader is shown. */
  lines: number;
  onEdit?: () => void;
  testID?: string;
}) {
  const { t } = useI18n();
  const [fits, setFits] = useState(false);
  const word = t('Edit', 'Sửa', '編集', '编辑', '編輯');
  const counted = (e: TextLayoutEvent) => setFits(e.nativeEvent.lines.length <= lines);
  // Two no-break spaces before the pencil and one after: the tail never
  // starts a line alone, nor leaves its word on the next.
  const tail = (press?: () => void) => (
    <Text
      style={s.tail} onPress={press} suppressHighlighting
      accessibilityRole={press ? 'button' : undefined} testID={press ? 'edit-tail' : undefined}
    >
      {'  '}<View style={s.inPen}><PencilGlyph color={colors.sun} /></View>{` ${word}`}
    </Text>
  );
  return (
    <View style={s.box}>
      <View style={s.unseen} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Text style={style} onTextLayout={counted} testID="edit-count">{text}{tail()}</Text>
      </View>
      <Text style={style} numberOfLines={lines} testID={testID}>{text}{fits ? tail(onEdit) : null}</Text>
      {fits ? null : onEdit ? (
        <PressableScale
          onPress={onEdit} scaleTo={0.97} haptic="selection" hitSlop={{ top: 8, bottom: 10, left: 6, right: 12 }}
          accessibilityRole="button" accessibilityLabel={word} contentStyle={s.own} testID="edit-own"
        >
          <PencilGlyph color={colors.sun} />
          <Text style={s.word}>{word}</Text>
        </PressableScale>
      ) : (
        <View style={s.own} testID="edit-own">
          <PencilGlyph color={colors.sun} />
          <Text style={s.word}>{word}</Text>
        </View>
      )}
    </View>
  );
}

/** Nothing written yet: the faint italic line that asks, and the pencil
 *  — the invitation an empty note, an empty bio and a list's own page
 *  already make (`VisitNote`, `BioInvite`, `collectionDetail/head`). The
 *  sentence is the control here, so it carries no "Edit". */
export function EditInvite({ ask, onEdit, testID }: { ask: string; onEdit: () => void; testID?: string }) {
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
  box: { flexShrink: 1, alignSelf: 'stretch' },
  // The same width as the words the reader sees, and none of the height.
  unseen: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  tail: { color: colors.sun, fontWeight: font.bold },
  inPen: { transform: [{ translateY: 2 }] },
  // On a line of its own: 4 under the words, the pencil 5 from its word.
  own: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 4 },
  word: { color: colors.sun, fontSize: 13, lineHeight: 18, fontWeight: font.bold },
  invite: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, alignSelf: 'flex-start', marginTop: 2 },
  ask: { flexShrink: 1, color: colors.textTertiary, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  askPen: { height: 20, justifyContent: 'center' },
});
