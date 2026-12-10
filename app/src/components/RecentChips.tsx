// The searches a box remembers, as a row of chips under it.
//
// One component for the three boxes that keep a memory — Search,
// Collections and Visits (owner, 9 Dec 2026, from Threads' search). Each
// drew its own: a column of rows, one term a line, under "Recent" in
// Search and "Suggestions" in the other two, with a Clear that wiped the
// lot at one press and no way to drop a single term. Three rows stood
// about 150pt between the box and what the reader came to find; three
// chips are one line.
//
// ── Edit, not a ✕ on every chip ──
//
// A chip's press re-runs its search, and that stays the only thing a
// press does until the reader asks otherwise. A ✕ always shown puts a
// destructive target beside the one they came for, at a chip's size.
// Edit turns the whole chip into the removal — the ✕ then is a sign, not
// the target, which at 14pt it could not be — and brings Clear all with
// it, so wiping the memory is two presses, where it was one with no
// asking.
//
// ── what went ──
//
// Search's row had a second control, an ↗ that lifted the term into the
// box to be edited before it ran. A chip has no room for two, and the
// box already does it: the term runs into the box, where it can be
// changed.
//
// ── the head's three words ──
//
// Bare words at first, as Threads has them: Edit and Clear all grey, Done
// in the accent. On the device they read as captions, not controls, and
// nothing set the destructive one apart from the way out but its place
// (owner, 10 Dec 2026, who chose this from two drawings). So: a pen
// before Edit — a pen is a button that edits, which is why the bio's row
// was refused one (`ui/glyph`) and why this takes it; Clear all in the
// theme's `bad`, the colour every other removal in the app is written in;
// Done a tick in a well of the accent, the only filled thing in the row,
// because it is the one to reach for.
//
// The pen is `create-outline`, the pen on a square, at 15. It was
// `pencil-outline` at 13 for a morning: Ionicons draws that one as a
// thin solid shaft on the diagonal, and on the device it was a slash
// before the word, nothing like the hollow pencil of the drawing it was
// chosen from (owner's screenshot, 10 Dec 2026). No Ionicons pencil has
// a hollow body — all five were drawn at 13, 15 and 18 to look. A pencil
// drawn for this alone would match the reference and was passed over:
// one font, one weight of line, settled on 12 Nov (`ui/glyph`). Rejected with it: the three as bare
// icon discs — a bin and a tick side by side, 44pt apart, is the mistake
// the words were there to prevent.
//
// Every colour is the theme's (`accent`, `accentSoft`, `bad`), so the row
// follows the look chosen on the profile page.
//
// Still `RECENTS_SHOWN` of them (owner, the same day): chips would fit
// all eight kept, and three was held — a memory is a shortcut, not a
// history.

import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, font, radius } from '../theme';
import { useI18n } from '../lib/i18n';
import { CHIP_H, CHIP_SLOP, Glyph, ICON, PressableScale } from './ui';

/** The slop that makes a word in the head row a 44pt target. */
const WORD_SLOP = { top: 12, bottom: 12, left: 10, right: 10 };

export default function RecentChips({ terms, onPick, onForget, onClear, testID = 'recents' }: {
  /** What is shown, newest first; nothing is drawn for none. */
  terms: readonly string[];
  /** Run this search again. */
  onPick: (term: string) => void;
  /** Drop one term from the memory. */
  onForget: (term: string) => void;
  /** Drop them all. */
  onClear: () => void;
  testID?: string;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  if (terms.length === 0) return null;
  return (
    <View style={s.wrap} testID={testID}>
      <View style={s.head}>
        <Text style={s.legend}>{t('Recent', 'Gần đây', '最近', '最近', '最近')}</Text>
        {editing ? (
          <View style={s.words}>
            <PressableScale
              onPress={onClear} scaleTo={0.92} hitSlop={WORD_SLOP}
              accessibilityRole="button" testID={`${testID}-clear`}
            >
              <Text style={s.clear}>{t('Clear all', 'Xoá hết', 'すべて消去', '全部清除', '全部清除')}</Text>
            </PressableScale>
            <PressableScale
              onPress={() => setEditing(false)} scaleTo={0.94} hitSlop={CHIP_SLOP}
              contentStyle={s.doneWell}
              accessibilityRole="button" testID={`${testID}-done`}
            >
              <Glyph name="checkmark" size={ICON.meta} color={colors.accent} />
              <Text style={s.done}>{t('Done', 'Xong', '完了', '完成', '完成')}</Text>
            </PressableScale>
          </View>
        ) : (
          <PressableScale
            onPress={() => setEditing(true)} scaleTo={0.92} hitSlop={WORD_SLOP}
            contentStyle={s.edit}
            accessibilityRole="button"
            accessibilityLabel={t('Edit recent searches', 'Sửa tìm kiếm gần đây', '最近の検索を編集', '编辑最近搜索', '編輯最近搜尋')}
            testID={`${testID}-edit`}
          >
            <Glyph name="create-outline" size={ICON.text} color={colors.textSecondary} />
            <Text style={s.quiet}>{t('Edit', 'Sửa', '編集', '编辑', '編輯')}</Text>
          </PressableScale>
        )}
      </View>
      <View style={s.chips}>
        {terms.map((term) => (
          <PressableScale
            key={term}
            onPress={() => (editing ? onForget(term) : onPick(term))}
            haptic="selection"
            scaleTo={0.94}
            style={s.fit}
            contentStyle={s.chip}
            hitSlop={CHIP_SLOP}
            accessibilityRole="button"
            // Says what the press will do, which the ✕ says to the eye.
            accessibilityLabel={editing ? `${t('Remove', 'Bỏ', '削除', '删除', '刪除')} ${term}` : term}
            testID={`${testID}-chip`}
          >
            <Text style={s.term} numberOfLines={1}>{term}</Text>
            {editing ? <Glyph name="close" size={ICON.text} color={colors.textTertiary} /> : null}
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // The boxes' group label, as it stood over the rows.
  legend: { color: colors.textSecondary, fontSize: 14, fontWeight: font.semibold },
  words: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  quiet: { color: colors.textSecondary, fontSize: 14, fontWeight: font.medium },
  clear: { color: colors.bad, fontSize: 14, fontWeight: font.medium },
  doneWell: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    // A button, so on the button scale: the chip's 32 (`controlHeights`).
    height: CHIP_H, paddingHorizontal: 12, borderRadius: CHIP_H / 2,
    backgroundColor: colors.accentSoft,
  },
  done: { color: colors.accent, fontSize: 14, fontWeight: font.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // A long term gives way rather than pushing the row past the margin.
  fit: { maxWidth: '100%' },
  // `Chip`'s figure (`ui/controls`), without its trailing margin: these
  // wrap, and the row's gap spaces them.
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderColor: colors.borderGlassSoft, borderRadius: radius.pill,
    minHeight: CHIP_H, paddingHorizontal: 14, paddingVertical: 6,
  },
  term: { flexShrink: 1, color: colors.text, fontSize: 14, fontWeight: font.medium },
});
